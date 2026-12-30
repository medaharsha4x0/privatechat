import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface QrCodeCardProps {
  value: string;
  username: string;
}

export function QrCodeCard({ value, username }: QrCodeCardProps) {
  const { theme } = useTheme();
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setError(null);

    const isDark = theme === 'dark';
    QRCode.toDataURL(value, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: isDark ? '#F5F5FA' : '#12172A',
        light: isDark ? '#1D2540' : '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setError('Could not generate QR code.');
      });

    return () => {
      active = false;
    };
  }, [value, theme]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `privatechat-${username || 'profile'}-qr.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex h-[200px] w-[200px] items-center justify-center overflow-hidden rounded-xl border border-line bg-card p-2">
        {error ? (
          <p className="text-center text-xs text-muted">{error}</p>
        ) : dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code linking to @${username} profile`}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="h-full w-full rounded-lg bg-elevated animate-pulse" />
        )}
      </div>

      <div className="text-center space-y-1">
        <p className="font-display text-sm font-semibold text-ink">@{username}</p>
        <p className="text-xs text-muted">Scan to open this private profile link</p>
      </div>

      <button
        type="button"
        onClick={handleDownload}
        disabled={!dataUrl}
        className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-line bg-card px-4 py-1.5 text-xs font-medium text-ink hover:border-violet/60 disabled:opacity-50 transition-colors cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 text-muted" strokeWidth={1.8} />
        <span>Download QR PNG</span>
      </button>
    </div>
  );
}
