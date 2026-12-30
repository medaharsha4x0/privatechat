import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Loader2, LogOut } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { UsernameField, type AvailabilityStatus } from '../components/UsernameField';
import { useAuth } from '../context/AuthContext';
import { normalizeUsername, upsertProfile, validateUsernameFormat } from '../lib/profile';

export function OnboardingPage() {
  const { user, profile, profileError, loading, profileLoading, setProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const initialSuggested =
    typeof user?.user_metadata?.handle === 'string'
      ? normalizeUsername(user.user_metadata.handle)
      : '';

  const [username, setUsername] = useState(initialSuggested);
  const [displayName, setDisplayName] = useState(
    profile?.display_name ||
      (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : ''),
  );
  const [availability, setAvailability] = useState<AvailabilityStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && !profileLoading && profile?.username) {
      navigate('/app', { replace: true });
    }
  }, [loading, profileLoading, profile?.username, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user) return;

    const normalized = normalizeUsername(username);
    const formatError = validateUsernameFormat(normalized);
    if (formatError) {
      setError(formatError);
      return;
    }
    if (availability === 'checking') {
      setError('Wait a moment while we verify username availability.');
      return;
    }
    if (availability === 'taken') {
      setError('That username is already taken. Choose another.');
      return;
    }

    setSubmitting(true);
    const result = await upsertProfile({
      id: user.id,
      username: normalized,
      display_name: displayName.trim() || normalized,
    });
    setSubmitting(false);

    if (result.error || !result.profile) {
      setError(result.error ?? 'Could not save your username.');
      return;
    }

    setProfile(result.profile);
    navigate('/app', { replace: true });
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout
      title="Choose your unique username"
      subtitle="People will find and verify you using your @username. Your email stays private and is never published."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="text-muted hover:text-ink transition-colors">
            Return to home
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>Sign out</span>
          </button>
        </div>
      }
    >
      {profileError && (
        <div
          role="status"
          className="mb-5 flex items-start gap-3 rounded-xl border border-gold/45 bg-gold/10 p-4 text-xs leading-relaxed text-ink"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" strokeWidth={1.9} />
          <div className="space-y-1">
            <p className="font-semibold">Database setup required</p>
            <p className="text-muted">
              {profileError}. Run <code className="font-mono text-ink">supabase/schema.sql</code>{' '}
              in your Supabase SQL Editor, then refresh this page.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <UsernameField
          id="onboarding-username"
          label="Unique username"
          value={username}
          excludeUserId={user?.id}
          onChange={setUsername}
          onStatusChange={setAvailability}
          disabled={submitting}
        />

        <div className="space-y-2">
          <label htmlFor="onboarding-display-name" className="block text-sm font-medium text-ink">
            Display name
          </label>
          <input
            id="onboarding-display-name"
            type="text"
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Alex Morgan"
            className="w-full min-h-[44px] rounded-lg border border-line bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
          />
          <p className="text-xs text-muted">Optional. You can edit this anytime in your profile.</p>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || availability === 'checking' || availability === 'taken' || availability === 'invalid'}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-violet px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet/90 disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{submitting ? 'Saving username...' : 'Continue to PRIVATECHAT'}</span>
        </button>
      </form>
    </AuthLayout>
  );
}
