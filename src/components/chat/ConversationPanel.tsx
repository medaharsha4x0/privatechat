import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Ban,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  MessageSquareLock,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  decryptMessageText,
  deriveSharedAesKey,
  encryptMessageText,
  ensureDeviceIdentityKey,
  fetchPeerPublicKey,
} from '../../services/crypto';
import {
  blockUser,
  editMessage,
  fetchMessageReactions,
  fetchMessagesPage,
  markConversationRead,
  markMessagesDelivered,
  sendMessage,
  setConversationArchived,
  softDeleteMessage,
  toggleMessageReaction,
  togglePinMessage,
} from '../../lib/chatService';
import {
  createAttachmentRecord,
  fetchConversationAttachments,
  getAttachmentAcceptAttribute,
  getMessageTypeForCategory,
  removeStorageAttachment,
  uploadAttachmentWithProgress,
  validateAttachmentFile,
} from '../../lib/attachments';
import type {
  AttachmentRecord,
  ChatMessage,
  ConversationSummary,
  MessageReaction,
} from '../../types';
import { UserAvatar } from '../UserAvatar';
import { MessageBubble } from './MessageBubble';
import { EncryptionInfoModal } from './EncryptionInfoModal';

interface DecryptedEntry {
  text: string;
  failed: boolean;
  isEncrypted: boolean;
}

interface ConversationPanelProps {
  conversation: ConversationSummary | null;
  currentUserId: string;
  isPeerOnline: boolean;
  showReadReceipts?: boolean;
  showTypingIndicators?: boolean;
  onBack: () => void;
  onRefreshAll: () => Promise<void>;
  onArchivedChange: (conversationId: string) => void;
}

export function ConversationPanel({
  conversation,
  currentUserId,
  isPeerOnline,
  showReadReceipts = true,
  showTypingIndicators = true,
  onBack,
  onRefreshAll,
  onArchivedChange,
}: ConversationPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DecryptedEntry>>({});
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);
  const [uploadState, setUploadState] = useState<{ fileName: string; progress: number } | null>(
    null,
  );
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null);

  const [sharedKey, setSharedKey] = useState<CryptoKey | null>(null);
  const [myFingerprint, setMyFingerprint] = useState<string | null>(null);
  const [peerFingerprint, setPeerFingerprint] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [e2eeModalOpen, setE2eeModalOpen] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);

  const [peerTyping, setPeerTyping] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState(0);

  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sharedKeyRef = useRef<CryptoKey | null>(null);
  const typingChannelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const remoteTypingTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);

  const conversationId = conversation?.id ?? null;
  const peerId = conversation?.peer?.id ?? null;

  useEffect(() => {
    setPeerLastReadAt(conversation?.peer_last_read_at ?? null);
  }, [conversation?.id, conversation?.peer_last_read_at]);

  useEffect(() => {
    sharedKeyRef.current = sharedKey;
  }, [sharedKey]);

  const clearTimers = useCallback(() => {
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (remoteTypingTimerRef.current !== null) {
      window.clearTimeout(remoteTypingTimerRef.current);
      remoteTypingTimerRef.current = null;
    }
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  const flashHighlight = useCallback((messageId: string) => {
    setHighlightedId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId(null);
    }, 1800);
  }, []);

  const jumpToMessage = useCallback(
    (messageId: string) => {
      const el = document.getElementById(`msg-${messageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        flashHighlight(messageId);
      }
    },
    [flashHighlight],
  );

  // Decrypt helper for one message (never crashes on missing/rotated keys)
  const decryptSingleMessage = useCallback(
    async (msg: ChatMessage, key: CryptoKey | null): Promise<DecryptedEntry> => {
      if (!msg.nonce) {
        return { text: msg.ciphertext, failed: false, isEncrypted: false };
      }
      if (!key) {
        return {
          text: 'Unable to decrypt on this device (encryption key unavailable).',
          failed: true,
          isEncrypted: true,
        };
      }
      try {
        const plain = await decryptMessageText(key, msg.ciphertext, msg.nonce);
        return { text: plain, failed: false, isEncrypted: true };
      } catch {
        return {
          text: 'Unable to decrypt on this device (key missing or rotated).',
          failed: true,
          isEncrypted: true,
        };
      }
    },
    [],
  );

  // Decrypt any messages loaded before or after the shared key finishes deriving
  useEffect(() => {
    if (messages.length === 0) {
      setDecryptedMap({});
      return;
    }

    let cancelled = false;
    (async () => {
      const next: Record<string, DecryptedEntry> = {};
      await Promise.all(
        messages.map(async (msg) => {
          next[msg.id] = await decryptSingleMessage(msg, sharedKey);
        }),
      );
      if (!cancelled) {
        setDecryptedMap(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [messages, sharedKey, decryptSingleMessage]);

  // Derive ECDH P-256 -> AES-GCM 256 shared key for this conversation
  useEffect(() => {
    setSharedKey(null);
    setPeerFingerprint(null);
    setKeyError(null);
    setE2eeModalOpen(false);

    if (!conversationId || !currentUserId || !peerId) {
      return;
    }

    let cancelled = false;

    (async () => {
      const [myRes, peerRes] = await Promise.all([
        ensureDeviceIdentityKey(currentUserId),
        fetchPeerPublicKey(peerId),
      ]);

      if (cancelled) return;

      if (myRes.identity) {
        setMyFingerprint(myRes.identity.fingerprint);
      }
      if (peerRes.fingerprint) {
        setPeerFingerprint(peerRes.fingerprint);
      }

      if (myRes.error || !myRes.identity) {
        setKeyError(myRes.error ?? 'Local device encryption key could not be initialized.');
        return;
      }

      if (peerRes.error || !peerRes.publicKey) {
        setKeyError(
          peerRes.error ??
            'Waiting for recipient to sign in on their device and publish an encryption key.',
        );
        return;
      }

      try {
        const derived = await deriveSharedAesKey(myRes.identity.privateKey, peerRes.publicKey);
        if (!cancelled) {
          setSharedKey(derived);
          setKeyError(null);
        }
      } catch {
        if (!cancelled) {
          setKeyError('Could not derive shared encryption key for this conversation.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId, currentUserId, peerId]);

  // Main load & Realtime subscriptions (postgres_changes + Broadcast typing)
  useEffect(() => {
    setConfirmBlock(false);
    setError(null);
    setDraft('');
    setReplyingTo(null);
    setEditingMessage(null);
    setPeerTyping(false);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchIndex(0);
    setPinnedIndex(0);
    isTypingRef.current = false;

    if (!conversationId) {
      setMessages([]);
      setReactions([]);
      setAttachments([]);
      setUploadState(null);
      setHasMore(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setUploadState(null);

    Promise.all([
      fetchMessagesPage(conversationId),
      fetchMessageReactions(conversationId),
      fetchConversationAttachments(conversationId),
    ]).then(([msgRes, reactRes, attRes]) => {
      if (cancelled) return;
      setLoading(false);
      if (msgRes.error) {
        setError(msgRes.error);
      } else {
        setMessages(msgRes.messages);
        setHasMore(msgRes.hasMore);
        void markMessagesDelivered(conversationId);
        if (showReadReceipts) {
          void markConversationRead(conversationId, currentUserId);
        }
        window.setTimeout(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'auto' });
        }, 20);
      }
      if (!reactRes.error) {
        setReactions(reactRes.reactions);
      }
      if (!attRes.error) {
        setAttachments(attRes.attachments);
      }
    });

    if (!supabase) return;

    const dbChannel = supabase
      .channel(`conv-db-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          if (incoming.deleted_at) return;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
          if (incoming.sender_id !== currentUserId) {
            setPeerTyping(false);
            void markMessagesDelivered(conversationId);
            if (showReadReceipts) {
              void markConversationRead(conversationId, currentUserId);
            }
          }
          window.setTimeout(() => {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 40);
          void onRefreshAll();
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessage;
          setMessages((prev) => {
            if (updated.deleted_at) {
              return prev.filter((m) => m.id !== updated.id);
            }
            const exists = prev.some((m) => m.id === updated.id);
            if (!exists) return prev;
            return prev.map((m) => (m.id === updated.id ? updated : m));
          });
          void onRefreshAll();
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'message_reactions',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as MessageReaction;
          setReactions((prev) =>
            prev.some((r) => r.id === incoming.id) ? prev : [...prev, incoming],
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'message_reactions',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const removedId = (payload.old as { id?: string }).id;
          if (!removedId) return;
          setReactions((prev) => prev.filter((r) => r.id !== removedId));
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'attachments',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as AttachmentRecord;
          setAttachments((prev) =>
            prev.some((a) => a.id === incoming.id) ? prev : [...prev, incoming],
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'conversation_members',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as { user_id?: string; last_read_at?: string | null };
          if (updated.user_id && updated.user_id !== currentUserId && updated.last_read_at) {
            setPeerLastReadAt(updated.last_read_at);
          }
        },
      )
      .subscribe();

    const typingChannel = supabase.channel(`typing-${conversationId}`, {
      config: { broadcast: { self: false } },
    });

    typingChannel
      .on('broadcast', { event: 'typing' }, (event) => {
        const data = event.payload as { userId?: string; isTyping?: boolean };
        if (!data || data.userId === currentUserId) return;

        if (remoteTypingTimerRef.current !== null) {
          window.clearTimeout(remoteTypingTimerRef.current);
          remoteTypingTimerRef.current = null;
        }

        if (data.isTyping) {
          setPeerTyping(true);
          remoteTypingTimerRef.current = window.setTimeout(() => {
            setPeerTyping(false);
          }, 3200);
        } else {
          setPeerTyping(false);
        }
      })
      .subscribe();

    typingChannelRef.current = typingChannel;

    return () => {
      cancelled = true;
      clearTimers();
      typingChannelRef.current = null;
      void supabase?.removeChannel(dbChannel);
      void supabase?.removeChannel(typingChannel);
    };
  }, [conversationId, currentUserId, onRefreshAll, clearTimers, showReadReceipts]);

  // Client-side search across locally decrypted messages (ciphertext stays private on server)
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!searchOpen || !q) return [];
    return messages.filter((msg) => {
      const entry = decryptedMap[msg.id];
      if (!entry || entry.failed) return false;
      return entry.text.toLowerCase().includes(q);
    });
  }, [searchOpen, searchQuery, messages, decryptedMap]);

  useEffect(() => {
    setSearchIndex(0);
  }, [searchQuery]);

  const messagesById = useMemo(
    () => new Map(messages.map((m) => [m.id, m])),
    [messages],
  );

  const reactionsByMessageId = useMemo(() => {
    const map = new Map<string, MessageReaction[]>();
    for (const r of reactions) {
      const arr = map.get(r.message_id) ?? [];
      arr.push(r);
      map.set(r.message_id, arr);
    }
    return map;
  }, [reactions]);

  const attachmentsByMessageId = useMemo(() => {
    const map = new Map<string, AttachmentRecord[]>();
    for (const att of attachments) {
      const arr = map.get(att.message_id) ?? [];
      arr.push(att);
      map.set(att.message_id, arr);
    }
    return map;
  }, [attachments]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.is_pinned),
    [messages],
  );

  const activePinned = pinnedMessages[pinnedIndex % Math.max(1, pinnedMessages.length)] ?? null;

  const getDisplayEntry = (msg: ChatMessage): DecryptedEntry => {
    return (
      decryptedMap[msg.id] ?? {
        text: msg.nonce ? 'Decrypting...' : msg.ciphertext,
        failed: false,
        isEncrypted: Boolean(msg.nonce),
      }
    );
  };

  const broadcastTyping = useCallback(
    (isTyping: boolean) => {
      if (!showTypingIndicators || !typingChannelRef.current || !conversationId) return;
      void typingChannelRef.current.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: currentUserId, isTyping },
      });
    },
    [conversationId, currentUserId, showTypingIndicators],
  );

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!conversationId) return;

    if (val.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        broadcastTyping(true);
      }
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      typingStopTimerRef.current = window.setTimeout(() => {
        isTypingRef.current = false;
        broadcastTyping(false);
      }, 2000);
    } else if (isTypingRef.current) {
      isTypingRef.current = false;
      broadcastTyping(false);
    }
  };

  const handleLoadOlder = async () => {
    if (!conversationId || loadingOlder || !hasMore || messages.length === 0) return;
    const container = scrollContainerRef.current;
    const prevHeight = container?.scrollHeight ?? 0;

    setLoadingOlder(true);
    const res = await fetchMessagesPage(conversationId, {
      before: messages[0].created_at,
    });
    setLoadingOlder(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setHasMore(res.hasMore);
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const olderUnique = res.messages.filter((m) => !seen.has(m.id));
      return [...olderUnique, ...prev];
    });

    window.requestAnimationFrame(() => {
      if (container) {
        container.scrollTop = container.scrollHeight - prevHeight;
      }
    });
  };

  if (!conversation) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-card text-violet dark:text-electric">
          <MessageSquareLock className="h-6 w-6" strokeWidth={1.7} />
        </div>
        <h2 className="mt-5 font-display text-xl font-semibold tracking-tight text-ink">
          Select a conversation
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
          Choose a thread from your list, accept an incoming request, or search for someone by
          @username to begin an end-to-end encrypted chat.
        </p>
      </div>
    );
  }

  const peer = conversation.peer;
  const title =
    conversation.title ||
    peer?.display_name ||
    (peer?.username ? `@${peer.username}` : 'Direct conversation');

  const getReceiptStatus = (msg: ChatMessage): 'sent' | 'delivered' | 'read' => {
    if (peerLastReadAt && new Date(peerLastReadAt).getTime() >= new Date(msg.created_at).getTime()) {
      return 'read';
    }
    if (msg.delivered_at || isPeerOnline) {
      return 'delivered';
    }
    return 'sent';
  };

  const handleSubmitComposer = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setError(null);

    if (!sharedKeyRef.current) {
      setError(
        keyError ??
          'End-to-end encryption key is not ready yet. Ask the recipient to open PRIVATECHAT once to publish their public key.',
      );
      return;
    }

    if (isTypingRef.current) {
      isTypingRef.current = false;
      broadcastTyping(false);
    }

    let encrypted;
    try {
      encrypted = await encryptMessageText(sharedKeyRef.current, text);
    } catch {
      setError('Failed to encrypt message in your browser.');
      return;
    }

    if (editingMessage) {
      setSending(true);
      const res = await editMessage(editingMessage.id, encrypted.ciphertext, encrypted.iv);
      setSending(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.message) {
        const updated = res.message;
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setDecryptedMap((prev) => ({
          ...prev,
          [updated.id]: { text, failed: false, isEncrypted: true },
        }));
      }
      setEditingMessage(null);
      setDraft('');
      return;
    }

    setSending(true);
    const replyTargetId = replyingTo?.id ?? null;
    setDraft('');
    setReplyingTo(null);

    const res = await sendMessage(
      conversation.id,
      currentUserId,
      encrypted.ciphertext,
      replyTargetId,
      encrypted.iv,
    );
    setSending(false);

    if (res.error) {
      setDraft(text);
      setError(res.error);
      return;
    }

    if (res.message) {
      const created = res.message;
      setDecryptedMap((prev) => ({
        ...prev,
        [created.id]: { text, failed: false, isEncrypted: true },
      }));
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      void markConversationRead(conversation.id, currentUserId);
      window.setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 30);
      void onRefreshAll();
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !conversationId || uploadState) return;

    setError(null);
    const check = validateAttachmentFile(file);
    if (!check.valid || !check.category || !check.ext || !check.safeName) {
      setError(check.error ?? 'Invalid file.');
      return;
    }

    if (!sharedKeyRef.current) {
      setError(
        keyError ??
          'End-to-end encryption key is not ready yet. Ask the recipient to sign in once before sending files.',
      );
      return;
    }

    const captionText = draft.trim() || check.safeName;
    const messageType = getMessageTypeForCategory(check.category);

    setUploadState({ fileName: check.safeName, progress: 0 });
    const uploadRes = await uploadAttachmentWithProgress({
      conversationId,
      file,
      ext: check.ext,
      onProgress: (percent) => {
        setUploadState({ fileName: check.safeName!, progress: percent });
      },
    });

    if (uploadRes.error || !uploadRes.storagePath) {
      setUploadState(null);
      setError(uploadRes.error ?? 'File upload failed.');
      return;
    }

    let encrypted;
    try {
      encrypted = await encryptMessageText(sharedKeyRef.current, captionText);
    } catch {
      await removeStorageAttachment(uploadRes.storagePath);
      setUploadState(null);
      setError('Failed to encrypt attachment caption.');
      return;
    }

    const replyTargetId = replyingTo?.id ?? null;
    const msgRes = await sendMessage(
      conversationId,
      currentUserId,
      encrypted.ciphertext,
      replyTargetId,
      encrypted.iv,
      messageType,
    );

    if (msgRes.error || !msgRes.message) {
      await removeStorageAttachment(uploadRes.storagePath);
      setUploadState(null);
      setError(msgRes.error ?? 'Could not send attachment message.');
      return;
    }

    const attRes = await createAttachmentRecord({
      messageId: msgRes.message.id,
      conversationId,
      uploaderId: currentUserId,
      storagePath: uploadRes.storagePath,
      mimeType: file.type,
      sizeBytes: file.size,
      fileName: check.safeName,
    });

    setUploadState(null);

    if (attRes.error || !attRes.attachment) {
      await softDeleteMessage(msgRes.message.id);
      await removeStorageAttachment(uploadRes.storagePath);
      setError(attRes.error ?? 'Could not save attachment metadata.');
      return;
    }

    const createdMsg = msgRes.message;
    const createdAtt = attRes.attachment;
    setDraft('');
    setReplyingTo(null);
    setDecryptedMap((prev) => ({
      ...prev,
      [createdMsg.id]: { text: captionText, failed: false, isEncrypted: true },
    }));
    setMessages((prev) =>
      prev.some((m) => m.id === createdMsg.id) ? prev : [...prev, createdMsg],
    );
    setAttachments((prev) =>
      prev.some((a) => a.id === createdAtt.id) ? prev : [...prev, createdAtt],
    );
    void markConversationRead(conversationId, currentUserId);
    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
    void onRefreshAll();
  };

  const handleDeleteMessage = async (msg: ChatMessage) => {
    setError(null);
    const res = await softDeleteMessage(msg.id);
    if (res.error) {
      setError(res.error);
      return;
    }
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    if (editingMessage?.id === msg.id) {
      setEditingMessage(null);
      setDraft('');
    }
    void onRefreshAll();
  };

  const handleTogglePin = async (msg: ChatMessage) => {
    setError(null);
    const res = await togglePinMessage(msg.id, !msg.is_pinned);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.message) {
      setMessages((prev) => prev.map((m) => (m.id === res.message!.id ? res.message! : m)));
    }
  };

  const handleToggleReaction = async (
    messageId: string,
    emoji: string,
    existingReactionId: string | null,
  ) => {
    if (!conversationId) return;
    setError(null);
    const res = await toggleMessageReaction(
      messageId,
      conversationId,
      currentUserId,
      emoji,
      existingReactionId,
    );
    if (res.error) {
      setError(res.error);
      return;
    }
    const fresh = await fetchMessageReactions(conversationId);
    if (!fresh.error) {
      setReactions(fresh.reactions);
    }
  };

  const handleToggleArchive = async () => {
    setError(null);
    const res = await setConversationArchived(
      conversation.id,
      currentUserId,
      !conversation.is_archived,
    );
    if (res.error) {
      setError(res.error);
      return;
    }
    onArchivedChange(conversation.id);
    await onRefreshAll();
  };

  const handleConfirmBlock = async () => {
    if (!peer) return;
    setError(null);
    const res = await blockUser(currentUserId, peer.id);
    if (res.error) {
      setError(res.error);
      return;
    }
    setConfirmBlock(false);
    await onRefreshAll();
    onBack();
  };

  const handleStepSearch = (delta: number) => {
    if (searchResults.length === 0) return;
    const nextIdx = (searchIndex + delta + searchResults.length) % searchResults.length;
    setSearchIndex(nextIdx);
    jumpToMessage(searchResults[nextIdx].id);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      {/* Header */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-ink md:hidden cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <UserAvatar
            src={conversation.avatar_url ?? peer?.avatar_url}
            alt={title}
            size="sm"
            isOnline={isPeerOnline}
          />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-display text-sm font-semibold text-ink">{title}</h2>
              <button
                type="button"
                onClick={() => setE2eeModalOpen(true)}
                title="View encryption details and limitations"
                className={`hidden sm:inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                  sharedKey
                    ? 'text-emerald hover:bg-emerald/10'
                    : 'text-gold hover:bg-gold/10'
                }`}
              >
                <Lock className="h-3 w-3" strokeWidth={2} />
                <span>{sharedKey ? 'End-to-End Encrypted' : 'Key pending'}</span>
              </button>
            </div>
            <p className="truncate text-xs">
              {peerTyping ? (
                <span className="font-medium text-emerald">Typing...</span>
              ) : (
                <span className="text-muted">
                  {peer?.username ? `@${peer.username}` : 'Conversation'}
                  <span aria-hidden="true"> · </span>
                  <span className={isPeerOnline ? 'text-emerald' : 'text-muted'}>
                    {isPeerOnline ? 'Online' : 'Offline'}
                  </span>
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setE2eeModalOpen(true)}
            aria-label="Encryption details"
            title="End-to-End Encryption details"
            className={`inline-flex sm:hidden h-9 w-9 items-center justify-center rounded-lg border border-line bg-card transition-colors cursor-pointer ${
              sharedKey ? 'text-emerald' : 'text-gold'
            }`}
          >
            <Lock className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setSearchQuery('');
              setSearchIndex(0);
            }}
            aria-label="Search messages in conversation"
            title="Search decrypted messages"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              searchOpen
                ? 'border-violet/60 bg-violet/10 text-violet dark:text-electric'
                : 'border-line bg-card text-muted hover:text-ink hover:border-violet/60'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleArchive()}
            title={conversation.is_archived ? 'Unarchive conversation' : 'Archive conversation'}
            aria-label={conversation.is_archived ? 'Unarchive conversation' : 'Archive conversation'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-ink hover:border-violet/60 transition-colors cursor-pointer"
          >
            {conversation.is_archived ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
          </button>

          {peer && (
            <button
              type="button"
              onClick={() => setConfirmBlock((prev) => !prev)}
              title="Block user"
              aria-label={`Block ${title}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-muted hover:text-red-500 hover:border-red-500/40 transition-colors cursor-pointer"
            >
              <Ban className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Notice if recipient key not published yet */}
      {!sharedKey && keyError && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold/30 bg-gold/10 px-4 py-2 text-xs text-ink sm:px-6">
          <span>{keyError}</span>
          <button
            type="button"
            onClick={() => setE2eeModalOpen(true)}
            className="font-medium text-gold underline underline-offset-2 cursor-pointer shrink-0"
          >
            Details
          </button>
        </div>
      )}

      {/* In-conversation Search Bar (client-side over decrypted messages) */}
      {searchOpen && (
        <div className="flex items-center gap-2 border-b border-line bg-surface/90 px-4 py-2.5 sm:px-6">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decrypted messages loaded on this device..."
            aria-label="Search decrypted messages"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
          {searchQuery.trim() && (
            <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
              {searchResults.length > 0 ? `${searchIndex + 1}/${searchResults.length}` : '0 results'}
            </span>
          )}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => handleStepSearch(-1)}
              disabled={searchResults.length === 0}
              aria-label="Previous match"
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleStepSearch(1)}
              disabled={searchResults.length === 0}
              aria-label="Next match"
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink disabled:opacity-40 cursor-pointer"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              aria-label="Close search"
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Pinned Message Banner */}
      {activePinned && (
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface/70 px-4 py-2 sm:px-6">
          <button
            type="button"
            onClick={() => {
              jumpToMessage(activePinned.id);
              if (pinnedMessages.length > 1) {
                setPinnedIndex((prev) => (prev + 1) % pinnedMessages.length);
              }
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
          >
            <Pin className="h-3.5 w-3.5 shrink-0 text-gold" strokeWidth={1.9} />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-gold">
                Pinned message
                {pinnedMessages.length > 1
                  ? ` · ${(pinnedIndex % pinnedMessages.length) + 1}/${pinnedMessages.length}`
                  : ''}
              </div>
              <div className="truncate text-xs text-muted">
                {getDisplayEntry(activePinned).text}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => void handleTogglePin(activePinned)}
            title="Unpin message"
            aria-label="Unpin message"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink cursor-pointer"
          >
            <PinOff className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Inline block confirmation */}
      {confirmBlock && peer && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:px-6">
          <span className="text-ink">
            Block <strong className="font-semibold">@{peer.username}</strong>? They will no longer
            be able to send you chat requests.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmBlock(false)}
              className="rounded-md border border-line bg-card px-3 py-1.5 font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmBlock()}
              className="rounded-md bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700 cursor-pointer"
            >
              Confirm Block
            </button>
          </div>
        </div>
      )}

      {/* Messages area */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading encrypted messages...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <Lock className="h-5 w-5 text-emerald" strokeWidth={1.7} />
            <p className="font-display text-sm font-semibold text-ink">End-to-end encrypted chat</p>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              Messages sent with {title} are encrypted locally with ECDH P-256 and AES-GCM 256-bit
              before leaving your browser.
            </p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-3.5">
            {hasMore && (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  onClick={() => void handleLoadOlder()}
                  disabled={loadingOlder}
                  className="inline-flex min-h-[34px] items-center gap-2 rounded-lg border border-line bg-card px-4 py-1.5 text-xs font-medium text-muted hover:text-ink disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{loadingOlder ? 'Loading...' : 'Load older messages'}</span>
                </button>
              </div>
            )}

            {messages.map((msg) => {
              const isSelf = msg.sender_id === currentUserId;
              const entry = getDisplayEntry(msg);
              const repliedMsg = msg.reply_to_id ? messagesById.get(msg.reply_to_id) ?? null : null;
              const repliedText = repliedMsg ? getDisplayEntry(repliedMsg).text : '';

              return (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  displayText={entry.text}
                  isDecryptionFailed={entry.failed}
                  isEncrypted={entry.isEncrypted}
                  isSelf={isSelf}
                  isHighlighted={highlightedId === msg.id}
                  receiptStatus={isSelf ? getReceiptStatus(msg) : undefined}
                  repliedMessage={repliedMsg}
                  repliedDisplayText={repliedText}
                  peerDisplayName={title}
                  currentUserId={currentUserId}
                  reactions={reactionsByMessageId.get(msg.id) ?? []}
                  attachments={attachmentsByMessageId.get(msg.id) ?? []}
                  onReply={(target) => {
                    setEditingMessage(null);
                    setReplyingTo(target);
                    composerRef.current?.focus();
                  }}
                  onEdit={(target) => {
                    setReplyingTo(null);
                    setEditingMessage(target);
                    setDraft(getDisplayEntry(target).text);
                    composerRef.current?.focus();
                  }}
                  onDelete={(target) => void handleDeleteMessage(target)}
                  onTogglePin={(target) => void handleTogglePin(target)}
                  onToggleReaction={(messageId, emoji, existingId) =>
                    void handleToggleReaction(messageId, emoji, existingId)
                  }
                  onJumpToMessage={jumpToMessage}
                />
              );
            })}

            {peerTyping && (
              <div className="flex items-center gap-2 px-1 text-xs text-muted">
                <span>{title} is typing...</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 pb-2 text-xs font-medium text-red-600 dark:text-red-400 sm:px-6"
        >
          {error}
        </div>
      )}

      {/* Reply / Edit Context Bar */}
      {(replyingTo || editingMessage) && (
        <div className="flex items-center justify-between gap-3 border-t border-line bg-surface/90 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {editingMessage ? (
              <Pencil className="h-3.5 w-3.5 shrink-0 text-gold" />
            ) : (
              <Reply className="h-3.5 w-3.5 shrink-0 text-violet dark:text-electric" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink">
                {editingMessage
                  ? 'Editing message'
                  : `Replying to ${replyingTo!.sender_id === currentUserId ? 'yourself' : title}`}
              </div>
              <div className="truncate text-xs text-muted">
                {getDisplayEntry(editingMessage ?? replyingTo!).text}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setReplyingTo(null);
              if (editingMessage) {
                setEditingMessage(null);
                setDraft('');
              }
            }}
            aria-label={editingMessage ? 'Cancel edit' : 'Cancel reply'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-card hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Upload Progress Bar */}
      {uploadState && (
        <div className="border-t border-line bg-surface/90 px-4 py-2.5 sm:px-6">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-medium text-ink">
              Uploading {uploadState.fileName}
            </span>
            <span className="shrink-0 font-mono text-emerald tabular-nums">
              {uploadState.progress}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full rounded-full bg-emerald transition-[width] duration-150"
              style={{ width: `${uploadState.progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmitComposer}
        className="flex shrink-0 items-center gap-2 border-t border-line bg-surface p-3 sm:px-6 sm:py-4"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={getAttachmentAcceptAttribute()}
          onChange={(e) => void handleFileSelected(e)}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={!sharedKey || Boolean(uploadState) || Boolean(editingMessage)}
          title="Attach image, video, PDF, document, or audio"
          aria-label="Attach file"
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-line bg-card text-muted hover:border-violet/60 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 transition-colors cursor-pointer"
        >
          {uploadState ? (
            <Loader2 className="h-4 w-4 animate-spin text-emerald" />
          ) : (
            <Paperclip className="h-4 w-4" />
          )}
        </button>

        <input
          ref={composerRef}
          type="text"
          value={draft}
          onChange={(e) => handleDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setReplyingTo(null);
              if (editingMessage) {
                setEditingMessage(null);
                setDraft('');
              }
            }
          }}
          placeholder={
            editingMessage
              ? 'Edit your encrypted message...'
              : sharedKey
                ? `Message ${title} (encrypted)...`
                : 'Waiting for recipient encryption key...'
          }
          aria-label={editingMessage ? 'Edit your message' : 'Write an encrypted message'}
          disabled={!sharedKey}
          className="min-h-[44px] flex-1 rounded-xl border border-line bg-card px-4 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-violet dark:focus:border-electric disabled:opacity-60 transition-colors"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending || Boolean(uploadState) || !sharedKey}
          aria-label={editingMessage ? 'Save edited message' : 'Send encrypted message'}
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-violet text-white hover:bg-violet/90 disabled:cursor-not-allowed disabled:opacity-50 transition-colors cursor-pointer"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>

      <EncryptionInfoModal
        open={e2eeModalOpen}
        onClose={() => setE2eeModalOpen(false)}
        peerName={title}
        myFingerprint={myFingerprint}
        peerFingerprint={peerFingerprint}
        keyError={keyError}
      />
    </div>
  );
}
