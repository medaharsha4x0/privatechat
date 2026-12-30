import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { SupabaseSetupBanner } from '../components/SupabaseSetupBanner';
import { useAuth } from '../context/AuthContext';

export function ResetPasswordPage() {
  const { user, loading, isConfigured, updatePassword } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updated, setUpdated] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await updatePassword(password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    setUpdated(true);
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password to finish recovering your account."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Need a fresh recovery link?</span>
          <Link
            to="/forgot-password"
            className="font-medium text-violet hover:text-electric dark:text-electric dark:hover:text-ink transition-colors"
          >
            Request reset email
          </Link>
        </div>
      }
    >
      <SupabaseSetupBanner />

      {updated ? (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-emerald/40 bg-emerald/10 p-5 text-sm text-ink"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald" strokeWidth={1.9} />
            <div className="space-y-1.5">
              <p className="font-display text-base font-semibold">Password updated</p>
              <p className="text-sm leading-relaxed text-muted">
                Your new password is saved. You can continue straight into your workspace.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/app', { replace: true })}
            className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white hover:bg-violet/90 transition-colors cursor-pointer"
          >
            Open App
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-3 py-4" aria-busy="true">
          <div className="h-11 w-full rounded-lg bg-elevated animate-pulse" />
          <div className="h-11 w-full rounded-lg bg-elevated animate-pulse" />
        </div>
      ) : isConfigured && !user ? (
        <div className="space-y-4 rounded-xl border border-line bg-card p-5 text-sm text-muted">
          <p className="font-display font-semibold text-ink">Recovery link required</p>
          <p className="leading-relaxed">
            Open this page from the password reset link sent to your email so we can verify your
            recovery session.
          </p>
          <Link
            to="/forgot-password"
            className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white hover:bg-violet/90 transition-colors"
          >
            Request New Reset Link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="new-password" className="block text-sm font-medium text-ink">
              New password
            </label>
            <div className="relative">
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full min-h-[44px] rounded-lg border border-line bg-card px-3.5 py-2.5 pr-11 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-md text-muted hover:text-ink transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="confirm-new-password" className="block text-sm font-medium text-ink">
              Confirm new password
            </label>
            <input
              id="confirm-new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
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
            <span>{submitting ? 'Updating password...' : 'Update Password'}</span>
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
