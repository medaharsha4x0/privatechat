import { supabase } from './supabase';
import type { UserProfile } from '../types';

export const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@/, '').toLowerCase();
}

export function validateUsernameFormat(input: string): string | null {
  const normalized = normalizeUsername(input);
  if (!normalized) {
    return 'Username is required.';
  }
  if (normalized.length < 3) {
    return 'Username must be at least 3 characters.';
  }
  if (normalized.length > 24) {
    return 'Username must be 24 characters or fewer.';
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return 'Use only lowercase letters, numbers, and underscores.';
  }
  return null;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function fetchProfile(userId: string): Promise<{
  profile: UserProfile | null;
  error: string | null;
}> {
  if (!supabase) {
    return { profile: null, error: 'Supabase is not configured.' };
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, about, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return { profile: null, error: error.message };
  }
  return { profile: (data as UserProfile | null) ?? null, error: null };
}

export async function checkUsernameAvailability(
  candidate: string,
  excludeUserId?: string,
): Promise<{ available: boolean; error: string | null }> {
  if (!supabase) {
    return { available: false, error: 'Supabase is not configured.' };
  }
  const normalized = normalizeUsername(candidate);
  const formatError = validateUsernameFormat(normalized);
  if (formatError) {
    return { available: false, error: formatError };
  }

  let query = supabase
    .from('profiles')
    .select('id')
    .eq('username', normalized)
    .limit(1);

  if (excludeUserId) {
    query = query.neq('id', excludeUserId);
  }

  const { data, error } = await query;
  if (error) {
    return { available: false, error: error.message };
  }
  return { available: !data || data.length === 0, error: null };
}

export async function upsertProfile(payload: {
  id: string;
  username: string;
  display_name?: string;
  about?: string;
  avatar_url?: string | null;
}): Promise<{ profile: UserProfile | null; error: string | null }> {
  if (!supabase) {
    return { profile: null, error: 'Supabase is not configured.' };
  }
  const normalized = normalizeUsername(payload.username);
  const formatError = validateUsernameFormat(normalized);
  if (formatError) {
    return { profile: null, error: formatError };
  }

  const row: {
    id: string;
    username: string;
    display_name?: string;
    about?: string;
    avatar_url?: string | null;
  } = {
    id: payload.id,
    username: normalized,
  };
  if (payload.display_name !== undefined) {
    row.display_name = payload.display_name.trim().slice(0, 60);
  }
  if (payload.about !== undefined) {
    row.about = payload.about.trim().slice(0, 280);
  }
  if (payload.avatar_url !== undefined) {
    row.avatar_url = payload.avatar_url;
  }

  const { data, error } = await supabase
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select('id, username, display_name, avatar_url, about, created_at, updated_at')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { profile: null, error: 'That username is already taken. Choose another.' };
    }
    return { profile: null, error: error.message };
  }
  return { profile: data as UserProfile, error: null };
}

export async function uploadAvatar(
  userId: string,
  file: File,
): Promise<{ publicUrl: string | null; error: string | null }> {
  if (!supabase) {
    return { publicUrl: null, error: 'Supabase is not configured.' };
  }
  if (!ALLOWED_AVATAR_TYPES.includes(file.type as (typeof ALLOWED_AVATAR_TYPES)[number])) {
    return { publicUrl: null, error: 'Upload a JPG, PNG, or WebP image.' };
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return { publicUrl: null, error: 'Image must be 5 MB or smaller.' };
  }

  const ext = MIME_TO_EXT[file.type] ?? 'png';
  const filePath = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(filePath, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    return { publicUrl: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
  return { publicUrl: data.publicUrl, error: null };
}

export function buildProfileShareUrl(username: string): string {
  const normalized = normalizeUsername(username);
  return `${window.location.origin}/u/${encodeURIComponent(normalized)}`;
}
