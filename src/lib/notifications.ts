import { supabase } from './supabase';
import type { NotificationRecord, NotificationSettings } from '../types';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  browser_notifications: false,
  notification_sound: true,
  dnd_enabled: false,
};

const NOTIFICATION_FIELDS = 'id, user_id, type, title, body, related_id, is_read, created_at';

export async function fetchNotifications(
  userId: string,
): Promise<{ notifications: NotificationRecord[]; error: string | null }> {
  if (!supabase) return { notifications: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('user_notifications')
    .select(NOTIFICATION_FIELDS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) return { notifications: [], error: error.message };
  return { notifications: (data as NotificationRecord[]) ?? [], error: null };
}

export async function markNotificationRead(id: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase
    .from('user_notifications')
    .update({ is_read: true })
    .eq('id', id);
  return { error: error ? error.message : null };
}

export async function markAllNotificationsRead(userId: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase
    .from('user_notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  return { error: error ? error.message : null };
}

export async function deleteNotification(id: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.from('user_notifications').delete().eq('id', id);
  return { error: error ? error.message : null };
}

export async function fetchNotificationSettings(
  userId: string,
): Promise<{ settings: NotificationSettings; error: string | null }> {
  if (!supabase) {
    return { settings: DEFAULT_NOTIFICATION_SETTINGS, error: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase
    .from('user_settings')
    .select('browser_notifications, notification_sound, dnd_enabled')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { settings: DEFAULT_NOTIFICATION_SETTINGS, error: error.message };
  }

  if (!data) {
    return { settings: DEFAULT_NOTIFICATION_SETTINGS, error: null };
  }

  const row = data as Partial<NotificationSettings>;
  return {
    settings: {
      browser_notifications: Boolean(row.browser_notifications),
      notification_sound: row.notification_sound ?? true,
      dnd_enabled: Boolean(row.dnd_enabled),
    },
    error: null,
  };
}

export async function updateNotificationSettings(
  userId: string,
  next: NotificationSettings,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  const { error } = await supabase.from('user_settings').upsert(
    {
      user_id: userId,
      browser_notifications: next.browser_notifications,
      notification_sound: next.notification_sound,
      dnd_enabled: next.dnd_enabled,
    },
    { onConflict: 'user_id' },
  );

  return { error: error ? error.message : null };
}

let sharedAudioCtx: AudioContext | null = null;

export function playNotificationSound(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const playTone = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(587.33, 0, 0.16, 0.06);
    playTone(880, 0.09, 0.22, 0.05);
  } catch {
    // Ignore audio context autoplay errors silently
  }
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  if (window.Notification.permission === 'granted') return 'granted';
  if (window.Notification.permission === 'denied') return 'denied';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function showBrowserNotification(title: string, body: string): void {
  if (!isBrowserNotificationSupported()) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    new window.Notification(title, {
      body,
      silent: true,
    });
  } catch {
    // Ignore Notification API restrictions in embedded contexts
  }
}
