import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { SupabaseSetupBanner } from '../components/SupabaseSetupBanner';
import { useAuth } from '../context/AuthContext';

export function ForgotPasswordPage() {
  const { isConfigured, sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentTo(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter the email address associated with your account.');
      return;
    }

    setSubmitting(true);
    const result = await sendPasswordReset(trimmedEmail);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    setSentTo(trimmedEmail);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your recovery email and we will send a secure link to choose a new password."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Remembered your credentials?</span>
          <Link
            to="/login"
            className="font-medium text-violet hover:text-electric dark:text-electric dark:hover:text-ink transition-colors"
          >
            Back to sign in
          </Link>
        </div>
      }
    >
      <SupabaseSetupBanner />

      {sentTo ? (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-emerald/40 bg-emerald/10 p-5 text-sm text-ink"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald" strokeWidth={1.9} />
            <div className="space-y-1.5">
              <p className="font-display text-base font-semibold">Reset link sent</p>
              <p className="text-sm leading-relaxed text-muted">
                If an account exists for <span className="font-medium text-ink">{sentTo}</span>, you
                will receive a password recovery link shortly.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink hover:border-violet/60 transition-colors"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="reset-email" className="block text-sm font-medium text-ink">
              Recovery email
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[44px] rounded-lg border border-line bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!isConfigured || submitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-violet px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet/90 disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? 'Sending link...' : 'Send Reset Link'}</span>
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
