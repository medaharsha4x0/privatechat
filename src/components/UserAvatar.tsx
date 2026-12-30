import { User } from 'lucide-react';
import { isSafeHttpUrl } from '../lib/profile';

interface UserAvatarProps {
  src?: string | null;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  isOnline?: boolean;
}

const SIZE_CLASSES = {
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-12 w-12',
} as const;

export function UserAvatar({ src, alt, size = 'md', isOnline }: UserAvatarProps) {
  const safeSrc = isSafeHttpUrl(src) ? src : null;

  return (
    <div className={`relative shrink-0 ${SIZE_CLASSES[size]}`}>
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-line bg-elevated">
        {safeSrc ? (
          <img
            src={safeSrc}
            alt={alt}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <User className="h-4 w-4 text-muted" strokeWidth={1.7} />
        )}
      </div>
      {typeof isOnline === 'boolean' && isOnline && (
        <span
          title="Online"
          aria-label="Online"
          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald ring-2 ring-surface"
        />
      )}
    </div>
  );
}
