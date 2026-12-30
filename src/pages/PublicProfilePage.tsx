import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Lock, User } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { buildProfileShareUrl, isSafeHttpUrl, normalizeUsername } from '../lib/profile';
import type { UserProfile } from '../types';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { QrCodeCard } from '../components/QrCodeCard';
import { useAuth } from '../context/AuthContext';

export function PublicProfilePage() {
  const { username: rawUsername } = useParams<{ username: string }>();
  const { user, loading: authLoading } = useAuth();
  const normalized = normalizeUsername(rawUsername ?? '');

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!normalized || !supabase || !user) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, about, created_at, updated_at')
        .eq('username', normalized)
        .maybeSingle();

      if (active) {
        setProfile((data as UserProfile | null) ?? null);
        setLoading(false);
      }
    }

    if (!authLoading) {
      void load();
    }

    return () => {
      active = false;
    };
  }, [normalized, user, authLoading]);

  const handleCopy = async () => {
    if (!normalized) return;
    try {
      await navigator.clipboard.writeText(buildProfileShareUrl(normalized));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="inline-flex items-center">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              to={user ? '/app' : '/login'}
              className="rounded-lg bg-violet px-4 py-2 text-xs font-semibold text-white hover:bg-violet/90 transition-colors whitespace-nowrap"
            >
              {user ? 'Open App' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-14 sm:px-8">
        <Link
          to={user ? '/app' : '/'}
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
          <span>{user ? 'Back to workspace' : 'Back to home'}</span>
        </Link>

        {authLoading || loading ? (
          <div className="space-y-4 rounded-2xl border border-line bg-card p-8">
            <div className="h-16 w-16 rounded-full bg-elevated animate-pulse" />
            <div className="h-6 w-48 rounded-md bg-elevated animate-pulse" />
            <div className="h-4 w-full rounded-md bg-elevated/80 animate-pulse" />
          </div>
        ) : !user ? (
          <div className="space-y-5 rounded-2xl border border-line bg-card p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet/12 text-violet dark:bg-violet/20 dark:text-electric">
              <Lock className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-semibold text-ink">@{normalized}</h1>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">
                Profiles on PRIVATECHAT are visible only to authenticated members. Sign in to view
                this profile.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                to="/login"
                state={{ from: `/u/${normalized}` }}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-violet px-6 py-2 text-sm font-semibold text-white hover:bg-violet/90 transition-colors"
              >
                Sign In to View
              </Link>
              <Link
                to="/register"
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-line bg-surface px-5 py-2 text-sm font-medium text-ink hover:border-violet/60 transition-colors"
              >
                Create Account
              </Link>
            </div>
          </div>
        ) : !profile ? (
          <div className="space-y-3 rounded-2xl border border-line bg-card p-8 text-center">
            <h1 className="font-display text-xl font-semibold text-ink">Profile not found</h1>
            <p className="text-sm text-muted">
              No member is currently registered under @{normalized}.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 rounded-2xl border border-line bg-card p-6 sm:grid-cols-12 sm:p-8">
            <div className="space-y-5 sm:col-span-7">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-elevated">
                  {isSafeHttpUrl(profile.avatar_url) ? (
                    <img
                      src={profile.avatar_url!}
                      alt={profile.display_name || `@${profile.username}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-7 w-7 text-muted" strokeWidth={1.6} />
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="truncate font-display text-2xl font-semibold text-ink">
                    {profile.display_name || `@${profile.username}`}
                  </h1>
                  <p className="text-sm text-muted">@{profile.username}</p>
                </div>
              </div>

              <p className="text-[15px] leading-relaxed text-muted">
                {profile.about || 'No bio added yet.'}
              </p>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-ink hover:border-violet/60 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-muted" />
                  )}
                  <span>{copied ? 'Link copied' : 'Copy profile link'}</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-5">
              <QrCodeCard
                value={buildProfileShareUrl(profile.username ?? normalized)}
                username={profile.username ?? normalized}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
