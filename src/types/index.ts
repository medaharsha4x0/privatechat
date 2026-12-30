export type ThemeMode = 'dark' | 'light';

export interface NavLinkItem {
  label: string;
  href: string;
}

export interface PreviewMessage {
  id: string;
  sender: 'peer' | 'self';
  author: string;
  content: string;
  timestamp: string;
  status?: 'delivered' | 'verified';
  ttl?: string;
}

export interface ConversationPreview {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  role: string;
  safetyNumber: string;
  retentionLabel: string;
  messages: PreviewMessage[];
}

export interface SecurityHighlight {
  id: string;
  index: string;
  title: string;
  description: string;
  detail: string;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  specLabel: string;
  accent: 'violet' | 'emerald' | 'gold';
  span?: 'wide' | 'normal';
}

export interface HowItWorksStep {
  number: string;
  title: string;
  description: string;
  outcome: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export type AppSectionId =
  | 'profile'
  | 'chats'
  | 'contacts'
  | 'discover'
  | 'requests'
  | 'notifications'
  | 'archived'
  | 'settings';

export interface UserProfile {
  id: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  about: string;
  created_at: string;
  updated_at: string;
}

export interface ChatRequestRecord {
  id: string;
  sender_id: string;
  recipient_id: string;
  intro_message: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
  updated_at: string;
  sender?: UserProfile | null;
  recipient?: UserProfile | null;
}

export interface ContactRecord {
  id: string;
  user_id: string;
  contact_id: string;
  nickname: string | null;
  is_verified: boolean;
  verified_at: string | null;
  created_at: string;
  profile: UserProfile | null;
  conversation_id?: string | null;
}

export interface BlockedUserRecord {
  id: string;
  blocker_id: string;
  blocked_id: string;
  reason: string | null;
  created_at: string;
  profile: UserProfile | null;
}

export interface ConversationSummary {
  id: string;
  is_group: boolean;
  title: string | null;
  avatar_url: string | null;
  peer: UserProfile | null;
  last_message_preview: string | null;
  last_message_at: string | null;
  last_message_sender_id: string | null;
  unread_count: number;
  is_archived: boolean;
  is_muted: boolean;
  last_read_at: string | null;
  peer_last_read_at: string | null;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  ciphertext: string;
  nonce: string | null;
  message_type: 'text' | 'media' | 'file' | 'system';
  reply_to_id: string | null;
  expires_at: string | null;
  delivered_at: string | null;
  is_pinned: boolean;
  pinned_at: string | null;
  pinned_by: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface MessageReaction {
  id: string;
  message_id: string;
  conversation_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface AttachmentRecord {
  id: string;
  message_id: string;
  conversation_id: string;
  uploader_id: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  file_name: string;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: 'chat_request' | 'message' | 'reaction' | 'security' | 'device' | 'system';
  title: string;
  body: string;
  related_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationSettings {
  browser_notifications: boolean;
  notification_sound: boolean;
  dnd_enabled: boolean;
}

export type AllowRequestsPolicy = 'everyone' | 'contacts_only' | 'nobody';

export interface UserSettings {
  theme: ThemeMode;
  show_read_receipts: boolean;
  show_typing_indicators: boolean;
  allow_requests_from: AllowRequestsPolicy;
  default_retention_seconds: number | null;
  browser_notifications: boolean;
  notification_sound: boolean;
  dnd_enabled: boolean;
}

export interface UserDeviceRecord {
  id: string;
  user_id: string;
  device_name: string;
  platform: string | null;
  device_fingerprint: string;
  is_trusted: boolean;
  last_active_at: string;
  revoked_at: string | null;
  created_at: string;
}
