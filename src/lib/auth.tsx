import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { draftFromUser, saveProfile } from '@/lib/signup';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';

type AuthState = {
  /** True until the saved login session has been read from the phone. */
  loading: boolean;
  session: Session | null;
  userId: string | null;
  profile: Tables<'profiles'> | null;
  settings: Tables<'account_settings'> | null;
  interestSlugs: string[];
  isModerator: boolean;
  /** Kid accounts wait for a parent; teens can always post, comment and save. */
  canParticipate: boolean;
  isKid: boolean;
  /** Joined without an email (guest account). Can save it later on the Me page. */
  isGuest: boolean;
  /** Premium is active (paid once, lasts 3 years). */
  isPremium: boolean;
  /** Finished sign-up: has a profile name and 3+ interests. */
  isOnboarded: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Tables<'profiles'> | null>(null);
  const [settings, setSettings] = useState<Tables<'account_settings'> | null>(null);
  const [interestSlugs, setInterestSlugs] = useState<string[]>([]);
  const [isModerator, setIsModerator] = useState(false);
  const [isPremium, setIsPremium] = useState(false);

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      setSettings(null);
      setInterestSlugs([]);
      setIsModerator(false);
      setIsPremium(false);
      return;
    }
    const uid = s.user.id;
    const [p, st, i, m] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('account_settings').select('*').eq('id', uid).maybeSingle(),
      supabase.from('profile_interests').select('interest_slug').eq('profile_id', uid),
      supabase.rpc('is_moderator'),
    ]);
    let prof = p.data ?? null;
    // Account exists but the profile was not saved (app closed mid-way, or the
    // old email-confirm sign-up): finish it from the name and sticker they
    // picked during sign-up (saved with the account).
    const picked = draftFromUser(s.user);
    if (!prof && !p.error && picked.displayName && picked.avatar) {
      try {
        await saveProfile(uid, picked.displayName, picked.avatar);
        const again = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
        prof = again.data ?? null;
      } catch {
        // Leave it: the welcome screen sends them to pick a name instead.
      }
    }
    setProfile(prof);
    setSettings(st.data ?? null);
    setInterestSlugs((i.data ?? []).map((r) => r.interest_slug));
    setIsModerator(m.data === true);
    const until = st.data?.premium_expires_at;
    setIsPremium(!!until && new Date(until).getTime() > Date.now());
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await load(data.session);
      if (mounted) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Do not await Supabase calls inside this callback (it can deadlock).
      setTimeout(() => load(s), 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [load]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    await load(data.session);
  }, [load]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<AuthState>(() => {
    const isKid = settings?.account_type === 'kid';
    return {
      loading,
      session,
      userId: session?.user.id ?? null,
      profile,
      settings,
      interestSlugs,
      isModerator,
      isKid,
      isGuest: session?.user.is_anonymous === true,
      canParticipate: !!settings && (!isKid || settings.parent_consent === 'approved'),
      isPremium,
      isOnboarded: !!session && !!profile && interestSlugs.length >= 3,
      refresh,
      signOut,
    };
  }, [loading, session, profile, settings, interestSlugs, isModerator, isPremium, refresh, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
