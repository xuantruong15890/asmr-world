// Sign in with profile name + secret passcode (no email needed).
//
//  action "set"    (signed-in)  Saves or changes the account's 6-digit
//                               passcode. Only a bcrypt hash is stored.
//  action "login"  (anyone)     Profile name + passcode. If they match,
//                               answers with a one-time login token that the
//                               app swaps for a normal Supabase session
//                               (supabase.auth.verifyOtp, type "magiclink").
//
// Why this design (and not "passcode = Supabase password"):
//  * Supabase only limits wrong passwords per network address, not per
//    account, so a short passcode could be guessed from many addresses.
//    Here every wrong try is counted per profile name AND per address, with
//    lockouts (see migration 20261218000000_passcode_login.sql).
//  * Unknown names and wrong passcodes get the exact same answer (and take
//    the same time), so nobody can find out which names have a passcode.
//  * The passcode is never stored or logged: only a bcrypt hash is kept,
//    and this file never prints the request body.
//  * Supabase sessions need an email behind the scenes. Guest accounts get
//    a hidden placeholder <user id>@passcode.tingles.invalid when they pick
//    a passcode (".invalid" can never receive mail). No email is ever sent:
//    generateLink only makes the token.
//
// Needs no extra secrets (uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY,
// which Supabase sets for every function).
// Deploy: npx supabase functions deploy passcode-login --no-verify-jwt
// (the function checks the login itself, which also works with the new
// publishable keys).

import bcrypt from 'npm:bcryptjs@2.4.3';

import { corsHeaders, fail, json, requireEnv } from '../_shared/http.ts';
import { adminClient, callerId } from '../_shared/supabase.ts';

export const PASSCODE_EMAIL_DOMAIN = 'passcode.tingles.invalid';
const BCRYPT_COST = 10;
// The same answer for every miss (unknown name, wrong passcode, or a name
// with no passcode yet), so it never shows which names exist.
const NO_MATCH =
  'Check your name and passcode. Never set a passcode? Sign in on the phone where you joined and add one under Me.';
// Compared against when the name is unknown, so the answer takes the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-passcode', BCRYPT_COST);

type Body = { action?: string; name?: unknown; passcode?: unknown };

/** Same rules as the app (src/lib/passcode.ts). Returns a problem, or null. */
export function passcodeProblem(code: string): string | null {
  if (!/^\d{6}$/.test(code)) return 'Your passcode needs exactly 6 numbers.';
  if (/^(\d)\1{5}$/.test(code)) return 'Too easy to guess! Try numbers that are not all the same.';
  const digits = [...code].map(Number);
  const steps = digits.slice(1).map((d, i) => (d - digits[i] + 10) % 10);
  if (steps.every((s) => s === 1) || steps.every((s) => s === 9)) return 'Too easy to guess! Try numbers not in a row.';
  if (/^(\d\d)\1\1$/.test(code) || /^(\d\d\d)\1$/.test(code)) return 'Too easy to guess! Try numbers that do not repeat.';
  return null;
}

/** Profile names: 3-24 letters, numbers or _ (same as the database rule). */
const validName = (name: string) => /^[A-Za-z0-9_]{3,24}$/.test(name);

async function hmac(text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(requireEnv('SUPABASE_SERVICE_ROLE_KEY')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The caller's network address, kept only as a keyed hash. */
async function ipKey(req: Request): Promise<string | null> {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || '';
  return ip ? `ip:${await hmac(ip)}` : null;
}

function waitMessage(until: string): string {
  const minutes = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
  const when = minutes >= 90 ? `${Math.ceil(minutes / 60)} hours` : `${minutes} minute${minutes === 1 ? '' : 's'}`;
  return `Too many wrong tries. Please wait ${when} and try again, or ask a grown-up for help.`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Use POST', 405);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return fail('Something went wrong. Please try again.');
  }

  try {
    const admin = adminClient();

    // ----- Save or change my passcode (signed in) -----
    if (body.action === 'set') {
      const userId = await callerId(req, admin);
      if (!userId) return fail('Please sign in again.', 401);
      const passcode = typeof body.passcode === 'string' ? body.passcode : '';
      const problem = passcodeProblem(passcode);
      if (problem) return fail(problem);

      const { data: profile } = await admin.from('profiles').select('display_name').eq('id', userId).maybeSingle();
      if (!profile) return fail('Please finish signing up first.');

      const { data: userData, error: userError } = await admin.auth.admin.getUserById(userId);
      if (userError || !userData.user) throw userError ?? new Error('user not found');
      const user = userData.user;

      const hash = await bcrypt.hash(passcode, BCRYPT_COST);
      const { error: saveError } = await admin
        .from('passcode_logins')
        .upsert({ user_id: userId, passcode_hash: hash, updated_at: new Date().toISOString() });
      if (saveError) throw saveError;

      // Guests have no email: give them the hidden placeholder so Supabase
      // can sign them in. Accounts with a real email keep it.
      const update: { app_metadata: Record<string, unknown>; email?: string; email_confirm?: boolean } = {
        app_metadata: { ...(user.app_metadata ?? {}), has_passcode: true },
      };
      if (!user.email) {
        update.email = `${userId}@${PASSCODE_EMAIL_DOMAIN}`;
        update.email_confirm = true;
      }
      const { error: updateError } = await admin.auth.admin.updateUserById(userId, update);
      if (updateError) throw updateError;

      return json({ saved: true, profileName: profile.display_name });
    }

    // ----- Sign in with profile name + passcode -----
    if (body.action === 'login') {
      const name = typeof body.name === 'string' ? body.name.trim().replace(/^@/, '') : '';
      const passcode = typeof body.passcode === 'string' ? body.passcode : '';
      if (!validName(name) || !/^\d{6}$/.test(passcode)) return fail(NO_MATCH, 401);

      const nameKey = `name:${name.toLowerCase()}`;
      const addressKey = await ipKey(req);
      const keys = addressKey ? [nameKey, addressKey] : [nameKey];

      const { data: lockedUntil, error: lockError } = await admin.rpc('passcode_locked_until', { p_keys: keys });
      if (lockError) throw lockError;
      if (lockedUntil) return fail(waitMessage(lockedUntil as string), 429);

      // Look up the account. Every miss below gives the same answer.
      const { data: profile } = await admin
        .from('profiles')
        .select('id')
        .ilike('display_name', name.replace(/_/g, '\\_'))
        .maybeSingle();
      const { data: stored } = profile
        ? await admin.from('passcode_logins').select('passcode_hash').eq('user_id', profile.id).maybeSingle()
        : { data: null };

      const ok = await bcrypt.compare(passcode, stored?.passcode_hash ?? DUMMY_HASH);
      if (!ok || !profile || !stored) {
        const { error } = await admin.rpc('passcode_record_failure', { p_name_key: nameKey, p_ip_key: addressKey });
        if (error) throw error;
        return fail(NO_MATCH, 401);
      }

      await admin.rpc('passcode_clear_failures', { p_name_key: nameKey });

      const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
      if (userError || !userData.user?.email) throw userError ?? new Error('account has no login email');
      // Makes a one-time token. No email is sent.
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email: userData.user.email,
      });
      if (linkError || !link.properties?.hashed_token) throw linkError ?? new Error('no token');

      return json({ tokenHash: link.properties.hashed_token });
    }

    return fail('Unknown action');
  } catch (e) {
    // Never log the request body (it holds the passcode).
    console.error('passcode-login failed', e instanceof Error ? e.message : 'unknown error');
    return fail('Something went wrong. Please try again.', 500);
  }
});
