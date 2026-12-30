import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { SupabaseSetupBanner } from '../components/SupabaseSetupBanner';
import { useAuth } from '../context/AuthContext';

function getPasswordStrength(value: string): { label: string; score: number } {
  if (!value) return { label: '', score: 0 };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  if (score <= 1) return { label: 'Weak', score: 1 };
  if (score === 2) return { label: 'Fair', score: 2 };
  if (score === 3) return { label: 'Good', score: 3 };
  return { label: 'Strong', score: 4 };
}

export function RegisterPage() {
  const { user, loading, isConfigured, signUpWithEmail, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);

  const strength = getPasswordStrength(password);

  useEffect(() => {
    if (!loading && user && !verificationEmail) {
      navigate('/app', { replace: true });
    }
  }, [loading, user, verificationEmail, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerificationEmail(null);

    const normalizedHandle = handle.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(normalizedHandle)) {
      setError('Username must be 3–24 characters using lowercase letters, numbers, or underscores.');
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address for account recovery.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await signUpWithEmail(trimmedEmail, password, normalizedHandle);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.needsEmailVerification) {
      setVerificationEmail(trimmedEmail);
      setPassword('');
      setConfirmPassword('');
      return;
    }

    navigate('/app', { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    const result = await signInWithGoogle();
    if (result.error) {
      setGoogleLoading(false);
      setError(result.error);
    }
  };

  return (
    <AuthLayout
      title="Create your private identity"
      subtitle="Reserve a handle without sharing a phone number. Your email stays private for recovery."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Already have an account?</span>
          <Link
            to="/login"
            className="font-medium text-violet hover:text-electric dark:text-electric dark:hover:text-ink transition-colors"
          >
            Sign in
          </Link>
        </div>
      }
    >
      <SupabaseSetupBanner />

      {verificationEmail ? (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-emerald/40 bg-emerald/10 p-5 text-sm text-ink"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald" strokeWidth={1.9} />
            <div className="space-y-1.5">
              <p className="font-display text-base font-semibold">Check your email to verify</p>
              <p className="text-sm leading-relaxed text-muted">
                We sent a verification link to <span className="font-medium text-ink">{verificationEmail}</span>.
                Open that link to confirm your account, then sign in.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white hover:bg-violet/90 transition-colors"
          >
            Continue to Sign In
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          <GoogleAuthButton
            onClick={handleGoogleSignIn}
            loading={googleLoading}
            disabled={!isConfigured || submitting}
          />

          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
            <span>or create with email</span>
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="register-handle" className="block text-sm font-medium text-ink">
                Private handle
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted"
                >
                  @
                </span>
                <input
                  id="register-handle"
                  type="text"
                  autoComplete="username"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="alex.morgan"
                  className="w-full min-h-[44px] rounded-lg border border-line bg-card py-2.5 pl-8 pr-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="register-email" className="block text-sm font-medium text-ink">
                Recovery email
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[44px] rounded-lg border border-line bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="register-password" className="block text-sm font-medium text-ink">
                Password
              </label>
              <div className="relative">
                <input
                  id="register-password"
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
              {password && (
                <div className="flex items-center gap-3 pt-1">
                  <div className="flex flex-1 gap-1" aria-hidden="true">
                    {[1, 2, 3, 4].map((segment) => (
                      <span
                        key={segment}
                        className={`h-1 flex-1 rounded-full transition-colors ${
                          segment <= strength.score
                            ? strength.score >= 3
                              ? 'bg-emerald'
                              : strength.score === 2
                                ? 'bg-gold'
                                : 'bg-red-500'
                            : 'bg-line'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-muted">{strength.label}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="register-confirm" className="block text-sm font-medium text-ink">
                Confirm password
              </label>
              <input
                id="register-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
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
              disabled={!isConfigured || submitting || googleLoading}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-violet px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet/90 disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
            </button>
          </form>
        </div>
      )}
    </AuthLayout>
  );
}
