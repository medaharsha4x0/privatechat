import { useState } from 'react';
import { Ban, Check, Inbox, Loader2, X } from 'lucide-react';
import {
  acceptChatRequest,
  blockUser,
  formatConversationTime,
  updateChatRequestStatus,
} from '../../lib/chatService';
import type { ChatRequestRecord } from '../../types';
import { UserAvatar } from '../UserAvatar';

interface RequestsPanelProps {
  currentUserId: string;
  incoming: ChatRequestRecord[];
  outgoing: ChatRequestRecord[];
  onRefreshAll: () => Promise<void>;
  onOpenConversation: (conversationId: string) => void;
}

export function RequestsPanel({
  currentUserId,
  incoming,
  outgoing,
  onRefreshAll,
  onOpenConversation,
}: RequestsPanelProps) {
  const [tab, setTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAccept = async (req: ChatRequestRecord) => {
    setError(null);
    setBusyId(req.id);
    const res = await acceptChatRequest(req.id);
    setBusyId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
    if (res.conversationId) {
      onOpenConversation(res.conversationId);
    }
  };

  const handleReject = async (req: ChatRequestRecord) => {
    setError(null);
    setBusyId(req.id);
    const res = await updateChatRequestStatus(req.id, 'declined');
    setBusyId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
  };

  const handleCancel = async (req: ChatRequestRecord) => {
    setError(null);
    setBusyId(req.id);
    const res = await updateChatRequestStatus(req.id, 'cancelled');
    setBusyId(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    await onRefreshAll();
  };

  const handleBlock = async (req: ChatRequestRecord) => {
    setError(null);
    setBusyId(req.id);
    await blockUser(currentUserId, req.sender_id);
    await updateChatRequestStatus(req.id, 'declined');
    setBusyId(null);
    await onRefreshAll();
  };

  const list = tab === 'incoming' ? incoming : outgoing;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-4 space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Chat Requests</h2>
          <p className="text-xs text-muted">Accepting adds both users to contacts and opens a chat.</p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-elevated/70 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'incoming'}
            onClick={() => setTab('incoming')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'incoming' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            Incoming ({incoming.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'outgoing'}
            onClick={() => setTab('outgoing')}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'outgoing' ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            Sent ({outgoing.length})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {list.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
            <Inbox className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
            <p className="text-sm font-medium text-ink">
              No {tab === 'incoming' ? 'incoming' : 'sent'} requests
            </p>
            <p className="text-xs text-muted">
              {tab === 'incoming'
                ? 'New requests from other users appear here in real time.'
                : 'Requests you send from Find People appear here until answered.'}
            </p>
          </div>
        ) : (
          list.map((req) => {
            const peer = tab === 'incoming' ? req.sender : req.recipient;
            const label = peer?.display_name || (peer?.username ? `@${peer.username}` : 'Member');
            const isBusy = busyId === req.id;

            return (
              <div
                key={req.id}
                className="space-y-3 rounded-xl border border-line bg-card p-3.5"
              >
                <div className="flex items-start gap-3">
                  <UserAvatar src={peer?.avatar_url} alt={label} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-display text-sm font-semibold text-ink">
                        {label}
                      </p>
                      <span className="text-[11px] text-muted tabular-nums shrink-0">
                        {formatConversationTime(req.updated_at)}
                      </span>
                    </div>
                    {peer?.username && (
                      <p className="truncate text-xs text-muted">@{peer.username}</p>
                    )}
                    {req.intro_message && (
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {req.intro_message}
                      </p>
                    )}
                  </div>
                </div>

                {tab === 'incoming' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAccept(req)}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet px-3 py-1.5 text-xs font-medium text-white hover:bg-violet/90 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleReject(req)}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-violet/50 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5 text-muted" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleBlock(req)}
                      title="Block user"
                      aria-label={`Block ${label}`}
                      className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:text-red-500 hover:border-red-500/40 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCancel(req)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-ink disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      <span>Cancel Request</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
