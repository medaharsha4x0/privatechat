import { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Lock,
  Pencil,
  Pin,
  PinOff,
  Reply,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import { formatMessageTime } from '../../lib/chatService';
import type { AttachmentRecord, ChatMessage, MessageReaction } from '../../types';
import { AttachmentPreview } from './AttachmentPreview';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'] as const;

type ReceiptStatus = 'sent' | 'delivered' | 'read';

interface MessageBubbleProps {
  message: ChatMessage;
  displayText: string;
  isDecryptionFailed?: boolean;
  isEncrypted: boolean;
  isSelf: boolean;
  isHighlighted: boolean;
  receiptStatus?: ReceiptStatus;
  repliedMessage: ChatMessage | null;
  repliedDisplayText: string;
  peerDisplayName: string;
  currentUserId: string;
  reactions: MessageReaction[];
  attachments?: AttachmentRecord[];
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
  onTogglePin: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string, existingReactionId: string | null) => void;
  onJumpToMessage: (messageId: string) => void;
}

export function MessageBubble({
  message,
  displayText,
  isDecryptionFailed = false,
  isEncrypted,
  isSelf,
  isHighlighted,
  receiptStatus,
  repliedMessage,
  repliedDisplayText,
  peerDisplayName,
  currentUserId,
  reactions,
  attachments = [],
  onReply,
  onEdit,
  onDelete,
  onTogglePin,
  onToggleReaction,
  onJumpToMessage,
}: MessageBubbleProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const groupedReactions = useMemo(() => {
    const map = new Map<string, { emoji: string; count: number; mineId: string | null }>();
    for (const r of reactions) {
      const existing = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mineId: null };
      existing.count += 1;
      if (r.user_id === currentUserId) {
        existing.mineId = r.id;
      }
      map.set(r.emoji, existing);
    }
    return Array.from(map.values());
  }, [reactions, currentUserId]);

  const handleCopy = async () => {
    if (isDecryptionFailed) return;
    try {
      await navigator.clipboard.writeText(displayText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      id={`msg-${message.id}`}
      className={`group flex flex-col transition-colors duration-300 ${
        isSelf ? 'items-end' : 'items-start'
      } ${isHighlighted ? 'rounded-2xl bg-gold/10 p-2 -mx-2' : ''}`}
    >
      {/* Action bar row above bubble on hover / open */}
      <div
        className={`mb-1 flex items-center gap-0.5 transition-opacity ${
          pickerOpen || confirmDelete
            ? 'opacity-100'
            : 'opacity-0 focus-within:opacity-100 group-hover:opacity-100'
        } ${isSelf ? 'flex-row-reverse' : 'flex-row'}`}
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => setPickerOpen((prev) => !prev)}
            aria-label="Add reaction"
            title="React"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-card text-muted hover:text-ink transition-colors cursor-pointer"
          >
            <SmilePlus className="h-3.5 w-3.5" />
          </button>

          {pickerOpen && (
            <div
              role="menu"
              aria-label="Quick emoji reactions"
              className={`absolute bottom-8 z-20 flex items-center gap-1 rounded-xl border border-line bg-card p-1.5 shadow-lg ${
                isSelf ? 'right-0' : 'left-0'
              }`}
            >
              {QUICK_EMOJIS.map((emoji) => {
                const mine = reactions.find((r) => r.emoji === emoji && r.user_id === currentUserId);
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onToggleReaction(message.id, emoji, mine?.id ?? null);
                      setPickerOpen(false);
                    }}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm hover:bg-elevated transition-colors cursor-pointer ${
                      mine ? 'bg-violet/15' : ''
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onReply(message)}
          aria-label="Reply to message"
          title="Reply"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-card text-muted hover:text-ink transition-colors cursor-pointer"
        >
          <Reply className="h-3.5 w-3.5" />
        </button>

        {!isDecryptionFailed && (
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy message text"
            title={copied ? 'Copied' : 'Copy'}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-card text-muted hover:text-ink transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => onTogglePin(message)}
          aria-label={message.is_pinned ? 'Unpin message' : 'Pin message'}
          title={message.is_pinned ? 'Unpin' : 'Pin'}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-card text-muted hover:text-gold transition-colors cursor-pointer"
        >
          {message.is_pinned ? (
            <PinOff className="h-3.5 w-3.5 text-gold" />
          ) : (
            <Pin className="h-3.5 w-3.5" />
          )}
        </button>

        {isSelf && (
          <>
            {!isDecryptionFailed && (
              <button
                type="button"
                onClick={() => onEdit(message)}
                aria-label="Edit message"
                title="Edit"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-card text-muted hover:text-ink transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}

            {confirmDelete ? (
              <div className="flex items-center gap-1 rounded-md border border-red-500/40 bg-card px-1.5 py-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(message);
                    setConfirmDelete(false);
                  }}
                  className="font-medium text-red-500 hover:underline cursor-pointer"
                >
                  Delete
                </button>
                <span aria-hidden="true" className="text-muted">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-muted hover:text-ink cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete message"
                title="Delete"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-card text-muted hover:text-red-500 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Bubble */}
      <div
        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
          isSelf
            ? 'rounded-br-sm bg-violet text-white'
            : 'rounded-bl-sm border border-line bg-card text-ink'
        }`}
      >
        {message.reply_to_id && (
          <button
            type="button"
            onClick={() => {
              if (repliedMessage) onJumpToMessage(repliedMessage.id);
            }}
            className={`mb-2 block w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
              isSelf
                ? 'bg-white/15 text-white/90 hover:bg-white/20'
                : 'bg-surface text-muted hover:bg-elevated'
            }`}
          >
            <div className="font-medium">
              {repliedMessage
                ? repliedMessage.sender_id === currentUserId
                  ? 'You'
                  : peerDisplayName
                : 'Original message'}
            </div>
            <div className="truncate opacity-85">
              {repliedMessage ? repliedDisplayText : 'Unavailable or deleted'}
            </div>
          </button>
        )}

        {attachments.length > 0 && (
          <div className="mb-2 space-y-2">
            {attachments.map((att) => (
              <AttachmentPreview key={att.id} attachment={att} isSelf={isSelf} />
            ))}
          </div>
        )}

        {displayText && (attachments.length === 0 || !attachments.some((a) => displayText === a.file_name)) && (
          <p
            className={`whitespace-pre-wrap break-words ${
              isDecryptionFailed ? 'italic opacity-80' : ''
            }`}
          >
            {displayText}
          </p>
        )}
      </div>

      {/* Grouped Reactions */}
      {groupedReactions.length > 0 && (
        <div className={`mt-1 flex flex-wrap gap-1 ${isSelf ? 'justify-end' : 'justify-start'}`}>
          {groupedReactions.map((entry) => (
            <button
              key={entry.emoji}
              type="button"
              onClick={() => onToggleReaction(message.id, entry.emoji, entry.mineId)}
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs transition-colors cursor-pointer ${
                entry.mineId
                  ? 'border-violet/60 bg-violet/15 text-ink dark:border-electric/60'
                  : 'border-line bg-card text-muted hover:text-ink'
              }`}
            >
              <span>{entry.emoji}</span>
              <span className="font-mono text-[11px] tabular-nums">{entry.count}</span>
            </button>
          ))}
        </div>
      )}

      {/* Quiet metadata line */}
      <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-muted tabular-nums">
        {isEncrypted && (
          <Lock
            className="h-2.5 w-2.5 text-emerald"
            strokeWidth={2}
            aria-label="End-to-end encrypted"
          />
        )}
        {message.is_pinned && <Pin className="h-3 w-3 text-gold" strokeWidth={1.9} />}
        <span>{formatMessageTime(message.created_at)}</span>
        {message.edited_at && (
          <>
            <span aria-hidden="true">·</span>
            <span>Edited</span>
          </>
        )}
        {isSelf && receiptStatus && (
          <>
            <span aria-hidden="true">·</span>
            {receiptStatus === 'read' ? (
              <span className="inline-flex items-center gap-0.5 text-emerald" title="Read">
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.9} />
                <span>Read</span>
              </span>
            ) : receiptStatus === 'delivered' ? (
              <span className="inline-flex items-center gap-0.5 text-muted" title="Delivered">
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>Delivered</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 text-muted" title="Sent">
                <Check className="h-3.5 w-3.5" strokeWidth={1.8} />
                <span>Sent</span>
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
