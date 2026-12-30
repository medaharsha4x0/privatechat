import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  Copy,
  Link2,
  Loader2,
  Share2,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildProfileShareUrl,
  isSafeHttpUrl,
  normalizeUsername,
  uploadAvatar,
  upsertProfile,
  validateUsernameFormat,
} from '../lib/profile';
import { UsernameField, type AvailabilityStatus } from './UsernameField';
import { QrCodeCard } from './QrCodeCard';

export function ProfileView() {
  const { user, profile, setProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [username, setUsername] = useState(profile?.username ?? '');
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [about, setAbout] = useState(profile?.about ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);
  const [availability, setAvailability] = useState<AvailabilityStatus>('unchanged');

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [copiedUuid, setCopiedUuid] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const userId = user?.id ?? '';
  const activeUsername = profile?.username ?? normalizeUsername(username);
  const shareUrl = activeUsername ? buildProfileShareUrl(activeUsername) : '';

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setError(null);
    setSuccessMessage(null);
    setUploadingAvatar(true);

    const uploadResult = await uploadAvatar(user.id, file);
    if (uploadResult.error || !uploadResult.publicUrl) {
      setUploadingAvatar(false);
      setError(uploadResult.error ?? 'Avatar upload failed.');
      e.target.value = '';
      return;
    }

    const nextAvatarUrl = uploadResult.publicUrl;
    setAvatarUrl(nextAvatarUrl);

    if (profile?.username) {
      const saveResult = await upsertProfile({
        id: user.id,
        username: profile.username,
        display_name: displayName,
        about,
        avatar_url: nextAvatarUrl,
      });
      if (saveResult.error || !saveResult.profile) {
        setError(saveResult.error ?? 'Avatar uploaded, but profile save failed.');
      } else {
        setProfile(saveResult.profile);
        setSuccessMessage('Avatar updated.');
      }
    }

    setUploadingAvatar(false);
    e.target.value = '';
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccessMessage(null);

    const normalized = normalizeUsername(username);
    const formatError = validateUsernameFormat(normalized);
    if (formatError) {
      setError(formatError);
      return;
    }
    if (availability === 'checking') {
      setError('Wait for the username check to finish.');
      return;
    }
    if (availability === 'taken') {
      setError('That username is already taken.');
      return;
    }

    setSaving(true);
    const result = await upsertProfile({
      id: user.id,
      username: normalized,
      display_name: displayName,
      about,
      avatar_url: avatarUrl,
    });
    setSaving(false);

    if (result.error || !result.profile) {
      setError(result.error ?? 'Could not save your profile.');
      return;
    }

    setProfile(result.profile);
    setUsername(result.profile.username ?? normalized);
    setDisplayName(result.profile.display_name);
    setAbout(result.profile.about);
    setSuccessMessage('Profile saved.');
  };

  const copyText = async (text: string, target: 'uuid' | 'link') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'uuid') {
        setCopiedUuid(true);
        window.setTimeout(() => setCopiedUuid(false), 1800);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      setError('Clipboard copy failed in this browser.');
    }
  };

  const handleShareProfile = async () => {
    if (!shareUrl) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${displayName || `@${activeUsername}`} on PRIVATECHAT`,
          text: `Connect with @${activeUsername} on PRIVATECHAT`,
          url: shareUrl,
        });
        return;
      } catch {
        // User dismissed native share sheet or unsupported; fall back to copy
      }
    }
    await copyText(shareUrl, 'link');
  };

  const saveDisabled =
    saving ||
    uploadingAvatar ||
    availability === 'checking' ||
    availability === 'taken' ||
    availability === 'invalid';

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Profile</h1>
        <p className="text-sm text-muted">
          Manage your public @username, display details, avatar, and shareable QR identity.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Edit Form */}
        <form
          onSubmit={handleSaveProfile}
          noValidate
          className="space-y-6 rounded-2xl border border-line bg-card p-6 sm:p-7 lg:col-span-7"
        >
          {/* Avatar row */}
          <div className="flex flex-wrap items-center gap-5 border-b border-line pb-6">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-line bg-elevated">
              {isSafeHttpUrl(avatarUrl) ? (
                <img
                  src={avatarUrl!}
                  alt={displayName || `@${activeUsername}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-muted">
                  <User className="h-8 w-8" strokeWidth={1.6} />
                </div>
              )}
              {uploadingAvatar && (
                <div className="absolute inset-0 flex items-center justify-center bg-canvas/70">
                  <Loader2 className="h-5 w-5 animate-spin text-ink" />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                className="sr-only"
                aria-label="Upload profile avatar"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:border-violet/60 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-muted" strokeWidth={1.8} />
                <span>{uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}</span>
              </button>
              <p className="text-xs text-muted">JPG, PNG, or WebP · Max 5 MB</p>
            </div>
          </div>

          <UsernameField
            id="profile-username"
            label="Username"
            value={username}
            currentUsername={profile?.username}
            excludeUserId={user?.id}
            onChange={setUsername}
            onStatusChange={setAvailability}
            disabled={saving}
          />

          <div className="space-y-2">
            <label htmlFor="profile-display-name" className="block text-sm font-medium text-ink">
              Display name
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="w-full min-h-[44px] rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="profile-about" className="block text-sm font-medium text-ink">
                About
              </label>
              <span className="text-xs text-muted tabular-nums">{about.length}/280</span>
            </div>
            <textarea
              id="profile-about"
              rows={3}
              maxLength={280}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Share a short note about how you prefer to connect."
              className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors resize-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          {successMessage && (
            <p role="status" className="text-sm font-medium text-emerald">
              {successMessage}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={saveDisabled}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-violet px-6 py-2 text-sm font-semibold text-white hover:bg-violet/90 disabled:cursor-not-allowed disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>

        {/* Right: Identity, Share Link & QR */}
        <div className="space-y-5 lg:col-span-5">
          {activeUsername && (
            <div className="rounded-2xl border border-line bg-card p-6">
              <h2 className="mb-4 font-display text-base font-semibold text-ink">
                Share via QR code
              </h2>
              <QrCodeCard value={shareUrl} username={activeUsername} />
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(shareUrl, 'link')}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-violet/60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-emerald" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5 text-muted" />
                  )}
                  <span>{copiedLink ? 'Copied link' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareProfile()}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-violet px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet/90 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>
          )}

          {/* Internal UUID Card */}
          <div className="space-y-3 rounded-2xl border border-line bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-display text-sm font-semibold text-ink">Internal User UUID</h2>
              <p className="text-xs text-muted">
                Your immutable account identifier. Email addresses are never stored in public
                profiles.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink tabular-nums">
                {userId || '—'}
              </code>
              <button
                type="button"
                onClick={() => void copyText(userId, 'uuid')}
                aria-label="Copy internal UUID"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:text-ink hover:bg-elevated transition-colors cursor-pointer"
              >
                {copiedUuid ? (
                  <Check className="h-3.5 w-3.5 text-emerald" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
