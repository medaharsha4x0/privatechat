import {
  Bell,
  BellOff,
  CheckCheck,
  MessageSquare,
  ShieldCheck,
  SmilePlus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { formatConversationTime } from '../../lib/chatService';
import type { NotificationRecord } from '../../types';

interface NotificationsPanelProps {
  notifications: NotificationRecord[];
  dndEnabled: boolean;
  loading: boolean;
  error: string | null;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
  onOpenNotification: (notification: NotificationRecord) => void;
  onOpenSettings: () => void;
}

function getNotificationIcon(type: NotificationRecord['type']) {
  switch (type) {
    case 'message':
      return { Icon: MessageSquare, accent: 'text-violet dark:text-electric bg-violet/10' };
    case 'chat_request':
      return { Icon: UserPlus, accent: 'text-emerald bg-emerald/10' };
    case 'reaction':
      return { Icon: SmilePlus, accent: 'text-gold bg-gold/10' };
    case 'security':
    case 'device':
      return { Icon: ShieldCheck, accent: 'text-emerald bg-emerald/10' };
    default:
      return { Icon: Bell, accent: 'text-muted bg-elevated' };
  }
}

export function NotificationsPanel({
  notifications,
  dndEnabled,
  loading,
  error,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onOpenNotification,
  onOpenSettings,
}: NotificationsPanelProps) {
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Notifications
          </h1>
          <p className="text-sm text-muted">
            Real-time alerts for incoming messages, chat requests, and reactions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-card px-3.5 py-1.5 text-xs font-medium text-ink hover:border-violet/60 transition-colors cursor-pointer"
          >
            <span>Alert Settings</span>
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-violet px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet/90 transition-colors cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </div>

      {dndEnabled && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-xs text-ink">
          <div className="flex items-center gap-2.5">
            <BellOff className="h-4 w-4 shrink-0 text-gold" />
            <span>
              Do Not Disturb is enabled. Browser alerts and sound chimes are muted while new items
              still appear below.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 font-medium text-gold underline underline-offset-2 cursor-pointer"
          >
            Change
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-ink"
        >
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        {loading ? (
          <div className="divide-y divide-line/60">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3.5 p-4">
                <div className="h-10 w-10 shrink-0 rounded-xl bg-elevated animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-36 rounded bg-elevated animate-pulse" />
                  <div className="h-3 w-64 max-w-full rounded bg-elevated/80 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-16 text-center">
            <Bell className="h-6 w-6 text-muted/70" strokeWidth={1.6} />
            <p className="text-sm font-medium text-ink">All caught up</p>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              New messages, chat requests, and emoji reactions will appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line/60">
            {notifications.map((item) => {
              const { Icon, accent } = getNotificationIcon(item.type);
              return (
                <li
                  key={item.id}
                  className={`flex items-start gap-3.5 p-4 transition-colors ${
                    item.is_read ? 'bg-card' : 'bg-violet/5 dark:bg-violet/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenNotification(item)}
                    className="flex min-w-0 flex-1 items-start gap-3.5 text-left cursor-pointer"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accent}`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-display text-sm font-semibold text-ink">
                          {item.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted tabular-nums">
                          {formatConversationTime(item.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.body}</p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald hover:bg-emerald/10 transition-colors cursor-pointer"
                      >
                        <CheckCheck className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      title="Delete notification"
                      aria-label="Delete notification"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-red-500/10 hover:text-red-500 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
