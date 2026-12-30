import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Bell,
  Check,
  Copy,
  Download,
  Laptop,
  Loader2,
  Lock,
  Moon,
  Palette,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { unblockUser, formatConversationTime } from '../../lib/chatService';
import {
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  requestBrowserNotificationPermission,
} from '../../lib/notifications';
import {
  deleteMyAccount,
  deleteUserDevice,
  exportAccountDataJson,
  fetchUserDevices,
  registerCurrentDevice,
  revokeUserDevice,
  setDeviceTrusted,
} from '../../lib/settings';
import type {
  AllowRequestsPolicy,
  BlockedUserRecord,
  ThemeMode,
  UserDeviceRecord,
  UserSettings,
} from '../../types';
import { UserAvatar } from '../UserAvatar';

type SettingsTab = 'account' | 'privacy' | 'notifications' | 'appearance' | 'blocked' | 'devices' | 'data';

interface SettingsDashboardProps {
  settings: UserSettings;
  settingsSaving: boolean;
  settingsError: string | null;
  blockedUsers: BlockedUserRecord[];
  onUpdateSettings: (next: UserSettings) => Promise<void>;
  onOpenProfile: () => void;
  onRefreshAll: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAccountDeleted: () => Promise<void>;
  signingOut: boolean;
}

const TABS: { id: SettingsTab; label: string; icon: typeof Shield }[] = [
  { id: 'account', label: 'Account', icon: UserCircle2 },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'blocked', label: 'Blocked Users', icon: Ban },
  { id: 'devices', label: 'Active Devices', icon: Laptop },
  { id: 'data', label: 'Data & Danger', icon: ShieldAlert },
];

const REQUEST_POLICIES: { value: AllowRequestsPolicy; label: string; description: string }[] = [
  {
    value: 'everyone',
    label: 'Everyone',
    description: 'Any authenticated member who knows your @username or UUID can request to chat.',
  },
  {
    value: 'contacts_only',
    label: 'Contacts only',
    description: 'Only people already in your contacts directory can send new requests.',
  },
  {
    value: 'nobody',
    label: 'Nobody',
    description: 'Pause all new incoming chat requests while keeping existing conversations active.',
  },
];

const RETENTION_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Keep until deleted' },
  { value: 86400, label: '24 hours' },
  { value: 604800, label: '7 days' },
  { value: 2592000, label: '30 days' },
];

function SwitchControl({
  id,
  checked,
  onToggle,
  tone = 'emerald',
}: {
  id: string;
  checked: boolean;
  onToggle: () => void;
  tone?: 'emerald' | 'gold';
}) {
  const activeClass =
    tone === 'gold' ? 'border-gold bg-gold' : 'border-emerald bg-emerald';

  return (
    <button
      type="button"
      role="switch"
      aria-labelledby={id}
      aria-checked={checked}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
        checked ? activeClass : 'border-line bg-surface'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function SettingsDashboard({
  settings,
  settingsSaving,
  settingsError,
  blockedUsers,
  onUpdateSettings,
  onOpenProfile,
  onRefreshAll,
  onSignOut,
  onAccountDeleted,
  signingOut,
}: SettingsDashboardProps) {
  const { user, profile, deviceFingerprint, cryptoError, updatePassword } = useAuth();
  const { theme, setTheme } = useTheme();
  const currentUserId = user?.id ?? '';

  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [copiedId, setCopiedId] = useState(false);

  // Change password state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Notifications local message & browser permission
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(
    () => getBrowserNotificationPermission(),
  );
  const [notifMessage, setNotifMessage] = useState<string | null>(null);

  // Blocked users state
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [blockedError, setBlockedError] = useState<string | null>(null);

  // Active devices state
  const [devices, setDevices] = useState<UserDeviceRecord[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [deviceBusyId, setDeviceBusyId] = useState<string | null>(null);
  const [confirmDeleteDeviceId, setConfirmDeleteDeviceId] = useState<string | null>(null);

  // Data export state
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Account deletion state
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const expectedConfirm = profile?.username ? `@${profile.username}` : 'DELETE';

  const loadDevices = useCallback(async () => {
    if (!currentUserId) return;
    setDevicesLoading(true);
    setDevicesError(null);
    if (deviceFingerprint) {
      await registerCurrentDevice(currentUserId, deviceFingerprint);
    }
    const res = await fetchUserDevices(currentUserId);
    setDevicesLoading(false);
    if (res.error) {
      setDevicesError(res.error);
    } else {
      setDevices(res.devices);
    }
  }, [currentUserId, deviceFingerprint]);

  useEffect(() => {
    if (activeTab === 'devices') {
      void loadDevices();
    }
  }, [activeTab, loadDevices]);

  const handleCopyId = async () => {
    if (!currentUserId) return;
    try {
      await navigator.clipboard.writeText(currentUserId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    if (newPassword.length < 8) {
      setPasswordStatus({ type: 'err', text: 'Password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: 'err', text: 'Passwords do not match.' });
      return;
    }

    setPasswordBusy(true);
    const res = await updatePassword(newPassword);
    setPasswordBusy(false);

    if (res.error) {
      setPasswordStatus({ type: 'err', text: res.error });
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    setPasswordStatus({ type: 'ok', text: 'Your password has been updated.' });
  };

  const handleToggleBrowserAlerts = async () => {
    setNotifMessage(null);
    const turningOn = !settings.browser_notifications;
    if (!turningOn) {
      await onUpdateSettings({ ...settings, browser_notifications: false });
      return;
    }
    if (!isBrowserNotificationSupported()) {
      setBrowserPermission('unsupported');
      setNotifMessage('Browser notifications are not supported in this browser.');
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setBrowserPermission(perm);
    if (perm !== 'granted') {
      setNotifMessage(
        'Notification permission was blocked. Allow notifications in your browser site settings.',
      );
      return;
    }
    await onUpdateSettings({ ...settings, browser_notifications: true });
  };

  const handleSelectTheme = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    await onUpdateSettings({ ...settings, theme: nextTheme });
  };

  const handleUnblock = async (blockedId: string) => {
    if (!currentUserId) return;
    setBlockedError(null);
    setUnblockingId(blockedId);
    const res = await unblockUser(currentUserId, blockedId);
    setUnblockingId(null);
    if (res.error) {
      setBlockedError(res.error);
      return;
    }
    await onRefreshAll();
  };

  const handleToggleDeviceTrust = async (device: UserDeviceRecord) => {
    setDeviceBusyId(device.id);
    setDevicesError(null);
    const res = await setDeviceTrusted(device.id, !device.is_trusted);
    setDeviceBusyId(null);
    if (res.error) {
      setDevicesError(res.error);
      return;
    }
    setDevices((prev) =>
      prev.map((d) => (d.id === device.id ? { ...d, is_trusted: !device.is_trusted } : d)),
    );
  };

  const handleRevokeDevice = async (device: UserDeviceRecord) => {
    setDeviceBusyId(device.id);
    setDevicesError(null);
    const res = await revokeUserDevice(device.id);
    setDeviceBusyId(null);
    if (res.error) {
      setDevicesError(res.error);
      return;
    }
    await loadDevices();
  };

  const handleDeleteDevice = async (deviceId: string) => {
    setDeviceBusyId(deviceId);
    setDevicesError(null);
    const res = await deleteUserDevice(deviceId);
    setDeviceBusyId(null);
    setConfirmDeleteDeviceId(null);
    if (res.error) {
      setDevicesError(res.error);
      return;
    }
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
  };

  const handleExportData = async () => {
    if (!currentUserId || exporting) return;
    setExporting(true);
    setExportResult(null);
    const res = await exportAccountDataJson(currentUserId, user?.email ?? null);
    setExporting(false);
    if (res.error) {
      setExportResult({ type: 'err', text: res.error });
      return;
    }
    setExportResult({
      type: 'ok',
      text: `${res.summary} Saved as ${res.filename}.`,
    });
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== expectedConfirm) {
      setDeleteError(`Please type ${expectedConfirm} to confirm permanent deletion.`);
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const res = await deleteMyAccount();
    setDeleting(false);
    if (res.error) {
      setDeleteError(res.error);
      return;
    }
    await onAccountDeleted();
  };

  const displayName =
    profile?.display_name || (profile?.username ? `@${profile.username}` : 'PRIVATECHAT member');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Settings & Privacy
          </h1>
          <p className="text-sm text-muted">
            Control your account, privacy policies, notifications, devices, and exported data.
          </p>
        </div>

        {settingsSaving && (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs text-muted"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Saving preferences...</span>
          </span>
        )}
      </div>

      {settingsError && (
        <div
          role="alert"
          className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-xs text-ink"
        >
          {settingsError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
        {/* Category Navigation */}
        <nav
          aria-label="Settings sections"
          className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const showBlockedCount = tab.id === 'blocked' && blockedUsers.length > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[40px] shrink-0 items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'border border-line bg-card text-ink'
                    : 'border border-transparent text-muted hover:bg-card/50 hover:text-ink'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? tab.id === 'data'
                          ? 'text-red-500'
                          : 'text-violet dark:text-electric'
                        : 'text-muted'
                    }`}
                    strokeWidth={1.8}
                  />
                  <span>{tab.label}</span>
                </span>
                {showBlockedCount && (
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    {blockedUsers.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Settings Panel */}
        <section className="min-w-0">
          {activeTab === 'account' && (
            <div className="divide-y divide-line rounded-2xl border border-line bg-card">
              <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <UserAvatar src={profile?.avatar_url} alt={displayName} size="md" isOnline />
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-ink">
                      {displayName}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {profile?.username ? `@${profile.username}` : 'No username set'}
                    </div>
                    {user?.email && (
                      <div className="mt-0.5 truncate text-xs text-muted">
                        Private email: <span className="text-ink/85">{user.email}</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-violet/60 transition-colors cursor-pointer shrink-0"
                >
                  Edit Profile
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink">Internal Account UUID</div>
                  <div className="mt-0.5 truncate font-mono text-xs text-muted tabular-nums">
                    {currentUserId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-violet/60 transition-colors cursor-pointer shrink-0"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-muted" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>

              <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4 p-5">
                <div>
                  <h2 className="text-sm font-medium text-ink">Change Password</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Choose a strong password of at least 8 characters. If you signed in exclusively
                    with Google OAuth, setting a password adds email sign-in to your account.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="settings-new-password" className="block text-xs font-medium text-ink">
                      New password
                    </label>
                    <input
                      id="settings-new-password"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="min-h-[42px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-confirm-password"
                      className="block text-xs font-medium text-ink"
                    >
                      Confirm password
                    </label>
                    <input
                      id="settings-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="min-h-[42px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric"
                    />
                  </div>
                </div>

                {passwordStatus && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      passwordStatus.type === 'ok'
                        ? 'border-emerald/40 bg-emerald/10 text-ink'
                        : 'border-red-500/40 bg-red-500/10 text-ink'
                    }`}
                  >
                    {passwordStatus.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={passwordBusy || !newPassword || !confirmPassword}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-violet px-4 py-2 text-xs font-semibold text-white hover:bg-violet/90 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {passwordBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{passwordBusy ? 'Updating...' : 'Update Password'}</span>
                </button>
              </form>

              <div className="flex items-center justify-between gap-4 p-5">
                <div>
                  <div className="text-sm font-medium text-ink">Current Session</div>
                  <div className="text-xs text-muted">Sign out from this browser</div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  disabled={signingOut}
                  className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-red-500/50 hover:text-red-500 disabled:opacity-60 transition-colors cursor-pointer shrink-0"
                >
                  {signingOut ? 'Logging out...' : 'Logout'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="divide-y divide-line rounded-2xl border border-line bg-card">
              <div className="space-y-3 p-5">
                <div>
                  <h2 className="text-sm font-medium text-ink">Who can send chat requests</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Enforced directly on the server when someone tries to start a conversation with
                    you.
                  </p>
                </div>

                <div role="radiogroup" aria-label="Chat request privacy" className="grid gap-2">
                  {REQUEST_POLICIES.map((option) => {
                    const selected = settings.allow_requests_from === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() =>
                          void onUpdateSettings({ ...settings, allow_requests_from: option.value })
                        }
                        className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-violet bg-violet/10 dark:border-electric'
                            : 'border-line bg-surface hover:border-violet/40'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected ? 'border-violet bg-violet' : 'border-muted/60'
                          }`}
                        >
                          {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-ink">{option.label}</div>
                          <div className="mt-0.5 text-xs text-muted">{option.description}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div id="priv-receipts-label" className="text-sm font-medium text-ink">
                      Read Receipts
                    </div>
                    <div className="text-xs text-muted">
                      Let contacts see when you have read their latest messages
                    </div>
                  </div>
                  <SwitchControl
                    id="priv-receipts-label"
                    checked={settings.show_read_receipts}
                    onToggle={() =>
                      void onUpdateSettings({
                        ...settings,
                        show_read_receipts: !settings.show_read_receipts,
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div id="priv-typing-label" className="text-sm font-medium text-ink">
                      Typing Indicators
                    </div>
                    <div className="text-xs text-muted">
                      Broadcast when you are actively typing inside a chat
                    </div>
                  </div>
                  <SwitchControl
                    id="priv-typing-label"
                    checked={settings.show_typing_indicators}
                    onToggle={() =>
                      void onUpdateSettings({
                        ...settings,
                        show_typing_indicators: !settings.show_typing_indicators,
                      })
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <label htmlFor="priv-retention" className="text-sm font-medium text-ink">
                    Default Retention Preference
                  </label>
                  <p className="mt-0.5 text-xs text-muted">
                    Saved preference for future disappearing message timers
                  </p>
                </div>
                <select
                  id="priv-retention"
                  value={settings.default_retention_seconds ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    void onUpdateSettings({
                      ...settings,
                      default_retention_seconds: raw ? Number(raw) : null,
                    });
                  }}
                  className="min-h-[40px] rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink focus:border-violet dark:focus:border-electric cursor-pointer"
                >
                  {RETENTION_OPTIONS.map((opt) => (
                    <option key={opt.label} value={opt.value ?? ''}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                    <Lock className="h-4 w-4 text-emerald" strokeWidth={1.8} />
                    <span>Device Encryption Key</span>
                  </div>
                  <span className="font-mono text-xs text-emerald">
                    ECDH P-256 · AES-GCM-256
                  </span>
                </div>
                <div className="font-mono text-xs text-muted tabular-nums">
                  {cryptoError
                    ? cryptoError
                    : deviceFingerprint
                      ? `Fingerprint: ${deviceFingerprint}`
                      : 'Initializing local keypair...'}
                </div>
                <p className="text-xs leading-relaxed text-muted">
                  Your private key is non-extractable and stored only in this browser’s IndexedDB.
                  Clearing site data or switching devices permanently removes access to messages
                  encrypted with this key; cloud backup and multi-device key sync are not enabled.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="divide-y divide-line rounded-2xl border border-line bg-card">
              <div className="p-5 space-y-1">
                <h2 className="text-sm font-medium text-ink">Notification Preferences</h2>
                <p className="text-xs text-muted">
                  Stored in your account so alerts behave consistently across sessions.
                </p>
                {notifMessage && (
                  <p
                    role="status"
                    className="mt-3 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-ink"
                  >
                    {notifMessage}
                  </p>
                )}
              </div>

              <div className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div id="notif-browser-label" className="text-sm font-medium text-ink">
                      Browser Alerts
                    </div>
                    <div className="text-xs text-muted">
                      Show desktop notifications when this tab is hidden
                      {browserPermission === 'denied' ? ' (blocked in browser settings)' : ''}
                    </div>
                  </div>
                  <SwitchControl
                    id="notif-browser-label"
                    checked={settings.browser_notifications}
                    onToggle={() => void handleToggleBrowserAlerts()}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div id="notif-sound-label" className="text-sm font-medium text-ink">
                      Notification Sound
                    </div>
                    <div className="text-xs text-muted">
                      Play a subtle synthesized chime for incoming messages and requests
                    </div>
                  </div>
                  <SwitchControl
                    id="notif-sound-label"
                    checked={settings.notification_sound}
                    onToggle={() =>
                      void onUpdateSettings({
                        ...settings,
                        notification_sound: !settings.notification_sound,
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div id="notif-dnd-label" className="text-sm font-medium text-ink">
                      Do Not Disturb
                    </div>
                    <div className="text-xs text-muted">
                      Silence sounds and desktop popups while keeping items in your inbox
                    </div>
                  </div>
                  <SwitchControl
                    id="notif-dnd-label"
                    checked={settings.dnd_enabled}
                    tone="gold"
                    onToggle={() =>
                      void onUpdateSettings({
                        ...settings,
                        dnd_enabled: !settings.dnd_enabled,
                      })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="rounded-2xl border border-line bg-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-medium text-ink">Theme</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Saved immediately in this browser and synced to your account settings.
                </p>
              </div>

              <div role="radiogroup" aria-label="Theme selection" className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      mode: 'dark' as ThemeMode,
                      label: 'Premium Dark',
                      desc: 'Deep midnight indigo canvas with violet and emerald accents.',
                      Icon: Moon,
                    },
                    {
                      mode: 'light' as ThemeMode,
                      label: 'Premium Light',
                      desc: 'High-contrast daylight surface with subtle slate borders.',
                      Icon: Sun,
                    },
                  ] as const
                ).map(({ mode, label, desc, Icon }) => {
                  const selected = theme === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => void handleSelectTheme(mode)}
                      className={`flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-violet bg-violet/10 dark:border-electric'
                          : 'border-line bg-surface hover:border-violet/40'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink">
                          <Icon className="h-4 w-4" strokeWidth={1.8} />
                        </div>
                        {selected && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald">
                            <Check className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="font-display text-sm font-semibold text-ink">{label}</div>
                        <p className="mt-0.5 text-xs text-muted">{desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'blocked' && (
            <div className="overflow-hidden rounded-2xl border border-line bg-card">
              <div className="border-b border-line p-5">
                <h2 className="text-sm font-medium text-ink">Blocked Users</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Blocked accounts cannot send you chat requests or appear in your active list.
                </p>
              </div>

              {blockedError && (
                <div
                  role="alert"
                  className="mx-5 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-ink"
                >
                  {blockedError}
                </div>
              )}

              {blockedUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                  <ShieldCheck className="h-6 w-6 text-emerald/80" strokeWidth={1.7} />
                  <p className="text-sm font-medium text-ink">No blocked accounts</p>
                  <p className="max-w-xs text-xs text-muted">
                    When you block someone from a conversation or profile, you can review and
                    unblock them here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-line/60">
                  {blockedUsers.map((entry) => {
                    const name =
                      entry.profile?.display_name ||
                      (entry.profile?.username ? `@${entry.profile.username}` : 'Blocked user');
                    const busy = unblockingId === entry.blocked_id;

                    return (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar src={entry.profile?.avatar_url} alt={name} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-ink">{name}</div>
                            <div className="truncate text-xs text-muted">
                              {entry.profile?.username ? `@${entry.profile.username} · ` : ''}
                              Blocked {formatConversationTime(entry.created_at)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleUnblock(entry.blocked_id)}
                          disabled={busy}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-emerald/60 hover:text-emerald disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                        >
                          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>{busy ? 'Unblocking...' : 'Unblock'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'devices' && (
            <div className="overflow-hidden rounded-2xl border border-line bg-card">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
                <div>
                  <h2 className="text-sm font-medium text-ink">Active Devices</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Browsers registered with your account and encryption fingerprint.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadDevices()}
                  disabled={devicesLoading}
                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-violet/60 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  Refresh
                </button>
              </div>

              {devicesError && (
                <div
                  role="alert"
                  className="mx-5 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-ink"
                >
                  {devicesError}
                </div>
              )}

              {devicesLoading ? (
                <div className="divide-y divide-line/60">
                  {[1, 2].map((i) => (
                    <div key={i} className="flex items-center gap-3.5 p-5">
                      <div className="h-10 w-10 shrink-0 rounded-xl bg-elevated animate-pulse" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-40 rounded bg-elevated animate-pulse" />
                        <div className="h-3 w-56 rounded bg-elevated/80 animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : devices.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                  <Laptop className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
                  <p className="text-sm font-medium text-ink">No devices registered yet</p>
                  <p className="max-w-xs text-xs text-muted">
                    Devices appear here automatically once your browser finishes initializing its
                    local encryption key.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-line/60">
                  {devices.map((device) => {
                    const isCurrent =
                      Boolean(deviceFingerprint) &&
                      device.device_fingerprint === deviceFingerprint;
                    const busy = deviceBusyId === device.id;
                    const confirming = confirmDeleteDeviceId === device.id;

                    return (
                      <li
                        key={device.id}
                        className="flex flex-wrap items-start justify-between gap-4 p-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface ${
                              device.revoked_at ? 'text-muted' : 'text-violet dark:text-electric'
                            }`}
                          >
                            <Laptop className="h-4 w-4" strokeWidth={1.8} />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-ink">
                                {device.device_name}
                              </span>
                              {isCurrent && (
                                <span className="font-mono text-[11px] font-medium text-emerald">
                                  This device
                                </span>
                              )}
                              {device.revoked_at && (
                                <span className="font-mono text-[11px] text-gold">Revoked</span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-muted tabular-nums">
                              Fingerprint: {device.device_fingerprint.slice(0, 18)}…
                            </div>
                            <div className="text-xs text-muted">
                              {device.platform ? `${device.platform} · ` : ''}
                              Last active {formatConversationTime(device.last_active_at)}
                              <span aria-hidden="true"> · </span>
                              <span className={device.is_trusted ? 'text-emerald' : 'text-gold'}>
                                {device.is_trusted ? 'Trusted' : 'Untrusted'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleDeviceTrust(device)}
                            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-violet/60 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {device.is_trusted ? 'Untrust' : 'Trust'}
                          </button>

                          {!isCurrent && !device.revoked_at && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRevokeDevice(device)}
                              className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-medium text-gold hover:bg-gold/20 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}

                          {!isCurrent &&
                            (confirming ? (
                              <div className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteDevice(device.id)}
                                  className="font-semibold text-red-500 hover:underline cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <span aria-hidden="true" className="text-muted">
                                  /
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDeviceId(null)}
                                  className="text-muted hover:text-ink cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={`Remove ${device.device_name}`}
                                onClick={() => setConfirmDeleteDeviceId(device.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:border-red-500/40 hover:text-red-500 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-5">
              {/* Export Account Data */}
              <div className="rounded-2xl border border-line bg-card p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-medium text-ink">Export My Account Data</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Download a JSON copy of your profile, settings, contacts, blocked list, active
                    devices, chat requests, conversation memberships, notifications, and public
                    encryption keys. Private keys remain strictly inside your browser and are never
                    exported.
                  </p>
                </div>

                {exportResult && (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      exportResult.type === 'ok'
                        ? 'border-emerald/40 bg-emerald/10 text-ink'
                        : 'border-red-500/40 bg-red-500/10 text-ink'
                    }`}
                  >
                    {exportResult.text}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => void handleExportData()}
                  disabled={exporting}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-violet/60 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {exporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 text-violet dark:text-electric" />
                  )}
                  <span>{exporting ? 'Preparing JSON export...' : 'Download JSON Export'}</span>
                </button>
              </div>

              {/* Delete Account */}
              <div className="rounded-2xl border border-red-500/35 bg-card p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold text-red-500">Delete Account</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Permanently deletes your PRIVATECHAT account, profile, settings, contacts,
                    devices, notifications, and clears this browser’s local encryption key. This
                    action cannot be undone.
                  </p>
                </div>

                {!deleteOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen(true);
                      setDeleteError(null);
                      setDeleteConfirmText('');
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/20 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Delete My Account</span>
                  </button>
                ) : (
                  <div className="space-y-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
                    <label
                      htmlFor="delete-account-confirm"
                      className="block text-xs font-medium text-ink"
                    >
                      Type <span className="font-mono font-semibold text-red-500">{expectedConfirm}</span>{' '}
                      to confirm permanent deletion:
                    </label>
                    <input
                      id="delete-account-confirm"
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder={expectedConfirm}
                      className="min-h-[42px] w-full max-w-xs rounded-lg border border-red-500/40 bg-surface px-3 py-2 font-mono text-sm text-ink placeholder:text-muted/60 focus:border-red-500"
                    />

                    {deleteError && (
                      <p role="alert" className="text-xs font-medium text-red-500">
                        {deleteError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={deleting || deleteConfirmText.trim() !== expectedConfirm}
                        onClick={() => void handleDeleteAccount()}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>{deleting ? 'Deleting account...' : 'Permanently Delete'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => {
                          setDeleteOpen(false);
                          setDeleteConfirmText('');
                          setDeleteError(null);
                        }}
                        className="inline-flex min-h-[40px] items-center rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-ink hover:border-violet/60 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
