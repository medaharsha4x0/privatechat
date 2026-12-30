-- ============================================================================
-- PRIVATECHAT — Supabase PostgreSQL Schema & Row Level Security (Phase 3)
-- ============================================================================
-- Run this script in the Supabase SQL Editor for your project.
-- Design note: User email addresses are NEVER stored in public.profiles.
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. UTILITY TRIGGER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- Public profile identity (no email column)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  about TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_username_format CHECK (
    username IS NULL OR username ~ '^[a-z0-9_]{3,24}$'
  ),
  CONSTRAINT profiles_display_name_len CHECK (char_length(display_name) <= 60),
  CONSTRAINT profiles_about_len CHECK (char_length(about) <= 280)
);

-- Conversations (direct or private group rooms)
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT,
  avatar_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  retention_seconds INTEGER CHECK (retention_seconds IS NULL OR retention_seconds >= 60),
  last_message_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT conversations_title_len CHECK (title IS NULL OR char_length(title) <= 80)
);

-- Conversation membership
CREATE TABLE IF NOT EXISTS public.conversation_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at TIMESTAMPTZ,
  is_muted BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (conversation_id, user_id)
);

-- Encrypted messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  nonce TEXT,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'media', 'file', 'system')),
  reply_to_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  edited_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Message / connection requests
CREATE TABLE IF NOT EXISTS public.chat_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  intro_message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chat_requests_not_self CHECK (sender_id <> recipient_id),
  CONSTRAINT chat_requests_intro_len CHECK (char_length(intro_message) <= 240),
  UNIQUE (sender_id, recipient_id)
);

-- Personal contacts directory
CREATE TABLE IF NOT EXISTS public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  nickname TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT contacts_not_self CHECK (user_id <> contact_id),
  CONSTRAINT contacts_nickname_len CHECK (nickname IS NULL OR char_length(nickname) <= 60),
  UNIQUE (user_id, contact_id)
);

-- Encrypted file/media attachment metadata
CREATE TABLE IF NOT EXISTS public.attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0 AND size_bytes <= 52428800),
  encrypted_key_meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Blocked users ledger
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blocked_users_not_self CHECK (blocker_id <> blocked_id),
  UNIQUE (blocker_id, blocked_id)
);

-- Registered user devices & active sessions
CREATE TABLE IF NOT EXISTS public.user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  platform TEXT,
  device_fingerprint TEXT NOT NULL,
  is_trusted BOOLEAN NOT NULL DEFAULT TRUE,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, device_fingerprint)
);

-- In-app notifications
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('chat_request', 'message', 'security', 'device', 'system')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  related_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User privacy & interface preferences
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
  show_read_receipts BOOLEAN NOT NULL DEFAULT TRUE,
  show_typing_indicators BOOLEAN NOT NULL DEFAULT TRUE,
  allow_requests_from TEXT NOT NULL DEFAULT 'everyone' CHECK (allow_requests_from IN ('everyone', 'contacts_only', 'nobody')),
  default_retention_seconds INTEGER CHECK (default_retention_seconds IS NULL OR default_retention_seconds >= 60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Device public keys for end-to-end encryption
CREATE TABLE IF NOT EXISTS public.encryption_public_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_id UUID REFERENCES public.user_devices(id) ON DELETE CASCADE,
  key_algorithm TEXT NOT NULL DEFAULT 'X25519',
  identity_public_key TEXT NOT NULL,
  signed_prekey TEXT,
  prekey_signature TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_conversations_last_message_at ON public.conversations (last_message_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_conversation_members_user ON public.conversation_members (user_id);
CREATE INDEX IF NOT EXISTS idx_conversation_members_conv ON public.conversation_members (conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON public.messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_expires_at ON public.messages (expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_chat_requests_recipient_status ON public.chat_requests (recipient_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_requests_sender ON public.chat_requests (sender_id);
CREATE INDEX IF NOT EXISTS idx_contacts_user ON public.contacts (user_id);
CREATE INDEX IF NOT EXISTS idx_attachments_message ON public.attachments (message_id);
CREATE INDEX IF NOT EXISTS idx_attachments_conv ON public.attachments (conversation_id);
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocker ON public.blocked_users (blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked ON public.blocked_users (blocked_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_user ON public.user_devices (user_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread ON public.user_notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_encryption_public_keys_user_active ON public.encryption_public_keys (user_id, is_active);

-- ============================================================================
-- 4. UPDATED_AT TRIGGERS
-- ============================================================================

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_chat_requests_updated_at ON public.chat_requests;
CREATE TRIGGER trg_chat_requests_updated_at
  BEFORE UPDATE ON public.chat_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_encryption_public_keys_updated_at ON public.encryption_public_keys;
CREATE TRIGGER trg_encryption_public_keys_updated_at
  BEFORE UPDATE ON public.encryption_public_keys
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. SECURITY HELPER FUNCTIONS (avoid RLS recursion)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conversation_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_members cm
    WHERE cm.conversation_id = p_conversation_id
      AND cm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_admin(p_conversation_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_members cm
    WHERE cm.conversation_id = p_conversation_id
      AND cm.user_id = auth.uid()
      AND cm.role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_blocked_either_way(p_other_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.blocked_users bu
    WHERE (bu.blocker_id = auth.uid() AND bu.blocked_id = p_other_user_id)
       OR (bu.blocker_id = p_other_user_id AND bu.blocked_id = auth.uid())
  );
$$;

-- Automatically provision empty profile (no email) + default settings on auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name)
  VALUES (
    NEW.id,
    NULL,
    COALESCE(LEFT(NEW.raw_user_meta_data ->> 'full_name', 60), '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encryption_public_keys ENABLE ROW LEVEL SECURITY;

-- profiles (no email stored; authenticated users can discover usernames/profiles)
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (TRUE);

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_delete_own"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (auth.uid() = id);

-- conversations
CREATE POLICY "conversations_select_member"
  ON public.conversations FOR SELECT
  TO authenticated
  USING (public.is_conversation_member(id) OR created_by = auth.uid());

CREATE POLICY "conversations_insert_creator"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "conversations_update_admin"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING (public.is_conversation_admin(id))
  WITH CHECK (public.is_conversation_admin(id));

CREATE POLICY "conversations_delete_creator"
  ON public.conversations FOR DELETE
  TO authenticated
  USING (created_by = auth.uid());

-- conversation_members
CREATE POLICY "conversation_members_select_fellow"
  ON public.conversation_members FOR SELECT
  TO authenticated
  USING (public.is_conversation_member(conversation_id));

CREATE POLICY "conversation_members_insert_allowed"
  ON public.conversation_members FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_conversation_admin(conversation_id)
    OR (
      user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = conversation_id AND c.created_by = auth.uid()
      )
    )
  );

CREATE POLICY "conversation_members_update_own_or_admin"
  ON public.conversation_members FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_conversation_admin(conversation_id))
  WITH CHECK (user_id = auth.uid() OR public.is_conversation_admin(conversation_id));

CREATE POLICY "conversation_members_delete_own_or_admin"
  ON public.conversation_members FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_conversation_admin(conversation_id));

-- messages
CREATE POLICY "messages_select_member"
  ON public.messages FOR SELECT
  TO authenticated
  USING (public.is_conversation_member(conversation_id));

CREATE POLICY "messages_insert_member_sender"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_conversation_member(conversation_id)
  );

CREATE POLICY "messages_update_sender"
  ON public.messages FOR UPDATE
  TO authenticated
  USING (sender_id = auth.uid() AND public.is_conversation_member(conversation_id))
  WITH CHECK (sender_id = auth.uid() AND public.is_conversation_member(conversation_id));

CREATE POLICY "messages_delete_sender"
  ON public.messages FOR DELETE
  TO authenticated
  USING (sender_id = auth.uid());

-- chat_requests
CREATE POLICY "chat_requests_select_participant"
  ON public.chat_requests FOR SELECT
  TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "chat_requests_insert_sender"
  ON public.chat_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND sender_id <> recipient_id
    AND NOT public.is_blocked_either_way(recipient_id)
  );

CREATE POLICY "chat_requests_update_participant"
  ON public.chat_requests FOR UPDATE
  TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid())
  WITH CHECK (
    (recipient_id = auth.uid() AND status IN ('accepted', 'declined'))
    OR (sender_id = auth.uid() AND status = 'cancelled')
  );

CREATE POLICY "chat_requests_delete_sender"
  ON public.chat_requests FOR DELETE
  TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

-- contacts
CREATE POLICY "contacts_select_own"
  ON public.contacts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "contacts_insert_own"
  ON public.contacts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "contacts_update_own"
  ON public.contacts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "contacts_delete_own"
  ON public.contacts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- attachments
CREATE POLICY "attachments_select_member"
  ON public.attachments FOR SELECT
  TO authenticated
  USING (public.is_conversation_member(conversation_id));

CREATE POLICY "attachments_insert_member_uploader"
  ON public.attachments FOR INSERT
  TO authenticated
  WITH CHECK (
    uploader_id = auth.uid()
    AND public.is_conversation_member(conversation_id)
  );

CREATE POLICY "attachments_delete_uploader"
  ON public.attachments FOR DELETE
  TO authenticated
  USING (uploader_id = auth.uid());

-- blocked_users
CREATE POLICY "blocked_users_select_own"
  ON public.blocked_users FOR SELECT
  TO authenticated
  USING (auth.uid() = blocker_id);

CREATE POLICY "blocked_users_insert_own"
  ON public.blocked_users FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = blocker_id AND blocker_id <> blocked_id);

CREATE POLICY "blocked_users_delete_own"
  ON public.blocked_users FOR DELETE
  TO authenticated
  USING (auth.uid() = blocker_id);

-- user_devices
CREATE POLICY "user_devices_select_own"
  ON public.user_devices FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "user_devices_insert_own"
  ON public.user_devices FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_devices_update_own"
  ON public.user_devices FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_devices_delete_own"
  ON public.user_devices FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- user_notifications
CREATE POLICY "user_notifications_select_own"
  ON public.user_notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "user_notifications_update_own"
  ON public.user_notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_notifications_delete_own"
  ON public.user_notifications FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- user_settings
CREATE POLICY "user_settings_select_own"
  ON public.user_settings FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "user_settings_insert_own"
  ON public.user_settings FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_settings_update_own"
  ON public.user_settings FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- encryption_public_keys
CREATE POLICY "encryption_public_keys_select_authenticated"
  ON public.encryption_public_keys FOR SELECT
  TO authenticated
  USING (TRUE);

CREATE POLICY "encryption_public_keys_insert_own"
  ON public.encryption_public_keys FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "encryption_public_keys_update_own"
  ON public.encryption_public_keys FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "encryption_public_keys_delete_own"
  ON public.encryption_public_keys FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================================
-- 7. STORAGE BUCKET: avatars
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "avatars_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

CREATE POLICY "avatars_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

CREATE POLICY "avatars_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

-- ============================================================================
-- 8. ATOMIC RPC FUNCTIONS & REALTIME PUBLICATION (Phase 4)
-- ============================================================================

-- Atomically accept a pending chat request:
-- 1) Verifies recipient ownership and non-blocked state
-- 2) Marks request as accepted
-- 3) Reuses or creates a direct conversation + adds both conversation_members
-- 4) Adds mutual contacts entries + notifies sender
CREATE OR REPLACE FUNCTION public.accept_chat_request(p_request_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.chat_requests%ROWTYPE;
  v_conv_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_req
  FROM public.chat_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chat request not found';
  END IF;

  IF v_req.recipient_id <> auth.uid() THEN
    RAISE EXCEPTION 'Only the recipient can accept this request';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Chat request is no longer pending';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.blocked_users bu
    WHERE (bu.blocker_id = v_req.sender_id AND bu.blocked_id = v_req.recipient_id)
       OR (bu.blocker_id = v_req.recipient_id AND bu.blocked_id = v_req.sender_id)
  ) THEN
    RAISE EXCEPTION 'Cannot accept request between blocked users';
  END IF;

  UPDATE public.chat_requests
  SET status = 'accepted', updated_at = NOW()
  WHERE id = p_request_id;

  -- Reuse existing 1:1 conversation if present
  SELECT c.id INTO v_conv_id
  FROM public.conversations c
  JOIN public.conversation_members m1
    ON m1.conversation_id = c.id AND m1.user_id = v_req.sender_id
  JOIN public.conversation_members m2
    ON m2.conversation_id = c.id AND m2.user_id = v_req.recipient_id
  WHERE c.is_group = FALSE
  LIMIT 1;

  IF v_conv_id IS NULL THEN
    INSERT INTO public.conversations (is_group, created_by)
    VALUES (FALSE, v_req.sender_id)
    RETURNING id INTO v_conv_id;

    INSERT INTO public.conversation_members (conversation_id, user_id, role)
    VALUES
      (v_conv_id, v_req.sender_id, 'owner'),
      (v_conv_id, v_req.recipient_id, 'member')
    ON CONFLICT (conversation_id, user_id) DO NOTHING;
  END IF;

  -- Add both users to each other's contacts
  INSERT INTO public.contacts (user_id, contact_id)
  VALUES
    (v_req.sender_id, v_req.recipient_id),
    (v_req.recipient_id, v_req.sender_id)
  ON CONFLICT (user_id, contact_id) DO NOTHING;

  INSERT INTO public.user_notifications (user_id, type, title, body, related_id)
  VALUES (
    v_req.sender_id,
    'chat_request',
    'Chat request accepted',
    'You can now start a private conversation.',
    v_conv_id
  );

  RETURN v_conv_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_chat_request(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_chat_request(UUID) TO authenticated;

-- Enable Supabase Realtime replication for dashboard tables
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_members;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.contacts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.blocked_users;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 9. REALTIME MESSAGING ENHANCEMENTS: RECEIPTS, PINS & REACTIONS (Phase 5)
-- ============================================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pinned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_messages_pinned
  ON public.messages (conversation_id, pinned_at DESC)
  WHERE is_pinned = TRUE AND deleted_at IS NULL;

-- Emoji reactions table strictly restricted to conversation members
CREATE TABLE IF NOT EXISTS public.message_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 12),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_message_reactions_conv ON public.message_reactions (conversation_id);
CREATE INDEX IF NOT EXISTS idx_message_reactions_msg ON public.message_reactions (message_id);

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "message_reactions_select_member"
  ON public.message_reactions FOR SELECT
  TO authenticated
  USING (public.is_conversation_member(conversation_id));

CREATE POLICY "message_reactions_insert_member"
  ON public.message_reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_conversation_member(conversation_id)
  );

CREATE POLICY "message_reactions_delete_own"
  ON public.message_reactions FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    AND public.is_conversation_member(conversation_id)
  );

-- Mark incoming messages delivered (strictly restricted to conversation members)
CREATE OR REPLACE FUNCTION public.mark_messages_delivered(p_conversation_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.is_conversation_member(p_conversation_id) THEN
    RAISE EXCEPTION 'Not a member of this conversation';
  END IF;

  UPDATE public.messages
  SET delivered_at = NOW()
  WHERE conversation_id = p_conversation_id
    AND sender_id <> auth.uid()
    AND delivered_at IS NULL
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_messages_delivered(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_messages_delivered(UUID) TO authenticated;

-- Pin or unpin any message inside a conversation (strictly restricted to conversation members)
CREATE OR REPLACE FUNCTION public.toggle_pin_message(p_message_id UUID, p_pinned BOOLEAN)
RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_msg public.messages%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_msg
  FROM public.messages
  WHERE id = p_message_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Message not found';
  END IF;

  IF NOT public.is_conversation_member(v_msg.conversation_id) THEN
    RAISE EXCEPTION 'Not a member of this conversation';
  END IF;

  UPDATE public.messages
  SET
    is_pinned = p_pinned,
    pinned_at = CASE WHEN p_pinned THEN NOW() ELSE NULL END,
    pinned_by = CASE WHEN p_pinned THEN auth.uid() ELSE NULL END
  WHERE id = p_message_id
  RETURNING * INTO v_msg;

  RETURN v_msg;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_pin_message(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_pin_message(UUID, BOOLEAN) TO authenticated;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 10. MEDIA / FILE SHARING & NOTIFICATIONS (Phase 7)
-- ============================================================================

-- Add sanitized display filename column to attachments
ALTER TABLE public.attachments
  ADD COLUMN IF NOT EXISTS file_name TEXT NOT NULL DEFAULT 'attachment';

-- Add notification preference columns to user_settings
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS browser_notifications BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS notification_sound BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS dnd_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- Allow 'reaction' notification type
ALTER TABLE public.user_notifications
  DROP CONSTRAINT IF EXISTS user_notifications_type_check;
ALTER TABLE public.user_notifications
  ADD CONSTRAINT user_notifications_type_check
  CHECK (type IN ('chat_request', 'message', 'reaction', 'security', 'device', 'system'));

-- Private storage bucket for conversation attachments (max 25 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-attachments',
  'chat-attachments',
  FALSE,
  26214400,
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime',
    'application/pdf',
    'text/plain', 'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/webm'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Safe UUID folder membership helper for storage policies
CREATE OR REPLACE FUNCTION public.is_storage_conversation_member(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_folder TEXT;
BEGIN
  v_folder := (storage.foldername(p_object_name))[1];
  IF v_folder IS NULL OR v_folder !~ '^[0-9a-fA-F-]{36}$' THEN
    RETURN FALSE;
  END IF;
  RETURN public.is_conversation_member(v_folder::UUID);
END;
$$;

-- Storage RLS strictly limited to conversation_members
CREATE POLICY "chat_attachments_member_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND public.is_storage_conversation_member(name)
  );

CREATE POLICY "chat_attachments_member_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND public.is_storage_conversation_member(name)
  );

CREATE POLICY "chat_attachments_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND owner = auth.uid()
  );

-- Server-side notification triggers (prevents client-side notification spoofing)
CREATE OR REPLACE FUNCTION public.notify_on_new_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_handle TEXT;
BEGIN
  SELECT COALESCE(NULLIF(display_name, ''), '@' || COALESCE(username, 'member'))
    INTO v_sender_handle
  FROM public.profiles
  WHERE id = NEW.sender_id;

  INSERT INTO public.user_notifications (user_id, type, title, body, related_id)
  SELECT
    cm.user_id,
    'message',
    COALESCE(v_sender_handle, 'New message'),
    CASE
      WHEN NEW.message_type = 'media' THEN 'Sent a media attachment'
      WHEN NEW.message_type = 'file' THEN 'Sent a file attachment'
      ELSE 'Sent you an encrypted message'
    END,
    NEW.conversation_id
  FROM public.conversation_members cm
  WHERE cm.conversation_id = NEW.conversation_id
    AND cm.user_id <> NEW.sender_id
    AND cm.is_muted = FALSE;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_message ON public.messages;
CREATE TRIGGER trg_notify_new_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_message();

CREATE OR REPLACE FUNCTION public.notify_on_new_chat_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_handle TEXT;
BEGIN
  IF NEW.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(display_name, ''), '@' || COALESCE(username, 'member'))
    INTO v_sender_handle
  FROM public.profiles
  WHERE id = NEW.sender_id;

  INSERT INTO public.user_notifications (user_id, type, title, body, related_id)
  VALUES (
    NEW.recipient_id,
    'chat_request',
    'New chat request',
    COALESCE(v_sender_handle, 'Someone') || ' wants to connect with you.',
    NEW.id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_chat_request ON public.chat_requests;
CREATE TRIGGER trg_notify_new_chat_request
  AFTER INSERT ON public.chat_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_chat_request();

CREATE OR REPLACE FUNCTION public.notify_on_message_reaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_msg_sender UUID;
  v_actor_handle TEXT;
BEGIN
  SELECT sender_id INTO v_msg_sender
  FROM public.messages
  WHERE id = NEW.message_id;

  IF v_msg_sender IS NULL OR v_msg_sender = NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(display_name, ''), '@' || COALESCE(username, 'member'))
    INTO v_actor_handle
  FROM public.profiles
  WHERE id = NEW.user_id;

  INSERT INTO public.user_notifications (user_id, type, title, body, related_id)
  VALUES (
    v_msg_sender,
    'reaction',
    COALESCE(v_actor_handle, 'New reaction'),
    'Reacted ' || NEW.emoji || ' to your message.',
    NEW.conversation_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_message_reaction ON public.message_reactions;
CREATE TRIGGER trg_notify_message_reaction
  AFTER INSERT ON public.message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_message_reaction();

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.attachments;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 11. PRIVACY ENFORCEMENT & ACCOUNT DELETION (Phase 8)
-- ============================================================================

-- Enforce recipient's allow_requests_from privacy preference server-side
CREATE OR REPLACE FUNCTION public.recipient_allows_chat_request(p_recipient_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_policy TEXT;
BEGIN
  SELECT allow_requests_from INTO v_policy
  FROM public.user_settings
  WHERE user_id = p_recipient_id;

  IF v_policy IS NULL OR v_policy = 'everyone' THEN
    RETURN TRUE;
  END IF;

  IF v_policy = 'nobody' THEN
    RETURN FALSE;
  END IF;

  -- 'contacts_only': allow only if sender is in recipient's contacts
  RETURN EXISTS (
    SELECT 1
    FROM public.contacts c
    WHERE c.user_id = p_recipient_id
      AND c.contact_id = auth.uid()
  );
END;
$$;

DROP POLICY IF EXISTS "chat_requests_insert_sender" ON public.chat_requests;
CREATE POLICY "chat_requests_insert_sender"
  ON public.chat_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND sender_id <> recipient_id
    AND NOT public.is_blocked_either_way(recipient_id)
    AND public.recipient_allows_chat_request(recipient_id)
  );

DROP POLICY IF EXISTS "user_settings_delete_own" ON public.user_settings;
CREATE POLICY "user_settings_delete_own"
  ON public.user_settings FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Self-service account deletion RPC (cascades cleanly via auth.users FK)
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.user_devices;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
