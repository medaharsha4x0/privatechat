import { useEffect, useState } from 'react';
import { Ban, Check, Loader2, Search, Send, UserPlus, X } from 'lucide-react';
import {
  acceptChatRequest,
  blockUser,
  searchPublicProfiles,
  sendChatRequest,
  updateChatRequestStatus,
} from '../../lib/chatService';
import type {
  BlockedUserRecord,
  ChatRequestRecord,
  ContactRecord,
  UserProfile,
} from '../../types';
import { UserAvatar } from '../UserAvatar';

interface DiscoverPanelProps {
  currentUserId: string;
  incomingRequests: ChatRequestRecord[];
  outgoingRequests: ChatRequestRecord[];
  contacts: ContactRecord[];
  blockedUsers: BlockedUserRecord[];
  onlineUserIds: Set<string>;
  onRefreshAll: () => Promise<void>;
  onOpenConversation: (conversationId: string) => void;
}

export function DiscoverPanel({
  currentUserId,
  incomingRequests,
  outgoingRequests,
  contacts,
  blockedUsers,
  onlineUserIds,
  onRefreshAll,
  onOpenConversation,
}: DiscoverPanelProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      const res = await searchPublicProfiles(trimmed, currentUserId);
      if (cancelled) return;
      setSearching(false);
      if (res.error) {
        setError(res.error);
        setResults([]);
      } else {
        setResults(res.profiles);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, currentUserId]);

  const incomingBySender = new Map(incomingRequests.map((r) => [r.sender_id, r]));
  const outgoingByRecipient = new Map(outgoingRequests.map((r) => [r.recipient_id, r]));
  const contactById = new Map(contacts.map((c) => [c.contact_id, c]));
  const blockedIds = new Set(blockedUsers.map((b) => b.blocked_id));

  const handleSendRequest = async (peer: UserProfile) => {
    setError(null);
    setNotice(null);
    setBusyUserId(peer.id);
    const res = await sendChatRequest(currentUserId, peer.id);
    setBusyUserId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(`Chat request sent to @${peer.username}.`);
    await onRefreshAll();
  };

  const handleAccept = async (req: ChatRequestRecord) => {
    setError(null);
    setNotice(null);
    setBusyUserId(req.sender_id);
    const res = await acceptChatRequest(req.id);
    setBusyUserId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
    if (res.conversationId) {
      onOpenConversation(res.conversationId);
    }
  };

  const handleCancel = async (req: ChatRequestRecord) => {
    setError(null);
    setBusyUserId(req.recipient_id);
    const res = await updateChatRequestStatus(req.id, 'cancelled');
    setBusyUserId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
  };

  const handleBlock = async (peer: UserProfile) => {
    setError(null);
    setNotice(null);
    setBusyUserId(peer.id);
    const res = await blockUser(currentUserId, peer.id);
    setBusyUserId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(`Blocked @${peer.username}.`);
    await onRefreshAll();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4 space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Find People</h2>
          <p className="text-xs text-muted">
            Search public profiles by @username or user UUID.
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="@username or exact UUID"
            aria-label="Search profiles by username or UUID"
            className="w-full min-h-[42px] rounded-lg border border-line bg-card py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric transition-colors"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg border border-emerald/35 bg-emerald/10 p-3 text-xs text-emerald">
            {notice}
          </p>
        )}

        {searching ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Searching profiles...</span>
          </div>
        ) : !query.trim() ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
            <UserPlus className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
            <p className="text-sm font-medium text-ink">Discover private accounts</p>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              Type at least two characters of a @username or paste a user UUID. Email addresses are
              never exposed.
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted">
            No public profile matched "{query.trim()}".
          </div>
        ) : (
          results.map((peer) => {
            const incoming = incomingBySender.get(peer.id);
            const outgoing = outgoingByRecipient.get(peer.id);
            const contact = contactById.get(peer.id);
            const isBlocked = blockedIds.has(peer.id);
            const isBusy = busyUserId === peer.id;

            return (
              <div
                key={peer.id}
                className="flex flex-col gap-3 rounded-xl border border-line bg-card p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    src={peer.avatar_url}
                    alt={peer.display_name || `@${peer.username}`}
                    size="md"
                    isOnline={onlineUserIds.has(peer.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-semibold text-ink">
                      {peer.display_name || `@${peer.username}`}
                    </p>
                    <p className="truncate text-xs text-muted">@{peer.username}</p>
                    {peer.about && (
                      <p className="mt-0.5 truncate text-xs text-muted/90">{peer.about}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {isBlocked ? (
                    <span className="text-xs font-medium text-muted">Blocked</span>
                  ) : contact?.conversation_id ? (
                    <button
                      type="button"
                      onClick={() => onOpenConversation(contact.conversation_id!)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-violet px-3 py-1.5 text-xs font-medium text-white hover:bg-violet/90 transition-colors cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Open Chat</span>
                    </button>
                  ) : incoming ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAccept(incoming)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald/90 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Accept Request</span>
                    </button>
                  ) : outgoing ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCancel(outgoing)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-ink disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Cancel Request</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSendRequest(peer)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-violet px-3 py-1.5 text-xs font-medium text-white hover:bg-violet/90 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>Send Request</span>
                    </button>
                  )}

                  {!isBlocked && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleBlock(peer)}
                      title={`Block @${peer.username}`}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-muted hover:text-red-500 hover:border-red-500/40 disabled:opacity-60 transition-colors cursor-pointer ml-auto"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>Block</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
