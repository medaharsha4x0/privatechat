import { useState } from 'react';
import { Ban, MessageSquare, ShieldOff, Users } from 'lucide-react';
import { blockUser, unblockUser } from '../../lib/chatService';
import type { BlockedUserRecord, ContactRecord } from '../../types';
import { UserAvatar } from '../UserAvatar';

interface ContactsPanelProps {
  currentUserId: string;
  contacts: ContactRecord[];
  blockedUsers: BlockedUserRecord[];
  onlineUserIds: Set<string>;
  onOpenConversation: (conversationId: string) => void;
  onRefreshAll: () => Promise<void>;
}

export function ContactsPanel({
  currentUserId,
  contacts,
  blockedUsers,
  onlineUserIds,
  onOpenConversation,
  onRefreshAll,
}: ContactsPanelProps) {
  const [tab, setTab] = useState<'contacts' | 'blocked'>('contacts');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleBlock = async (contactId: string) => {
    setError(null);
    setBusyId(contactId);
    const res = await blockUser(currentUserId, contactId);
    setBusyId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
  };

  const handleUnblock = async (blockedId: string) => {
    setError(null);
    setBusyId(blockedId);
    const res = await unblockUser(currentUserId, blockedId);
    setBusyId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
  };

  const blockedIds = new Set(blockedUsers.map((b) => b.blocked_id));
  const visibleContacts = contacts.filter((c) => !blockedIds.has(c.contact_id));

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4 space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Contacts</h2>
          <p className="text-xs text-muted">Connections formed from accepted chat requests.</p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-elevated/70 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'contacts'}
            onClick={() => setTab('contacts')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'contacts' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            Contacts ({visibleContacts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'blocked'}
            onClick={() => setTab('blocked')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'blocked' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            Blocked ({blockedUsers.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {tab === 'contacts' ? (
          visibleContacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
              <Users className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
              <p className="text-sm font-medium text-ink">No contacts yet</p>
              <p className="text-xs text-muted">
                Use Find People to send a chat request by @username or UUID.
              </p>
            </div>
          ) : (
            visibleContacts.map((contact) => {
              const peer = contact.profile;
              const name =
                contact.nickname ||
                peer?.display_name ||
                (peer?.username ? `@${peer.username}` : 'Member');

              return (
                <div
                  key={contact.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      src={peer?.avatar_url}
                      alt={name}
                      size="md"
                      isOnline={onlineUserIds.has(contact.contact_id)}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-ink">
                        {name}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {peer?.username ? `@${peer.username}` : 'Member'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {contact.conversation_id && (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(contact.conversation_id!)}
                        aria-label={`Message ${name}`}
                        title="Open chat"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:border-violet/60 transition-colors cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === contact.contact_id}
                      onClick={() => void handleBlock(contact.contact_id)}
                      aria-label={`Block ${name}`}
                      title="Block user"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:text-red-500 hover:border-red-500/40 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )
        ) : blockedUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
            <ShieldOff className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
            <p className="text-sm font-medium text-ink">No blocked accounts</p>
            <p className="text-xs text-muted">
              Users you block cannot send you new chat requests.
            </p>
          </div>
        ) : (
          blockedUsers.map((item) => {
            const peer = item.profile;
            const name =
              peer?.display_name || (peer?.username ? `@${peer.username}` : 'Blocked user');

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar src={peer?.avatar_url} alt={name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-ink">{name}</p>
                    {peer?.username && (
                      <p className="truncate text-xs text-muted">@{peer.username}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === item.blocked_id}
                  onClick={() => void handleUnblock(item.blocked_id)}
                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-violet/60 disabled:opacity-60 transition-colors cursor-pointer shrink-0"
                >
                  Unblock
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
