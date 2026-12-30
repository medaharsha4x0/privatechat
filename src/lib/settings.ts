import { supabase } from './supabase';
import type { UserDeviceRecord, UserSettings } from '../types';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  show_read_receipts: true,
  show_typing_indicators: true,
  allow_requests_from: 'everyone',
  default_retention_seconds: null,
  browser_notifications: false,
  notification_sound: true,
  dnd_enabled: false,
};

const USER_SETTINGS_FIELDS =
  'theme, show_read_receipts, show_typing_indicators, allow_requests_from, default_retention_seconds, browser_notifications, notification_sound, dnd_enabled';

const USER_DEVICE_FIELDS =
  'id, user_id, device_name, platform, device_fingerprint, is_trusted, last_active_at, revoked_at, created_at';

export async function fetchUserSettings(
  userId: string,
): Promise<{ settings: UserSettings; error: string | null }> {
  if (!supabase) return { settings: DEFAULT_USER_SETTINGS, error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('user_settings')
    .select(USER_SETTINGS_FIELDS)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { settings: DEFAULT_USER_SETTINGS, error: error.message };
  }
  if (!data) {
    return { settings: DEFAULT_USER_SETTINGS, error: null };
  }

  const row = data as Partial<UserSettings>;
  return {
    settings: {
      theme: row.theme === 'light' ? 'light' : 'dark',
      show_read_receipts: row.show_read_receipts ?? true,
      show_typing_indicators: row.show_typing_indicators ?? true,
      allow_requests_from:
        row.allow_requests_from === 'contacts_only' || row.allow_requests_from === 'nobody'
          ? row.allow_requests_from
          : 'everyone',
      default_retention_seconds:
        typeof row.default_retention_seconds === 'number' ? row.default_retention_seconds : null,
      browser_notifications: Boolean(row.browser_notifications),
      notification_sound: row.notification_sound ?? true,
      dnd_enabled: Boolean(row.dnd_enabled),
    },
    error: null,
  };
}

export async function saveUserSettings(
  userId: string,
  next: UserSettings,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  const { error } = await supabase.from('user_settings').upsert(
    {
      user_id: userId,
      theme: next.theme,
      show_read_receipts: next.show_read_receipts,
      show_typing_indicators: next.show_typing_indicators,
      allow_requests_from: next.allow_requests_from,
      default_retention_seconds: next.default_retention_seconds,
      browser_notifications: next.browser_notifications,
      notification_sound: next.notification_sound,
      dnd_enabled: next.dnd_enabled,
    },
    { onConflict: 'user_id' },
  );

  return { error: error ? error.message : null };
}

function detectBrowserDevice(): { deviceName: string; platform: string } {
  if (typeof navigator === 'undefined') {
    return { deviceName: 'Web Browser', platform: 'Web' };
  }
  const ua = navigator.userAgent;
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

  let os = navigator.platform || 'Web';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return { deviceName: `${browser} on ${os}`, platform: os };
}

export async function registerCurrentDevice(
  userId: string,
  fingerprint: string,
): Promise<{ error: string | null }> {
  if (!supabase || !fingerprint) return { error: null };
  const { deviceName, platform } = detectBrowserDevice();

  const { error } = await supabase.from('user_devices').upsert(
    {
      user_id: userId,
      device_name: deviceName,
      platform,
      device_fingerprint: fingerprint,
      is_trusted: true,
      last_active_at: new Date().toISOString(),
      revoked_at: null,
    },
    { onConflict: 'user_id,device_fingerprint' },
  );

  return { error: error ? error.message : null };
}

export async function fetchUserDevices(
  userId: string,
): Promise<{ devices: UserDeviceRecord[]; error: string | null }> {
  if (!supabase) return { devices: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('user_devices')
    .select(USER_DEVICE_FIELDS)
    .eq('user_id', userId)
    .order('last_active_at', { ascending: false });

  if (error) return { devices: [], error: error.message };
  return { devices: (data as UserDeviceRecord[]) ?? [], error: null };
}

export async function setDeviceTrusted(
  deviceId: string,
  trusted: boolean,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase
    .from('user_devices')
    .update({ is_trusted: trusted })
    .eq('id', deviceId);
  return { error: error ? error.message : null };
}

export async function revokeUserDevice(deviceId: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase
    .from('user_devices')
    .update({ revoked_at: new Date().toISOString(), is_trusted: false })
    .eq('id', deviceId);
  return { error: error ? error.message : null };
}

export async function deleteUserDevice(deviceId: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.from('user_devices').delete().eq('id', deviceId);
  return { error: error ? error.message : null };
}

export async function exportAccountDataJson(
  userId: string,
  email: string | null,
): Promise<{ filename: string | null; summary: string | null; error: string | null }> {
  if (!supabase) {
    return { filename: null, summary: null, error: 'Supabase is not configured.' };
  }

  const [
    profileRes,
    settingsRes,
    contactsRes,
    blockedRes,
    devicesRes,
    requestsRes,
    membershipsRes,
    notificationsRes,
    publicKeysRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, about, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('user_settings')
      .select(USER_SETTINGS_FIELDS)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('contacts')
      .select('id, contact_id, nickname, is_verified, verified_at, created_at')
      .eq('user_id', userId),
    supabase
      .from('blocked_users')
      .select('id, blocked_id, reason, created_at')
      .eq('blocker_id', userId),
    supabase
      .from('user_devices')
      .select(USER_DEVICE_FIELDS)
      .eq('user_id', userId),
    supabase
      .from('chat_requests')
      .select('id, sender_id, recipient_id, intro_message, status, created_at, updated_at')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`),
    supabase
      .from('conversation_members')
      .select('conversation_id, role, joined_at, last_read_at, is_muted, is_archived')
      .eq('user_id', userId),
    supabase
      .from('user_notifications')
      .select('id, type, title, body, related_id, is_read, created_at')
      .eq('user_id', userId),
    supabase
      .from('encryption_public_keys')
      .select('id, key_algorithm, identity_public_key, is_active, created_at, updated_at')
      .eq('user_id', userId),
  ]);

  const firstErr =
    profileRes.error ||
    settingsRes.error ||
    contactsRes.error ||
    blockedRes.error ||
    devicesRes.error ||
    requestsRes.error ||
    membershipsRes.error ||
    notificationsRes.error ||
    publicKeysRes.error;

  if (firstErr) {
    return { filename: null, summary: null, error: firstErr.message };
  }

  const payload = {
    exported_at: new Date().toISOString(),
    app: 'PRIVATECHAT',
    note: 'Private E2EE keys stored in browser IndexedDB are never uploaded or included in exports.',
    account: {
      id: userId,
      email,
    },
    profile: profileRes.data ?? null,
    settings: settingsRes.data ?? null,
    contacts: contactsRes.data ?? [],
    blocked_users: blockedRes.data ?? [],
    devices: devicesRes.data ?? [],
    chat_requests: requestsRes.data ?? [],
    conversation_memberships: membershipsRes.data ?? [],
    notifications: notificationsRes.data ?? [],
    encryption_public_keys: publicKeysRes.data ?? [],
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `privatechat-export-${dateStamp}.json`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  const summary = `Exported ${payload.contacts.length} contacts, ${payload.devices.length} devices, ${payload.conversation_memberships.length} conversations, and ${payload.notifications.length} notifications.`;
  return { filename, summary, error: null };
}

export async function clearLocalEncryptionKeys(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase('privatechat-e2ee-v1');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteMyAccount(): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    if (error.message.includes('delete_my_account')) {
      return {
        error:
          'Account deletion function is not installed yet. Run Section 11 of supabase/schema.sql in your Supabase SQL Editor.',
      };
    }
    return { error: error.message };
  }
  await clearLocalEncryptionKeys();
  return { error: null };
}
