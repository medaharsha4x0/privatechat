import { supabase } from './supabase';
import { normalizeUsername } from './profile';
import type {
  BlockedUserRecord,
  ChatMessage,
  ChatRequestRecord,
  ContactRecord,
  ConversationSummary,
  MessageReaction,
  UserProfile,
} from '../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROFILE_FIELDS = 'id, username, display_name, avatar_url, about, created_at, updated_at';
const MESSAGE_FIELDS =
  'id, conversation_id, sender_id, ciphertext, nonce, message_type, reply_to_id, expires_at, delivered_at, is_pinned, pinned_at, pinned_by, edited_at, deleted_at, created_at';
export const MESSAGES_PAGE_SIZE = 30;

function escapeLikePattern(input: string): string {
  return input.replace(/[%_\\]/g, '\\$&');
}

export function formatConversationTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return 'Yesterday';
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export async function searchPublicProfiles(
  rawQuery: string,
  currentUserId: string,
): Promise<{ profiles: UserProfile[]; error: string | null }> {
  if (!supabase) return { profiles: [], error: 'Supabase is not configured.' };
  const trimmed = rawQuery.trim();
  if (!trimmed) return { profiles: [], error: null };

  if (UUID_REGEX.test(trimmed)) {
    if (trimmed.toLowerCase() === currentUserId.toLowerCase()) {
      return { profiles: [], error: null };
    }
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_FIELDS)
      .eq('id', trimmed)
      .not('username', 'is', null)
      .limit(1);

    if (error) return { profiles: [], error: error.message };
    return { profiles: (data as UserProfile[]) ?? [], error: null };
  }

  const normalized = normalizeUsername(trimmed);
  if (normalized.length < 2) {
    return { profiles: [], error: null };
  }

  const safePattern = `%${escapeLikePattern(normalized)}%`;
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_FIELDS)
    .neq('id', currentUserId)
    .not('username', 'is', null)
    .ilike('username', safePattern)
    .order('username', { ascending: true })
    .limit(20);

  if (error) return { profiles: [], error: error.message };
  return { profiles: (data as UserProfile[]) ?? [], error: null };
}

export async function fetchProfilesByIds(ids: string[]): Promise<Map<string, UserProfile>> {
  const map = new Map<string, UserProfile>();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (!supabase || uniqueIds.length === 0) return map;

  const { data } = await supabase
    .from('profiles')
    .select(PROFILE_FIELDS)
    .in('id', uniqueIds);

  if (data) {
    for (const row of data as UserProfile[]) {
      map.set(row.id, row);
    }
  }
  return map;
}

export async function fetchChatRequests(currentUserId: string): Promise<{
  incoming: ChatRequestRecord[];
  outgoing: ChatRequestRecord[];
  error: string | null;
}> {
  if (!supabase) return { incoming: [], outgoing: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('chat_requests')
    .select('id, sender_id, recipient_id, intro_message, status, created_at, updated_at')
    .or(`sender_id.eq.${currentUserId},recipient_id.eq.${currentUserId}`)
    .eq('status', 'pending')
    .order('updated_at', { ascending: false });

  if (error) return { incoming: [], outgoing: [], error: error.message };

  const rows = (data ?? []) as Omit<ChatRequestRecord, 'sender' | 'recipient'>[];
  const peerIds = rows.map((r) => (r.sender_id === currentUserId ? r.recipient_id : r.sender_id));
  const profileMap = await fetchProfilesByIds(peerIds);

  const incoming: ChatRequestRecord[] = [];
  const outgoing: ChatRequestRecord[] = [];

  for (const row of rows) {
    if (row.recipient_id === currentUserId) {
      incoming.push({ ...row, sender: profileMap.get(row.sender_id) ?? null });
    } else {
      outgoing.push({ ...row, recipient: profileMap.get(row.recipient_id) ?? null });
    }
  }

  return { incoming, outgoing, error: null };
}

export async function sendChatRequest(
  senderId: string,
  recipientId: string,
  introMessage = '',
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  if (senderId === recipientId) {
    return { error: 'You cannot send a chat request to yourself.' };
  }

  const trimmedIntro = introMessage.trim().slice(0, 240);

  // Check for an existing row between sender and recipient to allow re-requesting after decline/cancel
  const { data: existing } = await supabase
    .from('chat_requests')
    .select('id, status')
    .eq('sender_id', senderId)
    .eq('recipient_id', recipientId)
    .maybeSingle();

  if (existing) {
    const existingRow = existing as { id: string; status: string };
    if (existingRow.status === 'pending') {
      return { error: 'Request already pending.' };
    }
    const { error: updateError } = await supabase
      .from('chat_requests')
      .update({
        status: 'pending',
        intro_message: trimmedIntro,
      })
      .eq('id', existingRow.id);

    if (updateError) return { error: updateError.message };
    return { error: null };
  }

  const { error } = await supabase.from('chat_requests').insert({
    sender_id: senderId,
    recipient_id: recipientId,
    intro_message: trimmedIntro,
    status: 'pending',
  });

  if (error) {
    if (error.code === '42501') {
      return { error: 'Unable to send request. This user may not accept messages from you.' };
    }
    return { error: error.message };
  }

  return { error: null };
}

export async function acceptChatRequest(requestId: string): Promise<{
  conversationId: string | null;
  error: string | null;
}> {
  if (!supabase) return { conversationId: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase.rpc('accept_chat_request', {
    p_request_id: requestId,
  });

  if (error) {
    return { conversationId: null, error: error.message };
  }

  return { conversationId: (data as string) ?? null, error: null };
}

export async function updateChatRequestStatus(
  requestId: string,
  status: 'declined' | 'cancelled',
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  const { error } = await supabase
    .from('chat_requests')
    .update({ status })
    .eq('id', requestId);

  return { error: error ? error.message : null };
}

export async function fetchBlockedUsers(currentUserId: string): Promise<{
  blocked: BlockedUserRecord[];
  error: string | null;
}> {
  if (!supabase) return { blocked: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('blocked_users')
    .select('id, blocker_id, blocked_id, reason, created_at')
    .eq('blocker_id', currentUserId)
    .order('created_at', { ascending: false });

  if (error) return { blocked: [], error: error.message };
  const rows = (data ?? []) as Omit<BlockedUserRecord, 'profile'>[];
  const profileMap = await fetchProfilesByIds(rows.map((r) => r.blocked_id));

  return {
    blocked: rows.map((row) => ({ ...row, profile: profileMap.get(row.blocked_id) ?? null })),
    error: null,
  };
}

export async function blockUser(
  blockerId: string,
  blockedId: string,
  reason = '',
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  if (blockerId === blockedId) return { error: 'Cannot block yourself.' };

  const { error } = await supabase.from('blocked_users').upsert(
    {
      blocker_id: blockerId,
      blocked_id: blockedId,
      reason: reason.trim() || null,
    },
    { onConflict: 'blocker_id,blocked_id' },
  );

  return { error: error ? error.message : null };
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);

  return { error: error ? error.message : null };
}

export async function fetchConversations(currentUserId: string): Promise<{
  conversations: ConversationSummary[];
  error: string | null;
}> {
  if (!supabase) return { conversations: [], error: 'Supabase is not configured.' };

  const { data: memberships, error: memError } = await supabase
    .from('conversation_members')
    .select('conversation_id, is_archived, is_muted, last_read_at')
    .eq('user_id', currentUserId);

  if (memError) return { conversations: [], error: memError.message };
  const myMemberships = (memberships ?? []) as {
    conversation_id: string;
    is_archived: boolean;
    is_muted: boolean;
    last_read_at: string | null;
  }[];

  if (myMemberships.length === 0) {
    return { conversations: [], error: null };
  }

  const convIds = myMemberships.map((m) => m.conversation_id);
  const membershipMap = new Map(myMemberships.map((m) => [m.conversation_id, m]));

  const [convsRes, allMembersRes, msgsRes] = await Promise.all([
    supabase
      .from('conversations')
      .select('id, is_group, title, avatar_url, last_message_at, created_at')
      .in('id', convIds),
    supabase
      .from('conversation_members')
      .select('conversation_id, user_id, last_read_at')
      .in('conversation_id', convIds),
    supabase
      .from('messages')
      .select('id, conversation_id, sender_id, ciphertext, nonce, created_at, deleted_at')
      .in('conversation_id', convIds)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(400),
  ]);

  if (convsRes.error) return { conversations: [], error: convsRes.error.message };

  const membersByConv = new Map<string, string[]>();
  const peerLastReadByConv = new Map<string, string | null>();
  const peerIds: string[] = [];
  for (const row of (allMembersRes.data ?? []) as {
    conversation_id: string;
    user_id: string;
    last_read_at: string | null;
  }[]) {
    const list = membersByConv.get(row.conversation_id) ?? [];
    list.push(row.user_id);
    membersByConv.set(row.conversation_id, list);
    if (row.user_id !== currentUserId) {
      peerIds.push(row.user_id);
      peerLastReadByConv.set(row.conversation_id, row.last_read_at);
    }
  }

  const profileMap = await fetchProfilesByIds(peerIds);

  const lastMessageByConv = new Map<
    string,
    { ciphertext: string; nonce: string | null; created_at: string; sender_id: string }
  >();
  const unreadByConv = new Map<string, number>();

  for (const msg of (msgsRes.data ?? []) as {
    conversation_id: string;
    sender_id: string;
    ciphertext: string;
    nonce: string | null;
    created_at: string;
  }[]) {
    if (!lastMessageByConv.has(msg.conversation_id)) {
      lastMessageByConv.set(msg.conversation_id, {
        ciphertext: msg.ciphertext,
        nonce: msg.nonce ?? null,
        created_at: msg.created_at,
        sender_id: msg.sender_id,
      });
    }
    if (msg.sender_id !== currentUserId) {
      const myMem = membershipMap.get(msg.conversation_id);
      const lastReadMs = myMem?.last_read_at ? new Date(myMem.last_read_at).getTime() : 0;
      const msgMs = new Date(msg.created_at).getTime();
      if (msgMs > lastReadMs) {
        unreadByConv.set(msg.conversation_id, (unreadByConv.get(msg.conversation_id) ?? 0) + 1);
      }
    }
  }

  const summaries: ConversationSummary[] = (
    (convsRes.data ?? []) as {
      id: string;
      is_group: boolean;
      title: string | null;
      avatar_url: string | null;
      last_message_at: string | null;
      created_at: string;
    }[]
  ).map((conv) => {
    const myMem = membershipMap.get(conv.id);
    const participants = membersByConv.get(conv.id) ?? [];
    const peerId = participants.find((pid) => pid !== currentUserId);
    const lastMsg = lastMessageByConv.get(conv.id) ?? null;

    return {
      id: conv.id,
      is_group: conv.is_group,
      title: conv.title,
      avatar_url: conv.avatar_url,
      peer: peerId ? profileMap.get(peerId) ?? null : null,
      last_message_preview: lastMsg
        ? lastMsg.nonce
          ? 'Encrypted message'
          : lastMsg.ciphertext
        : null,
      last_message_at: lastMsg?.created_at ?? conv.last_message_at ?? conv.created_at,
      last_message_sender_id: lastMsg?.sender_id ?? null,
      unread_count: unreadByConv.get(conv.id) ?? 0,
      is_archived: myMem?.is_archived ?? false,
      is_muted: myMem?.is_muted ?? false,
      last_read_at: myMem?.last_read_at ?? null,
      peer_last_read_at: peerLastReadByConv.get(conv.id) ?? null,
    };
  });

  summaries.sort((a, b) => {
    const timeA = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
    const timeB = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
    return timeB - timeA;
  });

  return { conversations: summaries, error: null };
}

export async function fetchContacts(
  currentUserId: string,
  conversations: ConversationSummary[],
): Promise<{ contacts: ContactRecord[]; error: string | null }> {
  if (!supabase) return { contacts: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('contacts')
    .select('id, user_id, contact_id, nickname, is_verified, verified_at, created_at')
    .eq('user_id', currentUserId)
    .order('created_at', { ascending: false });

  if (error) return { contacts: [], error: error.message };

  const rows = (data ?? []) as Omit<ContactRecord, 'profile' | 'conversation_id'>[];
  const profileMap = await fetchProfilesByIds(rows.map((r) => r.contact_id));

  const convByPeerId = new Map<string, string>();
  for (const conv of conversations) {
    if (!conv.is_group && conv.peer?.id) {
      convByPeerId.set(conv.peer.id, conv.id);
    }
  }

  return {
    contacts: rows.map((row) => ({
      ...row,
      profile: profileMap.get(row.contact_id) ?? null,
      conversation_id: convByPeerId.get(row.contact_id) ?? null,
    })),
    error: null,
  };
}

export async function setConversationArchived(
  conversationId: string,
  userId: string,
  archived: boolean,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase
    .from('conversation_members')
    .update({ is_archived: archived })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);

  return { error: error ? error.message : null };
}

export async function markConversationRead(
  conversationId: string,
  userId: string,
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('conversation_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', userId);
}

export async function fetchMessagesPage(
  conversationId: string,
  options: { before?: string; limit?: number } = {},
): Promise<{
  messages: ChatMessage[];
  hasMore: boolean;
  error: string | null;
}> {
  if (!supabase) return { messages: [], hasMore: false, error: 'Supabase is not configured.' };
  const limit = options.limit ?? MESSAGES_PAGE_SIZE;

  let query = supabase
    .from('messages')
    .select(MESSAGE_FIELDS)
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit + 1);

  if (options.before) {
    query = query.lt('created_at', options.before);
  }

  const { data, error } = await query;
  if (error) return { messages: [], hasMore: false, error: error.message };

  const rows = (data as ChatMessage[]) ?? [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  page.reverse();

  return { messages: page, hasMore, error: null };
}

export async function searchMessagesInConversation(
  conversationId: string,
  rawQuery: string,
): Promise<{ messages: ChatMessage[]; error: string | null }> {
  if (!supabase) return { messages: [], error: 'Supabase is not configured.' };
  const trimmed = rawQuery.trim();
  if (!trimmed) return { messages: [], error: null };

  const safePattern = `%${escapeLikePattern(trimmed)}%`;
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_FIELDS)
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .ilike('ciphertext', safePattern)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) return { messages: [], error: error.message };
  return { messages: (data as ChatMessage[]) ?? [], error: null };
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  ciphertext: string,
  replyToId: string | null = null,
  nonce: string | null = null,
  messageType: 'text' | 'media' | 'file' = 'text',
): Promise<{ message: ChatMessage | null; error: string | null }> {
  if (!supabase) return { message: null, error: 'Supabase is not configured.' };
  const trimmed = ciphertext.trim();
  if (!trimmed) return { message: null, error: 'Message cannot be empty.' };

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      ciphertext: trimmed,
      nonce,
      message_type: messageType,
      reply_to_id: replyToId,
    })
    .select(MESSAGE_FIELDS)
    .single();

  if (error) return { message: null, error: error.message };

  await supabase
    .from('conversations')
    .update({ last_message_at: (data as ChatMessage).created_at })
    .eq('id', conversationId);

  return { message: data as ChatMessage, error: null };
}

export async function editMessage(
  messageId: string,
  newCiphertext: string,
  newNonce: string | null = null,
): Promise<{ message: ChatMessage | null; error: string | null }> {
  if (!supabase) return { message: null, error: 'Supabase is not configured.' };
  const trimmed = newCiphertext.trim();
  if (!trimmed) return { message: null, error: 'Message cannot be empty.' };

  const { data, error } = await supabase
    .from('messages')
    .update({
      ciphertext: trimmed,
      nonce: newNonce,
      edited_at: new Date().toISOString(),
    })
    .eq('id', messageId)
    .select(MESSAGE_FIELDS)
    .single();

  if (error) return { message: null, error: error.message };
  return { message: data as ChatMessage, error: null };
}

export async function softDeleteMessage(
  messageId: string,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  const { error } = await supabase
    .from('messages')
    .update({
      deleted_at: new Date().toISOString(),
      is_pinned: false,
      pinned_at: null,
      pinned_by: null,
    })
    .eq('id', messageId);

  return { error: error ? error.message : null };
}

export async function togglePinMessage(
  messageId: string,
  pinned: boolean,
): Promise<{ message: ChatMessage | null; error: string | null }> {
  if (!supabase) return { message: null, error: 'Supabase is not configured.' };

  const { data, error } = await supabase.rpc('toggle_pin_message', {
    p_message_id: messageId,
    p_pinned: pinned,
  });

  if (error) return { message: null, error: error.message };
  return { message: data as ChatMessage, error: null };
}

export async function markMessagesDelivered(conversationId: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('mark_messages_delivered', {
    p_conversation_id: conversationId,
  });
}

export async function fetchMessageReactions(
  conversationId: string,
): Promise<{ reactions: MessageReaction[]; error: string | null }> {
  if (!supabase) return { reactions: [], error: 'Supabase is not configured.' };

  const { data, error } = await supabase
    .from('message_reactions')
    .select('id, message_id, conversation_id, user_id, emoji, created_at')
    .eq('conversation_id', conversationId);

  if (error) return { reactions: [], error: error.message };
  return { reactions: (data as MessageReaction[]) ?? [], error: null };
}

export async function toggleMessageReaction(
  messageId: string,
  conversationId: string,
  userId: string,
  emoji: string,
  existingReactionId: string | null,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase is not configured.' };

  if (existingReactionId) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('id', existingReactionId);
    return { error: error ? error.message : null };
  }

  const { error } = await supabase.from('message_reactions').insert({
    message_id: messageId,
    conversation_id: conversationId,
    user_id: userId,
    emoji,
  });
  return { error: error ? error.message : null };
}
