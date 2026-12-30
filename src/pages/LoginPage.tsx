import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { SupabaseSetupBanner } from '../components/SupabaseSetupBanner';
import { useAuth } from '../context/AuthContext';

function getSafeRedirectPath(state: unknown): string {
  if (
    state &&
    typeof state === 'object' &&
    'from' in state &&
    typeof (state as { from?: unknown }).from === 'string'
  ) {
    const candidate = (state as { from: string }).from;
    if (candidate.startsWith('/') && !candidate.startsWith('//') && !candidate.startsWith('/login')) {
      return candidate;
    }
  }
  return '/app';
}

export function LoginPage() {
  const { user, loading, isConfigured, signInWithEmail, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = getSafeRedirectPath(location.state);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [loading, user, navigate, redirectTarget]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    const result = await signInWithEmail(trimmedEmail, password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    navigate(redirectTarget, { replace: true });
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
      title="Sign in to PRIVATECHAT"
      subtitle="Enter the email and password associated with your private account."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>New to PRIVATECHAT?</span>
          <Link
            to="/register"
            className="font-medium text-violet hover:text-electric dark:text-electric dark:hover:text-ink transition-colors"
          >
            Create an account
          </Link>
        </div>
      }
    >
      <SupabaseSetupBanner />

      <div className="space-y-5">
        <GoogleAuthButton
          onClick={handleGoogleSignIn}
          loading={googleLoading}
          disabled={!isConfigured || submitting}
        />

        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" aria-hidden="true" />
          <span>or sign in with email</span>
          <span className="h-px flex-1 bg-line" aria-hidden="true" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="login-email" className="block text-sm font-medium text-ink">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[44px] rounded-lg border border-line bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="login-password" className="block text-sm font-medium text-ink">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-muted hover:text-ink transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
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

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!isConfigured || submitting || googleLoading}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-violet px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet/90 disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>
      </div>
    </AuthLayout>
  );
}
