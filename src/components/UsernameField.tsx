import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import {
  checkUsernameAvailability,
  normalizeUsername,
  validateUsernameFormat,
} from '../lib/profile';

export type AvailabilityStatus = 'idle' | 'unchanged' | 'invalid' | 'checking' | 'available' | 'taken' | 'error';

interface UsernameFieldProps {
  id?: string;
  label?: string;
  value: string;
  currentUsername?: string | null;
  excludeUserId?: string;
  onChange: (normalizedValue: string) => void;
  onStatusChange?: (status: AvailabilityStatus) => void;
  disabled?: boolean;
}

export function UsernameField({
  id = 'username-field',
  label = 'Username',
  value,
  currentUsername,
  excludeUserId,
  onChange,
  onStatusChange,
  disabled = false,
}: UsernameFieldProps) {
  const [status, setStatus] = useState<AvailabilityStatus>('idle');
  const [feedback, setFeedback] = useState<string>('3–24 chars: lowercase letters, numbers, underscores.');

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    const normalized = normalizeUsername(value);
    const currentNormalized = currentUsername ? normalizeUsername(currentUsername) : null;

    if (!normalized) {
      setStatus('idle');
      setFeedback('3–24 chars: lowercase letters, numbers, underscores.');
      return;
    }

    const formatError = validateUsernameFormat(normalized);
    if (formatError) {
      setStatus('invalid');
      setFeedback(formatError);
      return;
    }

    if (currentNormalized && normalized === currentNormalized) {
      setStatus('unchanged');
      setFeedback('This is your current username.');
      return;
    }

    let cancelled = false;
    setStatus('checking');
    setFeedback('Checking availability...');

    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(normalized, excludeUserId);
      if (cancelled) return;
      if (result.error) {
        setStatus('error');
        setFeedback(result.error);
        return;
      }
      if (result.available) {
        setStatus('available');
        setFeedback(`@${normalized} is available.`);
      } else {
        setStatus('taken');
        setFeedback(`@${normalized} is already taken.`);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, currentUsername, excludeUserId]);

  const handleInputChange = (raw: string) => {
    const cleaned = raw.toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');
    onChange(cleaned);
  };

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted"
        >
          @
        </span>
        <input
          id={id}
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={24}
          disabled={disabled}
          value={value}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="your_handle"
          className="w-full min-h-[44px] rounded-lg border border-line bg-card py-2.5 pl-8 pr-10 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric disabled:opacity-60 transition-colors"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
          {status === 'checking' && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
          {status === 'available' && <CheckCircle2 className="h-4 w-4 text-emerald" />}
          {(status === 'taken' || status === 'invalid' || status === 'error') && (
            <XCircle className="h-4 w-4 text-red-500" />
          )}
        </span>
      </div>
      <p
        aria-live="polite"
        className={`text-xs ${
          status === 'available'
            ? 'text-emerald'
            : status === 'taken' || status === 'invalid' || status === 'error'
              ? 'text-red-600 dark:text-red-400'
              : 'text-muted'
        }`}
      >
        {feedback}
      </p>
    </div>
  );
}
