import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  Bell,
  Inbox,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  UserCircle2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  fetchBlockedUsers,
  fetchChatRequests,
  fetchContacts,
  fetchConversations,
  formatConversationTime,
} from '../lib/chatService';
import {
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  playNotificationSound,
  showBrowserNotification,
} from '../lib/notifications';
import { DEFAULT_USER_SETTINGS, fetchUserSettings, saveUserSettings } from '../lib/settings';
import type {
  AppSectionId,
  BlockedUserRecord,
  ChatRequestRecord,
  ContactRecord,
  ConversationSummary,
  NotificationRecord,
  UserSettings,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { MOTION_EASE } from '../styles/theme';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { ProfileView } from '../components/ProfileView';
import { UserAvatar } from '../components/UserAvatar';
import { DiscoverPanel } from '../components/chat/DiscoverPanel';
import { RequestsPanel } from '../components/chat/RequestsPanel';
import { ContactsPanel } from '../components/chat/ContactsPanel';
import { ConversationPanel } from '../components/chat/ConversationPanel';
import { NotificationsPanel } from '../components/chat/NotificationsPanel';
import { SettingsDashboard } from '../components/settings/SettingsDashboard';

interface AppShellPageProps {
  initialSection?: AppSectionId;
}

const SIDEBAR_ITEMS: {
  id: AppSectionId;
  label: string;
  icon: typeof MessageSquare;
}[] = [
  { id: 'profile', label: 'My Profile', icon: UserCircle2 },
  { id: 'chats', label: 'All Chats', icon: MessageSquare },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'discover', label: 'Find People', icon: UserPlus },
  { id: 'requests', label: 'Chat Requests', icon: Inbox },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'archived', label: 'Archived Chats', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShellPage({ initialSection = 'chats' }: AppShellPageProps) {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const currentUserId = user?.id ?? '';

  const [activeSection, setActiveSection] = useState<AppSectionId>(initialSection);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ChatRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<ChatRequestRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!currentUserId || !supabase) {
      setLoadingData(false);
      return;
    }

    const [convsRes, reqsRes, blockedRes] = await Promise.all([
      fetchConversations(currentUserId),
      fetchChatRequests(currentUserId),
      fetchBlockedUsers(currentUserId),
    ]);

    const firstError = convsRes.error || reqsRes.error || blockedRes.error;
    setDataError(firstError ?? null);

    setConversations(convsRes.conversations);
    setIncomingRequests(reqsRes.incoming);
    setOutgoingRequests(reqsRes.outgoing);
    setBlockedUsers(blockedRes.blocked);

    const contactsRes = await fetchContacts(currentUserId, convsRes.conversations);
    if (!contactsRes.error) {
      setContacts(contactsRes.contacts);
    }

    const notifRes = await fetchNotifications(currentUserId);
    setNotificationsLoading(false);
    if (notifRes.error) {
      setNotificationsError(notifRes.error);
    } else {
      setNotificationsError(null);
      setNotifications(notifRes.notifications);
    }

    setLoadingData(false);
  }, [currentUserId]);

  const userSettingsRef = useRef<UserSettings>(DEFAULT_USER_SETTINGS);

  useEffect(() => {
    userSettingsRef.current = userSettings;
  }, [userSettings]);

  // Initial load + Realtime table subscriptions + Presence channel + Notifications listener
  useEffect(() => {
    if (!currentUserId || !supabase) return;

    void refreshAll();
    void fetchUserSettings(currentUserId).then((res) => {
      setUserSettings(res.settings);
      userSettingsRef.current = res.settings;
      if (res.error) setSettingsError(res.error);
    });

    const dbChannel = supabase
      .channel(`dashboard-sync-${currentUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_requests' }, () => {
        void refreshAll();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => {
        void refreshAll();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversation_members' },
        () => {
          void refreshAll();
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts' }, () => {
        void refreshAll();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_users' }, () => {
        void refreshAll();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        void refreshAll();
      })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${currentUserId}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationRecord;
          setNotifications((prev) =>
            prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev],
          );

          const prefs = userSettingsRef.current;
          if (!prefs.dnd_enabled) {
            if (prefs.notification_sound) {
              playNotificationSound();
            }
            if (prefs.browser_notifications && document.hidden) {
              showBrowserNotification(incoming.title, incoming.body);
            }
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${currentUserId}`,
        },
        (payload) => {
          const updated = payload.new as NotificationRecord;
          setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'user_notifications',
          filter: `user_id=eq.${currentUserId}`,
        },
        (payload) => {
          const removedId = (payload.old as { id?: string }).id;
          if (!removedId) return;
          setNotifications((prev) => prev.filter((n) => n.id !== removedId));
        },
      )
      .subscribe();

    const presenceChannel = supabase.channel('privatechat-presence', {
      config: { presence: { key: currentUserId } },
    });

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        setOnlineUserIds(new Set(Object.keys(state)));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            user_id: currentUserId,
            username: profile?.username ?? null,
          });
        }
      });

    return () => {
      void supabase?.removeChannel(dbChannel);
      void supabase?.removeChannel(presenceChannel);
    };
  }, [currentUserId, profile?.username, refreshAll]);

  const blockedIds = useMemo(
    () => new Set(blockedUsers.map((b) => b.blocked_id)),
    [blockedUsers],
  );

  const visibleConversations = useMemo(() => {
    const showArchived = activeSection === 'archived';
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return conversations.filter((conv) => {
      if (conv.is_archived !== showArchived) return false;
      if (conv.peer && blockedIds.has(conv.peer.id)) return false;
      if (!normalizedQuery) return true;

      const name = (conv.title || conv.peer?.display_name || '').toLowerCase();
      const username = (conv.peer?.username || '').toLowerCase();
      const preview = (conv.last_message_preview || '').toLowerCase();
      return (
        name.includes(normalizedQuery) ||
        username.includes(normalizedQuery) ||
        preview.includes(normalizedQuery)
      );
    });
  }, [conversations, activeSection, searchQuery, blockedIds]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  );

  const isSplitView =
    activeSection === 'chats' ||
    activeSection === 'contacts' ||
    activeSection === 'discover' ||
    activeSection === 'requests' ||
    activeSection === 'archived';

  const handleOpenConversation = (conversationId: string) => {
    setSelectedConversationId(conversationId);
    const target = conversations.find((c) => c.id === conversationId);
    if (target?.is_archived) {
      setActiveSection('archived');
    } else if (activeSection !== 'chats' && activeSection !== 'archived') {
      setActiveSection('chats');
    }
    setDrawerOpen(false);
  };

  const handleSelectSection = (id: AppSectionId) => {
    setActiveSection(id);
    setDrawerOpen(false);
    if (id === 'profile' || id === 'settings' || id === 'notifications') {
      setSelectedConversationId(null);
    }
  };

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications],
  );

  const handleMarkNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    const res = await markNotificationRead(id);
    if (res.error) setNotificationsError(res.error);
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!currentUserId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    const res = await markAllNotificationsRead(currentUserId);
    if (res.error) setNotificationsError(res.error);
  };

  const handleDeleteNotification = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    const res = await deleteNotification(id);
    if (res.error) setNotificationsError(res.error);
  };

  const handleOpenNotification = (notification: NotificationRecord) => {
    if (!notification.is_read) {
      void handleMarkNotificationRead(notification.id);
    }
    if (notification.type === 'chat_request') {
      setActiveSection('requests');
      return;
    }
    if (
      (notification.type === 'message' || notification.type === 'reaction') &&
      notification.related_id
    ) {
      handleOpenConversation(notification.related_id);
    }
  };

  const handleUpdateUserSettings = async (next: UserSettings) => {
    if (!currentUserId) return;
    const prev = userSettings;
    setUserSettings(next);
    userSettingsRef.current = next;
    setSettingsSaving(true);
    setSettingsError(null);
    const res = await saveUserSettings(currentUserId, next);
    setSettingsSaving(false);
    if (res.error) {
      setUserSettings(prev);
      userSettingsRef.current = prev;
      setSettingsError(res.error);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    navigate('/login', { replace: true });
  };

  const handleAccountDeleted = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const userHandle = profile?.username ? `@${profile.username}` : null;
  const userLabel = profile?.display_name || userHandle || 'Account';

  const renderSidebarNav = () => (
    <nav aria-label="Dashboard navigation" className="space-y-1 p-3">
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeSection === item.id;
        const showRequestCount = item.id === 'requests' && incomingRequests.length > 0;
        const unreadChatsCount =
          item.id === 'chats'
            ? conversations
                .filter((c) => !c.is_archived && (!c.peer || !blockedIds.has(c.peer.id)))
                .reduce((acc, c) => acc + c.unread_count, 0)
            : 0;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSelectSection(item.id)}
            className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
              isActive
                ? 'border border-line bg-card text-ink'
                : 'border border-transparent text-muted hover:bg-card/50 hover:text-ink'
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-violet dark:text-electric' : 'text-muted'
                }`}
                strokeWidth={1.8}
              />
              <span className="truncate">{item.label}</span>
            </span>

            {showRequestCount && (
              <span className="font-mono text-xs font-medium text-emerald tabular-nums">
                {incomingRequests.length}
              </span>
            )}
            {item.id === 'notifications' && unreadNotificationsCount > 0 && (
              <span className="font-mono text-xs font-medium text-gold tabular-nums">
                {unreadNotificationsCount}
              </span>
            )}
            {unreadChatsCount > 0 && (
              <span className="font-mono text-xs font-medium text-electric tabular-nums">
                {unreadChatsCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  const renderMiddleSection = () => {
    if (activeSection === 'discover') {
      return (
        <DiscoverPanel
          currentUserId={currentUserId}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          contacts={contacts}
          blockedUsers={blockedUsers}
          onlineUserIds={onlineUserIds}
          onRefreshAll={refreshAll}
          onOpenConversation={handleOpenConversation}
        />
      );
    }

    if (activeSection === 'requests') {
      return (
        <RequestsPanel
          currentUserId={currentUserId}
          incoming={incomingRequests}
          outgoing={outgoingRequests}
          onRefreshAll={refreshAll}
          onOpenConversation={handleOpenConversation}
        />
      );
    }

    if (activeSection === 'contacts') {
      return (
        <ContactsPanel
          currentUserId={currentUserId}
          contacts={contacts}
          blockedUsers={blockedUsers}
          onlineUserIds={onlineUserIds}
          onOpenConversation={handleOpenConversation}
          onRefreshAll={refreshAll}
        />
      );
    }

    const isArchivedView = activeSection === 'archived';

    return (
      <div className="flex h-full flex-col">
        <div className="space-y-3 border-b border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-ink">
              {isArchivedView ? 'Archived Chats' : 'All Chats'}
            </h2>
            {!isArchivedView && (
              <button
                type="button"
                onClick={() => handleSelectSection('discover')}
                aria-label="Find people"
                title="Find people"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-ink hover:border-violet/60 transition-colors cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              aria-label="Search conversations"
              className="w-full min-h-[40px] rounded-lg border border-line bg-card py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {dataError && (
            <div className="m-3 rounded-lg border border-gold/40 bg-gold/10 p-3 text-xs text-ink">
              {dataError}. Ensure <code className="font-mono">supabase/schema.sql</code> has been
              run in Supabase.
            </div>
          )}

          {loadingData ? (
            <div className="space-y-2 p-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl p-2.5">
                  <div className="h-11 w-11 shrink-0 rounded-full bg-elevated animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-28 rounded bg-elevated animate-pulse" />
                    <div className="h-3 w-44 rounded bg-elevated/80 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-16 text-center">
              {isArchivedView ? (
                <Archive className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
              ) : (
                <MessageSquare className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
              )}
              <p className="text-sm font-medium text-ink">
                {searchQuery.trim()
                  ? 'No matching conversations'
                  : isArchivedView
                    ? 'No archived conversations'
                    : 'No conversations yet'}
              </p>
              <p className="max-w-xs text-xs leading-relaxed text-muted">
                {isArchivedView
                  ? 'Conversations you archive will stay tucked away here.'
                  : 'Find people by @username or UUID and send a chat request to start talking.'}
              </p>
              {!isArchivedView && !searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => handleSelectSection('discover')}
                  className="mt-2 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-violet px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet/90 transition-colors cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Find People</span>
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line/60">
              {visibleConversations.map((conv) => {
                const isSelected = conv.id === selectedConversationId;
                const peer = conv.peer;
                const name =
                  conv.title ||
                  peer?.display_name ||
                  (peer?.username ? `@${peer.username}` : 'Direct chat');
                const isOnline = peer ? onlineUserIds.has(peer.id) : false;

                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedConversationId(conv.id)}
                      className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-card' : 'hover:bg-card/55'
                      }`}
                    >
                      <UserAvatar
                        src={conv.avatar_url ?? peer?.avatar_url}
                        alt={name}
                        size="md"
                        isOnline={isOnline}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-display text-sm font-semibold text-ink">
                            {name}
                          </span>
                          <span className="shrink-0 text-[11px] text-muted tabular-nums">
                            {formatConversationTime(conv.last_message_at)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate text-xs text-muted">
                            {conv.last_message_preview
                              ? conv.last_message_sender_id === currentUserId
                                ? `You: ${conv.last_message_preview}`
                                : conv.last_message_preview
                              : peer?.username
                                ? `@${peer.username}`
                                : 'No messages yet'}
                          </span>
                          {conv.unread_count > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md bg-violet px-1.5 font-mono text-[11px] font-medium text-white tabular-nums">
                              {conv.unread_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas text-ink lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-60 xl:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-line bg-surface">
        <div className="flex flex-col">
          <div className="flex h-16 items-center border-b border-line px-5">
            <Link to="/" className="inline-flex items-center" aria-label="PRIVATECHAT home">
              <Logo />
            </Link>
          </div>
          {renderSidebarNav()}
        </div>

        <div className="space-y-3 border-t border-line p-4">
          <button
            type="button"
            onClick={() => handleSelectSection('profile')}
            className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-card/60 transition-colors cursor-pointer"
          >
            <UserAvatar src={profile?.avatar_url} alt={userLabel} size="sm" isOnline />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-sm font-semibold text-ink">
                {userLabel}
              </div>
              {userHandle && <div className="truncate text-xs text-muted">{userHandle}</div>}
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-xs font-medium text-ink hover:border-violet/60 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {signingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />
            ) : (
              <LogOut className="h-3.5 w-3.5 text-muted" strokeWidth={1.8} />
            )}
            <span>{signingOut ? 'Logging out...' : 'Logout'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar (hidden when an active chat is full-screen on mobile) */}
      <header
        className={`flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:hidden ${
          isSplitView && selectedConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-card text-ink cursor-pointer"
          >
            {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Logo />
        </div>
        <ThemeToggle />
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="fixed inset-x-0 top-16 z-50 max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-line bg-surface pb-4 shadow-xl lg:hidden"
          >
            {renderSidebarNav()}
            <div className="mx-4 mt-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 py-2 text-sm font-medium text-ink cursor-pointer"
              >
                <LogOut className="h-4 w-4 text-muted" />
                <span>{signingOut ? 'Logging out...' : 'Logout'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      {isSplitView ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Middle Section: List / Discovery / Requests / Contacts */}
          <section
            aria-label="Conversation and discovery panel"
            className={`min-h-0 w-full flex-col border-r border-line bg-surface/60 md:flex md:w-[320px] md:shrink-0 xl:w-[360px] ${
              selectedConversationId ? 'hidden md:flex' : 'flex'
            }`}
          >
            {renderMiddleSection()}
          </section>

          {/* Right Section: Active Conversation */}
          <section
            aria-label="Active conversation"
            className={`min-h-0 min-w-0 flex-1 flex-col ${
              selectedConversationId ? 'flex' : 'hidden md:flex'
            }`}
          >
            <ConversationPanel
              conversation={selectedConversation}
              currentUserId={currentUserId}
              isPeerOnline={
                selectedConversation?.peer
                  ? onlineUserIds.has(selectedConversation.peer.id)
                  : false
              }
              showReadReceipts={userSettings.show_read_receipts}
              showTypingIndicators={userSettings.show_typing_indicators}
              onBack={() => setSelectedConversationId(null)}
              onRefreshAll={refreshAll}
              onArchivedChange={() => {
                setSelectedConversationId(null);
              }}
            />
          </section>
        </div>
      ) : activeSection === 'notifications' ? (
        <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8 lg:p-10">
          <NotificationsPanel
            notifications={notifications}
            dndEnabled={userSettings.dnd_enabled}
            loading={notificationsLoading}
            error={notificationsError}
            onMarkRead={(id) => void handleMarkNotificationRead(id)}
            onMarkAllRead={() => void handleMarkAllNotificationsRead()}
            onDelete={(id) => void handleDeleteNotification(id)}
            onOpenNotification={handleOpenNotification}
            onOpenSettings={() => handleSelectSection('settings')}
          />
        </main>
      ) : activeSection === 'profile' ? (
        <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8 lg:p-10">
          <ProfileView />
        </main>
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8 lg:p-10">
          <SettingsDashboard
            settings={userSettings}
            settingsSaving={settingsSaving}
            settingsError={settingsError}
            blockedUsers={blockedUsers}
            onUpdateSettings={handleUpdateUserSettings}
            onOpenProfile={() => handleSelectSection('profile')}
            onRefreshAll={refreshAll}
            onSignOut={handleSignOut}
            onAccountDeleted={handleAccountDeleted}
            signingOut={signingOut}
          />
        </main>
      )}
    </div>
  );
}
