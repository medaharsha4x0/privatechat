import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase';
import { fetchProfile } from '../lib/profile';
import { ensureDeviceIdentityKey } from '../services/crypto';
import { registerCurrentDevice } from '../lib/settings';
import type { UserProfile } from '../types';

interface AuthResult {
  error: string | null;
}

interface SignUpResult extends AuthResult {
  needsEmailVerification: boolean;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  deviceFingerprint: string | null;
  cryptoError: string | null;
  isConfigured: boolean;
  configError: string | null;
  isPasswordRecovery: boolean;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signUpWithEmail: (email: string, password: string, handle: string) => Promise<SignUpResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
  refreshProfile: () => Promise<UserProfile | null>;
  setProfile: (next: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const NOT_CONFIGURED_MESSAGE =
  'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [deviceFingerprint, setDeviceFingerprint] = useState<string | null>(null);
  const [cryptoError, setCryptoError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const loadProfileForUser = useCallback(async (userId: string | null): Promise<UserProfile | null> => {
    if (!userId || !supabase) {
      setProfile(null);
      setProfileError(null);
      setDeviceFingerprint(null);
      setCryptoError(null);
      setProfileLoading(false);
      return null;
    }
    setProfileLoading(true);
    setProfileError(null);
    const [profileResult, keyResult] = await Promise.all([
      fetchProfile(userId),
      ensureDeviceIdentityKey(userId),
    ]);
    setProfile(profileResult.profile);
    setProfileError(profileResult.error);
    const fingerprint = keyResult.identity?.fingerprint ?? null;
    setDeviceFingerprint(fingerprint);
    setCryptoError(keyResult.error);
    setProfileLoading(false);
    if (fingerprint) {
      void registerCurrentDevice(userId, fingerprint);
    }
    return profileResult.profile;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!isMounted) return;
        const nextSession = data.session ?? null;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        if (nextSession?.user) {
          await loadProfileForUser(nextSession.user.id);
        } else {
          setProfile(null);
          setProfileLoading(false);
        }
        if (isMounted) setLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setSession(null);
        setUser(null);
        setProfile(null);
        setProfileLoading(false);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setIsPasswordRecovery(false);
      }

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setProfile(null);
        setProfileError(null);
        setDeviceFingerprint(null);
        setCryptoError(null);
        setProfileLoading(false);
      } else if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'INITIAL_SESSION'
      ) {
        // Defer profile query outside auth callback to avoid lock contention
        const nextUserId = nextSession.user.id;
        window.setTimeout(() => {
          if (isMounted) {
            void loadProfileForUser(nextUserId);
          }
        }, 0);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    return loadProfileForUser(user?.id ?? null);
  }, [loadProfileForUser, user?.id]);

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, handle: string): Promise<SignUpResult> => {
      if (!supabase) return { error: NOT_CONFIGURED_MESSAGE, needsEmailVerification: false };
      const normalizedHandle = handle.trim().replace(/^@/, '').toLowerCase();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            handle: normalizedHandle,
          },
        },
      });
      if (error) {
        return { error: error.message, needsEmailVerification: false };
      }
      const needsEmailVerification = !data.session;
      return { error: null, needsEmailVerification };
    },
    [],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/app`,
      },
    });
    return { error: error ? error.message : null };
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error: error ? error.message : null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthResult> => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (!error) {
      setIsPasswordRecovery(false);
    }
    return { error: error ? error.message : null };
  }, []);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    if (!supabase) return { error: NOT_CONFIGURED_MESSAGE };
    const { error } = await supabase.auth.signOut();
    if (!error) {
      setProfile(null);
      setProfileError(null);
    }
    return { error: error ? error.message : null };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        profileLoading,
        profileError,
        deviceFingerprint,
        cryptoError,
        isConfigured: isSupabaseConfigured,
        configError: supabaseConfigError,
        isPasswordRecovery,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        updatePassword,
        signOut,
        refreshProfile,
        setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
