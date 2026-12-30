import { AlertTriangle, Lock, ShieldCheck, X } from 'lucide-react';

interface EncryptionInfoModalProps {
  open: boolean;
  onClose: () => void;
  peerName: string;
  myFingerprint: string | null;
  peerFingerprint: string | null;
  keyError: string | null;
}

export function EncryptionInfoModal({
  open,
  onClose,
  peerName,
  myFingerprint,
  peerFingerprint,
  keyError,
}: EncryptionInfoModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="e2ee-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101426]/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-line bg-card p-6 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald/15 text-emerald">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <div>
              <h2 id="e2ee-modal-title" className="font-display text-lg font-semibold text-ink">
                End-to-End Encrypted
              </h2>
              <p className="text-xs text-muted">
                ECDH P-256 key agreement · AES-GCM 256-bit
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close encryption details"
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-muted">
          Messages in this conversation are encrypted locally in your browser using the standard
          Web Crypto API with a fresh random 12-byte IV per message. Only encrypted ciphertext and
          the IV are sent to Supabase.
        </p>

        {keyError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-gold/40 bg-gold/10 p-3.5 text-xs text-ink">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            <span>{keyError}</span>
          </div>
        )}

        <div className="mt-5 space-y-3 rounded-xl border border-line bg-surface p-4">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted">Your device key fingerprint</div>
            <div className="font-mono text-xs font-medium tracking-wider text-ink tabular-nums">
              {myFingerprint ?? 'Unavailable on this device'}
            </div>
          </div>

          <div className="h-px bg-line" />

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted">{peerName} key fingerprint</div>
            <div className="font-mono text-xs font-medium tracking-wider text-ink tabular-nums">
              {peerFingerprint ?? 'Public key not published yet'}
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2 rounded-xl border border-gold/35 bg-gold/10 p-4 text-xs leading-relaxed text-ink">
          <div className="flex items-center gap-2 font-display font-semibold text-gold">
            <Lock className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span>Key backup &amp; multi-device limitations</span>
          </div>
          <ul className="list-disc space-y-1 pl-4 text-muted">
            <li>
              Your private key is non-extractable and stored exclusively in this browser’s
              IndexedDB — it is never uploaded to Supabase.
            </li>
            <li>
              Clearing browser site data or losing this device permanently removes your private key;
              previously encrypted messages cannot be recovered.
            </li>
            <li>
              Multi-device key sync and encrypted cloud backups are not enabled yet. Messages sent
              or received on another browser require a separate device keypair.
            </li>
          </ul>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-violet px-5 py-2 text-sm font-medium text-white hover:bg-violet/90 transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
