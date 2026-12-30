import { supabase } from '../lib/supabase';

const DB_NAME = 'privatechat-e2ee-v1';
const STORE_NAME = 'identity_keys';
const DB_VERSION = 1;
const KEY_ALGORITHM = 'ECDH-P256';

export interface StoredIdentityRecord {
  userId: string;
  privateKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
  createdAt: string;
}

export interface EncryptedPayload {
  ciphertext: string; // Base64
  iv: string; // Base64 (12-byte random IV)
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function isWebCryptoSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined' &&
    typeof window.indexedDB !== 'undefined'
  );
}

function openKeyDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'userId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function readStoredIdentity(userId: string): Promise<StoredIdentityRecord | null> {
  const db = await openKeyDatabase();
  try {
    return await new Promise<StoredIdentityRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(userId);
      req.onsuccess = () => resolve((req.result as StoredIdentityRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read key from IndexedDB'));
    });
  } finally {
    db.close();
  }
}

async function writeStoredIdentity(record: StoredIdentityRecord): Promise<void> {
  const db = await openKeyDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to store key in IndexedDB'));
    });
  } finally {
    db.close();
  }
}

/**
 * Computes a deterministic human-readable SHA-256 fingerprint from an ECDH public JWK.
 * Strictly strips any unexpected fields so only {crv, kty, x, y} are hashed.
 */
export async function computePublicKeyFingerprint(jwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: jwk.crv,
    kty: jwk.kty,
    x: jwk.x,
    y: jwk.y,
  });
  const encoded = new TextEncoder().encode(canonical);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return hex.match(/.{1,4}/g)?.join(' · ') ?? hex;
}

function sanitizePublicJwk(jwk: JsonWebKey): JsonWebKey {
  return {
    kty: jwk.kty,
    crv: jwk.crv,
    x: jwk.x,
    y: jwk.y,
    ext: true,
  };
}

/**
 * Generates an ECDH P-256 keypair with a non-extractable private key stored
 * strictly in IndexedDB on this device. Publishes only the public JWK to Supabase.
 */
export async function ensureDeviceIdentityKey(userId: string): Promise<{
  identity: StoredIdentityRecord | null;
  error: string | null;
}> {
  if (!isWebCryptoSupported()) {
    return {
      identity: null,
      error: 'Web Crypto API or IndexedDB is unavailable in this browser.',
    };
  }

  try {
    let record = await readStoredIdentity(userId);

    if (!record) {
      const keyPair = await window.crypto.subtle.generateKey(
        {
          name: 'ECDH',
          namedCurve: 'P-256',
        },
        false, // Private key is non-extractable and stays inside IndexedDB
        ['deriveKey'],
      );

      // Export ONLY the public key as JWK (never the private key)
      const exportedPublic = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
      const safePublicJwk = sanitizePublicJwk(exportedPublic);
      const fingerprint = await computePublicKeyFingerprint(safePublicJwk);

      record = {
        userId,
        privateKey: keyPair.privateKey,
        publicKeyJwk: safePublicJwk,
        fingerprint,
        createdAt: new Date().toISOString(),
      };

      await writeStoredIdentity(record);
    }

    await publishPublicKeyIfNeeded(userId, record.publicKeyJwk);
    return { identity: record, error: null };
  } catch (err) {
    return {
      identity: null,
      error: err instanceof Error ? err.message : 'Failed to initialize device encryption key.',
    };
  }
}

async function publishPublicKeyIfNeeded(userId: string, publicKeyJwk: JsonWebKey): Promise<void> {
  if (!supabase) return;
  const serialized = JSON.stringify(sanitizePublicJwk(publicKeyJwk));

  const { data: existingRows } = await supabase
    .from('encryption_public_keys')
    .select('id, identity_public_key, is_active')
    .eq('user_id', userId)
    .eq('is_active', true)
    .order('updated_at', { ascending: false })
    .limit(5);

  const matchingActive = (existingRows ?? []).find(
    (row: { identity_public_key: string; is_active: boolean }) =>
      row.identity_public_key === serialized && row.is_active,
  );
  if (matchingActive) return;

  // Deactivate older active keys when a fresh local device keypair is published
  await supabase
    .from('encryption_public_keys')
    .update({ is_active: false })
    .eq('user_id', userId)
    .eq('is_active', true);

  await supabase.from('encryption_public_keys').insert({
    user_id: userId,
    key_algorithm: KEY_ALGORITHM,
    identity_public_key: serialized,
    is_active: true,
  });
}

export async function getStoredDeviceFingerprint(userId: string): Promise<string | null> {
  if (!isWebCryptoSupported() || !userId) return null;
  try {
    const record = await readStoredIdentity(userId);
    return record?.fingerprint ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetches a user's active published ECDH P-256 public key JWK from Supabase.
 */
export async function fetchPeerPublicKey(peerUserId: string): Promise<{
  publicKey: CryptoKey | null;
  jwk: JsonWebKey | null;
  fingerprint: string | null;
  error: string | null;
}> {
  if (!supabase) {
    return { publicKey: null, jwk: null, fingerprint: null, error: 'Supabase is not configured.' };
  }
  if (!isWebCryptoSupported()) {
    return { publicKey: null, jwk: null, fingerprint: null, error: 'Web Crypto API unavailable.' };
  }

  const { data, error } = await supabase
    .from('encryption_public_keys')
    .select('identity_public_key')
    .eq('user_id', peerUserId)
    .eq('is_active', true)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { publicKey: null, jwk: null, fingerprint: null, error: error.message };
  }
  if (!data?.identity_public_key) {
    return {
      publicKey: null,
      jwk: null,
      fingerprint: null,
      error: 'Recipient has not published an encryption key yet.',
    };
  }

  try {
    const parsed = JSON.parse(data.identity_public_key as string) as JsonWebKey;
    const safeJwk = sanitizePublicJwk(parsed);
    const cryptoKey = await window.crypto.subtle.importKey(
      'jwk',
      safeJwk,
      {
        name: 'ECDH',
        namedCurve: 'P-256',
      },
      true,
      [],
    );
    const fingerprint = await computePublicKeyFingerprint(safeJwk);
    return { publicKey: cryptoKey, jwk: safeJwk, fingerprint, error: null };
  } catch {
    return {
      publicKey: null,
      jwk: null,
      fingerprint: null,
      error: 'Invalid recipient public key format.',
    };
  }
}

/**
 * Derives a shared 256-bit AES-GCM key via ECDH P-256 key agreement.
 */
export async function deriveSharedAesKey(
  myPrivateKey: CryptoKey,
  peerPublicKey: CryptoKey,
): Promise<CryptoKey> {
  return window.crypto.subtle.deriveKey(
    {
      name: 'ECDH',
      public: peerPublicKey,
    },
    myPrivateKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypts UTF-8 plaintext using AES-GCM 256-bit with a fresh random 12-byte IV.
 */
export async function encryptMessageText(
  sharedKey: CryptoKey,
  plaintext: string,
): Promise<EncryptedPayload> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
    },
    sharedKey,
    encoded,
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    iv: bytesToBase64(iv),
  };
}

/**
 * Decrypts a Base64 AES-GCM ciphertext + 12-byte Base64 IV locally in the browser.
 */
export async function decryptMessageText(
  sharedKey: CryptoKey,
  ciphertextBase64: string,
  ivBase64: string,
): Promise<string> {
  const ivBytes = base64ToBytes(ivBase64);
  if (ivBytes.byteLength !== 12) {
    throw new Error('Invalid IV length');
  }
  const cipherBytes = base64ToBytes(ciphertextBase64);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(ivBytes),
    },
    sharedKey,
    toArrayBuffer(cipherBytes),
  );

  return new TextDecoder().decode(decryptedBuffer);
}
