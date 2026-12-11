import type { User } from '@supabase/supabase-js';

import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';

/**
 * Sign in with profile name + a 6-digit secret passcode (no email).
 * The server side is supabase/functions/passcode-login.
 */

export const PASSCODE_LENGTH = 6;
/** Guest accounts that pick a passcode get this hidden placeholder email. */
const PASSCODE_EMAIL_DOMAIN = '@passcode.tingles.invalid';

/** Same rules as the server. Returns a problem to show, or null if fine. */
export function passcodeProblem(code: string): string | null {
  if (!/^\d{6}$/.test(code)) return 'Your passcode needs exactly 6 numbers.';
  if (/^(\d)\1{5}$/.test(code)) return 'Too easy to guess! Try numbers that are not all the same.';
  const digits = [...code].map(Number);
  const steps = digits.slice(1).map((d, i) => (d - digits[i] + 10) % 10);
  if (steps.every((s) => s === 1) || steps.every((s) => s === 9)) return 'Too easy to guess! Try numbers not in a row.';
  if (/^(\d\d)\1\1$/.test(code) || /^(\d\d\d)\1$/.test(code)) return 'Too easy to guess! Try numbers that do not repeat.';
  return null;
}

/** Keeps only numbers, at most 6 (for the passcode boxes). */
export const cleanPasscode = (text: string) => text.replace(/\D/g, '').slice(0, PASSCODE_LENGTH);

/** The account has a secret passcode. */
export const hasPasscode = (user: User | null | undefined) => user?.app_metadata?.has_passcode === true;

/** Saved only with a passcode (the email is the hidden placeholder). */
export const isPasscodeOnly = (user: User | null | undefined) => !!user?.email?.endsWith(PASSCODE_EMAIL_DOMAIN);

/** Saves or changes the passcode for the signed-in account. */
export async function savePasscode(passcode: string): Promise<void> {
  const problem = passcodeProblem(passcode);
  if (problem) throw new Error(problem);
  await callFunction('passcode-login', { action: 'set', passcode });
  // Get a fresh login token so the app sees the saved account.
  const { error } = await supabase.auth.refreshSession();
  if (error) throw error;
}

/** Signs in on any phone with profile name + passcode. */
export async function signInWithPasscode(name: string, passcode: string): Promise<void> {
  const { tokenHash } = await callFunction<{ tokenHash: string }>('passcode-login', {
    action: 'login',
    name: name.trim().replace(/^@/, ''),
    passcode,
  });
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  if (error) throw error;
}
