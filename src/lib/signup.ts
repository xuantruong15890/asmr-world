import type { User } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { MIN_INTERESTS, SUGGESTED_INTERESTS } from '@/constants/interests';
import { AVATAR_COLORS, AVATAR_STICKERS, NAME_WORDS_A, NAME_WORDS_B } from '@/constants/profile';
import { passcodeProblem, savePasscode } from '@/lib/passcode';
import { supabase } from '@/lib/supabase';
import type { Enums } from '@/types/database';

/**
 * Everything the sign-up screens collect before the account exists.
 * It lives in memory while they tap through, then is sent with the guest
 * sign-in (as user metadata), so the app can always finish the profile.
 */
export type SignupDraft = {
  birthYear: number | null;
  /** Kids 10-12 only: the grown-up's email (never sent as user metadata). */
  parentEmail: string;
  /** The 6-digit secret passcode for signing back in. Kept only in memory,
   *  never sent as user metadata (the server keeps only a bcrypt hash). */
  passcode: string;
  displayName: string;
  avatar: { color: string; sticker: string };
  interests: string[];
  watchingStyle: Enums<'watching_style'>;
};

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** A safe made-up name like GlitterPanda42. Never a real name. */
export const randomName = () => `${pick(NAME_WORDS_A)}${pick(NAME_WORDS_B)}${10 + Math.floor(Math.random() * 90)}`;
export const randomAvatar = () => ({ color: pick(AVATAR_COLORS).value as string, sticker: pick(AVATAR_STICKERS) as string });

const freshDraft = (): SignupDraft => ({
  birthYear: null,
  parentEmail: '',
  passcode: '',
  displayName: randomName(),
  avatar: randomAvatar(),
  interests: [...SUGGESTED_INTERESTS],
  watchingStyle: 'step_by_step',
});

let draft = freshDraft();
const listeners = new Set<() => void>();

export function updateDraft(change: Partial<SignupDraft>) {
  draft = { ...draft, ...change };
  listeners.forEach((l) => l());
}

export function useSignupDraft() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => draft,
    () => draft
  );
}

/** Same rule as the server: birth year only, so round age down. */
export const ageFromYear = (year: number) => new Date().getFullYear() - year - 1;
export const isKidYear = (year: number) => ageFromYear(year) < 13;

/** What we attach to the sign-up. The server reads birth_year for the age check. */
export function draftToMetadata(d: SignupDraft) {
  return {
    birth_year: d.birthYear,
    display_name: d.displayName,
    avatar: d.avatar,
    interests: d.interests,
    watching_style: d.watchingStyle,
    // Lets the Me page ask "pick a password" after they save the account.
    started_as_guest: true,
  };
}

/** Reads back what was attached at sign-up, if anything. */
export function draftFromUser(user: User | null | undefined): Partial<SignupDraft> {
  const m = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const out: Partial<SignupDraft> = {};
  if (typeof m.display_name === 'string') out.displayName = m.display_name;
  if (m.avatar && typeof m.avatar === 'object') out.avatar = m.avatar as SignupDraft['avatar'];
  if (Array.isArray(m.interests)) out.interests = m.interests.filter((s): s is string => typeof s === 'string');
  if (m.watching_style === 'quick' || m.watching_style === 'step_by_step') out.watchingStyle = m.watching_style;
  return out;
}

const isDuplicateName = (e: { code?: string; message?: string }) =>
  e.code === '23505' && /display_name/.test(e.message ?? '');

/**
 * Creates the public profile if it does not exist yet. Safe to call twice.
 * If the made-up name is already taken, tries a new number automatically.
 */
export async function saveProfile(userId: string, name: string, avatar: SignupDraft['avatar']): Promise<void> {
  let displayName = name;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { error } = await supabase
      .from('profiles')
      .upsert({ id: userId, display_name: displayName, avatar }, { onConflict: 'id', ignoreDuplicates: true });
    if (!error) return;
    if (!isDuplicateName(error)) throw error;
    displayName = `${name.replace(/\d+$/, '').slice(0, 20)}${10 + Math.floor(Math.random() * 990)}`;
  }
  throw new Error('That name is taken. Tap 🎲 for a new one.');
}

/** Saves interests (3+) and watching style. After this the app opens. */
export async function saveInterests(userId: string, interests: string[], style: Enums<'watching_style'>) {
  if (interests.length < MIN_INTERESTS) throw new Error(`Pick ${MIN_INTERESTS} or more.`);
  // Add the picks, then drop old ones. Safe to run twice at the same time.
  const ins = await supabase
    .from('profile_interests')
    .upsert(
      interests.map((interest_slug) => ({ profile_id: userId, interest_slug })),
      { onConflict: 'profile_id,interest_slug', ignoreDuplicates: true }
    );
  if (ins.error) throw ins.error;
  const del = await supabase
    .from('profile_interests')
    .delete()
    .eq('profile_id', userId)
    .not('interest_slug', 'in', `(${interests.map((s) => `"${s}"`).join(',')})`);
  if (del.error) throw del.error;
  await supabase.from('account_settings').update({ watching_style: style }).eq('id', userId);
}

export const looksLikeEmail = (email: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

/**
 * The guest account from an earlier try on this phone that stopped half-way
 * (for example no internet while saving the passcode), if it was made with
 * the same birth year. Reusing it means tapping again never makes a second
 * account.
 */
async function unfinishedGuest(birthYear: number): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  if (user.is_anonymous && user.user_metadata?.birth_year === birthYear) return user.id;
  // Something else (or a different birth year): start clean.
  await supabase.auth.signOut();
  return null;
}

/**
 * Creates the account with no email or password (a Supabase guest account),
 * saves the secret passcode (so they can sign back in with profile name +
 * passcode on any phone) and everything picked on the sign-up screens.
 *
 * Teens: the feed opens right after. Kids (10-12): the grown-up's email is
 * saved as the consent contact (server-only) and "Ask a grown-up" opens.
 */
export async function startAsGuest(d: SignupDraft): Promise<{ isKid: boolean }> {
  if (!d.birthYear) throw new Error('Please pick your birth year first.');
  const isKid = isKidYear(d.birthYear);
  if (isKid && !looksLikeEmail(d.parentEmail)) throw new Error("Please type your grown-up's email.");
  const problem = passcodeProblem(d.passcode);
  if (problem) throw new Error(problem);

  let uid = await unfinishedGuest(d.birthYear);
  if (!uid) {
    const { data, error } = await supabase.auth.signInAnonymously({
      // The server reads birth_year to decide kid or teen (and refuses under 10).
      options: { data: draftToMetadata(d) },
    });
    if (error) throw error;
    uid = data.user?.id ?? null;
  }
  if (!uid) throw new Error('Could not start. Please try again.');

  await saveProfile(uid, d.displayName, d.avatar);
  // Before anything else, so the app never opens without a passcode.
  await savePasscode(d.passcode);
  if (isKid) {
    const { error: consentError } = await supabase.rpc('request_parent_consent', {
      p_parent_email: d.parentEmail.trim(),
    });
    if (consentError) throw consentError;
    // Interests are saved after "Ask a grown-up" (automatically, from metadata).
    return { isKid };
  }
  await saveInterests(uid, d.interests, d.watchingStyle);
  return { isKid };
}

/** Start over (used when someone goes back to the welcome screen). */
export function resetDraft() {
  draft = freshDraft();
  listeners.forEach((l) => l());
}
