import { supabase } from './supabase';
import type { AttachmentRecord } from '../types';

export type AttachmentCategory = 'image' | 'video' | 'pdf' | 'document' | 'audio';

interface MimeRule {
  category: AttachmentCategory;
  ext: string;
  label: string;
}

const MB = 1024 * 1024;

export const CATEGORY_MAX_BYTES: Record<AttachmentCategory, number> = {
  image: 10 * MB,
  video: 25 * MB,
  pdf: 20 * MB,
  document: 15 * MB,
  audio: 15 * MB,
};

const ALLOWED_MIME_MAP: Record<string, MimeRule> = {
  'image/jpeg': { category: 'image', ext: 'jpg', label: 'JPEG Image' },
  'image/png': { category: 'image', ext: 'png', label: 'PNG Image' },
  'image/webp': { category: 'image', ext: 'webp', label: 'WebP Image' },
  'image/gif': { category: 'image', ext: 'gif', label: 'GIF Image' },
  'video/mp4': { category: 'video', ext: 'mp4', label: 'MP4 Video' },
  'video/webm': { category: 'video', ext: 'webm', label: 'WebM Video' },
  'video/quicktime': { category: 'video', ext: 'mov', label: 'QuickTime Video' },
  'application/pdf': { category: 'pdf', ext: 'pdf', label: 'PDF Document' },
  'text/plain': { category: 'document', ext: 'txt', label: 'Text File' },
  'text/csv': { category: 'document', ext: 'csv', label: 'CSV File' },
  'application/msword': { category: 'document', ext: 'doc', label: 'Word Document' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    category: 'document',
    ext: 'docx',
    label: 'Word Document',
  },
  'application/vnd.ms-excel': { category: 'document', ext: 'xls', label: 'Excel Spreadsheet' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    category: 'document',
    ext: 'xlsx',
    label: 'Excel Spreadsheet',
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    category: 'document',
    ext: 'pptx',
    label: 'Presentation',
  },
  'audio/mpeg': { category: 'audio', ext: 'mp3', label: 'MP3 Audio' },
  'audio/mp4': { category: 'audio', ext: 'm4a', label: 'M4A Audio' },
  'audio/wav': { category: 'audio', ext: 'wav', label: 'WAV Audio' },
  'audio/ogg': { category: 'audio', ext: 'ogg', label: 'OGG Audio' },
  'audio/webm': { category: 'audio', ext: 'webm', label: 'WebM Audio' },
};

const ATTACHMENT_FIELDS =
  'id, message_id, conversation_id, uploader_id, storage_path, mime_type, size_bytes, file_name, created_at';

export function getAttachmentAcceptAttribute(): string {
  return Object.keys(ALLOWED_MIME_MAP).join(',');
}

export function getAttachmentCategory(mimeType: string): AttachmentCategory {
  return ALLOWED_MIME_MAP[mimeType]?.category ?? 'document';
}

export function getAttachmentLabel(mimeType: string): string {
  return ALLOWED_MIME_MAP[mimeType]?.label ?? 'File';
}

export function getMessageTypeForCategory(category: AttachmentCategory): 'media' | 'file' {
  return category === 'image' || category === 'video' || category === 'audio' ? 'media' : 'file';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`;
}

export function sanitizeDisplayFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'attachment';
  // Strip control characters and trim safely
  const cleaned = base.replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!cleaned) return 'attachment';
  if (cleaned.length <= 120) return cleaned;
  const dot = cleaned.lastIndexOf('.');
  if (dot > 0 && cleaned.length - dot <= 12) {
    const ext = cleaned.slice(dot);
    return `${cleaned.slice(0, 120 - ext.length)}${ext}`;
  }
  return cleaned.slice(0, 120);
}

export function validateAttachmentFile(file: File): {
  valid: boolean;
  category?: AttachmentCategory;
  ext?: string;
  safeName?: string;
  error?: string;
} {
  const rule = ALLOWED_MIME_MAP[file.type];
  if (!rule) {
    return {
      valid: false,
      error: 'Unsupported file type. Allowed: images, videos, PDFs, Office/text documents, and audio.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }
  const maxBytes = CATEGORY_MAX_BYTES[rule.category];
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `${rule.label} exceeds the ${formatFileSize(maxBytes)} limit.`,
    };
  }
  return {
    valid: true,
    category: rule.category,
    ext: rule.ext,
    safeName: sanitizeDisplayFileName(file.name),
  };
}

export async function uploadAttachmentWithProgress(params: {
  conversationId: string;
  file: File;
  ext: string;
  onProgress: (percent: number) => void;
}): Promise<{ storagePath: string | null; error: string | null }> {
  if (!supabase) {
    return { storagePath: null, error: 'Supabase is not configured.' };
  }

  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '');
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return { storagePath: null, error: 'Supabase environment variables are missing.' };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (sessionError || !accessToken) {
    return { storagePath: null, error: 'Please sign in again before uploading files.' };
  }

  const storagePath = `${params.conversationId}/${crypto.randomUUID()}.${params.ext}`;
  const encodedPath = storagePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const endpoint = `${supabaseUrl}/storage/v1/object/chat-attachments/${encodedPath}`;

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', supabaseAnonKey);
    xhr.setRequestHeader('Content-Type', params.file.type);
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress(100);
        resolve({ storagePath, error: null });
        return;
      }
      let message = `Upload failed (${xhr.status}).`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        if (parsed.message) message = parsed.message;
        else if (parsed.error) message = parsed.error;
      } catch {
        // Keep status-based fallback message
      }
      resolve({ storagePath: null, error: message });
    };

    xhr.onerror = () => {
      resolve({ storagePath: null, error: 'Network error while uploading file.' });
    };

    xhr.onabort = () => {
      resolve({ storagePath: null, error: 'Upload cancelled.' });
    };

    xhr.send(params.file);
  });
}

export async function removeStorageAttachment(storagePath: string): Promise<void> {
  if (!supabase) return;
  await supabase.storage.from('chat-attachments').remove([storagePath]);
}

export async function createAttachmentRecord(params: {
  messageId: string;
  conversationId: string;
  uploaderId: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  fileName: string;
}): Promise<{ attachment: AttachmentRecord | null; error: string | null }> {
  if (!supabase) return { attachment: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('attachments')
    .insert({
      message_id: params.messageId,
      conversation_id: params.conversationId,
      uploader_id: params.uploaderId,
      storage_path: params.storagePath,
      mime_type: params.mimeType,
      size_bytes: params.sizeBytes,
      file_name: sanitizeDisplayFileName(params.fileName),
    })
    .select(ATTACHMENT_FIELDS)
    .single();

  if (error) return { attachment: null, error: error.message };
  return { attachment: data as AttachmentRecord, error: null };
}

export async function fetchConversationAttachments(
  conversationId: string,
): Promise<{ attachments: AttachmentRecord[]; error: string | null }> {
  if (!supabase) return { attachments: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('attachments')
    .select(ATTACHMENT_FIELDS)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) return { attachments: [], error: error.message };
  return { attachments: (data as AttachmentRecord[]) ?? [], error: null };
}

export async function createSignedAttachmentUrl(
  storagePath: string,
  options: { expiresIn?: number; download?: string | boolean } = {},
): Promise<{ url: string | null; error: string | null }> {
  if (!supabase) return { url: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase.storage
    .from('chat-attachments')
    .createSignedUrl(storagePath, options.expiresIn ?? 3600, options.download ? { download: options.download } : undefined);

  if (error || !data?.signedUrl) {
    return { url: null, error: error?.message ?? 'Could not create signed download link.' };
  }
  return { url: data.signedUrl, error: null };
}
