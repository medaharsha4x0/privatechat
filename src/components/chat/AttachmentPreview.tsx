import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Film,
  Loader2,
  Music,
  X,
} from 'lucide-react';
import {
  createSignedAttachmentUrl,
  formatFileSize,
  getAttachmentCategory,
  getAttachmentLabel,
} from '../../lib/attachments';
import type { AttachmentRecord } from '../../types';

interface AttachmentPreviewProps {
  attachment: AttachmentRecord;
  isSelf: boolean;
}

export function AttachmentPreview({ attachment, isSelf }: AttachmentPreviewProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const category = getAttachmentCategory(attachment.mime_type);
  const label = getAttachmentLabel(attachment.mime_type);
  const sizeLabel = formatFileSize(attachment.size_bytes);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      createSignedAttachmentUrl(attachment.storage_path, { expiresIn: 3600 }),
      createSignedAttachmentUrl(attachment.storage_path, {
        expiresIn: 3600,
        download: attachment.file_name,
      }),
    ]).then(([previewRes, dlRes]) => {
      if (cancelled) return;
      setLoading(false);
      if (previewRes.error || !previewRes.url) {
        setError(previewRes.error ?? 'Failed to load attachment.');
        return;
      }
      setSignedUrl(previewRes.url);
      setDownloadUrl(dlRes.url ?? previewRes.url);
    });

    return () => {
      cancelled = true;
    };
  }, [attachment.storage_path, attachment.file_name]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen]);

  const cardSurface = isSelf
    ? 'border-white/20 bg-white/10 text-white'
    : 'border-line bg-surface text-ink';

  const subtleText = isSelf ? 'text-white/75' : 'text-muted';
  const actionBtn = isSelf
    ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
    : 'border-line bg-card text-ink hover:border-violet/60';

  if (loading) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${cardSurface}`}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        <span className="truncate">Loading {attachment.file_name}...</span>
      </div>
    );
  }

  if (error || !signedUrl) {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${cardSurface}`}
      >
        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-gold" />
        <span className="truncate">{error ?? 'Attachment unavailable'}</span>
      </div>
    );
  }

  if (category === 'image') {
    return (
      <>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={`View ${attachment.file_name} full size`}
            className="block overflow-hidden rounded-xl border border-black/10 focus:outline-none focus:ring-2 focus:ring-electric cursor-pointer"
          >
            <img
              src={signedUrl}
              alt={attachment.file_name}
              loading="lazy"
              className="max-h-72 w-full max-w-[300px] object-cover transition-transform duration-200 hover:scale-[1.02]"
            />
          </button>
          <div className={`flex items-center justify-between gap-2 text-[11px] ${subtleText}`}>
            <span className="truncate">{attachment.file_name}</span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="font-mono tabular-nums">{sizeLabel}</span>
              <a
                href={downloadUrl ?? signedUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={attachment.file_name}
                aria-label={`Download ${attachment.file_name}`}
                className="hover:underline inline-flex items-center gap-0.5"
              >
                <Download className="h-3 w-3" />
              </a>
            </span>
          </div>
        </div>

        {lightboxOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={attachment.file_name}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close image preview"
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[90vh] max-w-[92vw] flex-col items-center gap-3"
            >
              <img
                src={signedUrl}
                alt={attachment.file_name}
                className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
              />
              <div className="flex items-center gap-3 text-xs text-white/85">
                <span className="max-w-xs truncate">{attachment.file_name}</span>
                <span className="font-mono tabular-nums text-white/60">{sizeLabel}</span>
                <a
                  href={downloadUrl ?? signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={attachment.file_name}
                  className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  if (category === 'video') {
    return (
      <div className="space-y-1.5">
        <video
          src={signedUrl}
          controls
          preload="metadata"
          className="max-h-72 w-full max-w-[320px] rounded-xl border border-black/15 bg-black"
        />
        <div className={`flex items-center justify-between gap-2 text-[11px] ${subtleText}`}>
          <span className="inline-flex min-w-0 items-center gap-1">
            <Film className="h-3 w-3 shrink-0" />
            <span className="truncate">{attachment.file_name}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="font-mono tabular-nums">{sizeLabel}</span>
            <a
              href={downloadUrl ?? signedUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={attachment.file_name}
              aria-label={`Download ${attachment.file_name}`}
              className="hover:underline"
            >
              <Download className="h-3 w-3" />
            </a>
          </span>
        </div>
      </div>
    );
  }

  if (category === 'audio') {
    return (
      <div className={`space-y-2 rounded-xl border p-2.5 min-w-[240px] max-w-[300px] ${cardSurface}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium">
            <Music className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{attachment.file_name}</span>
          </span>
          <span className={`shrink-0 font-mono text-[10px] tabular-nums ${subtleText}`}>
            {sizeLabel}
          </span>
        </div>
        <audio src={signedUrl} controls preload="metadata" className="h-9 w-full" />
        <div className="flex justify-end">
          <a
            href={downloadUrl ?? signedUrl}
            target="_blank"
            rel="noopener noreferrer"
            download={attachment.file_name}
            className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline ${subtleText}`}
          >
            <Download className="h-3 w-3" />
            <span>Download</span>
          </a>
        </div>
      </div>
    );
  }

  // PDF & Documents card
  return (
    <div
      className={`flex min-w-[220px] max-w-[300px] flex-col gap-2.5 rounded-xl border p-3 ${cardSurface}`}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            isSelf ? 'bg-white/15' : 'bg-violet/10 text-violet dark:text-electric'
          }`}
        >
          <FileText className="h-4 w-4" strokeWidth={1.8} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold" title={attachment.file_name}>
            {attachment.file_name}
          </div>
          <div className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${subtleText}`}>
            <span>{label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{sizeLabel}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <a
          href={signedUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${actionBtn}`}
        >
          <ExternalLink className="h-3 w-3" />
          <span>Open</span>
        </a>
        <a
          href={downloadUrl ?? signedUrl}
          target="_blank"
          rel="noopener noreferrer"
          download={attachment.file_name}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${actionBtn}`}
        >
          <Download className="h-3 w-3" />
          <span>Download</span>
        </a>
      </div>
    </div>
  );
}
