// Parent consent for kid accounts (ages 10-12).
//
//  action "send"    (signed-in kid)   Emails the grown-up a private link.
//  action "view"    (link token)      What the grown-up sees on the link page.
//  action "decide"  (link token)      Grown-up says yes or no. They can change
//                                     their answer while the link is valid.
//  action "delete"  (link token)      Grown-up deletes the child's account.
//
// The link opens the app's /grown-up page (on the web or in the app), which
// calls this function. Only a SHA-256 hash of each link is stored.
//
// This is the "email a grown-up" method. Depending on the launch countries,
// the law may ask for a stronger check (see the launch plan). A consent
// provider such as k-ID or PRIVO can replace "send" and call
// record_parent_decision from its own webhook instead.
//
// Secrets (npx supabase secrets set NAME=value):
//   RESEND_API_KEY      API key from resend.com (email sending)
//   CONSENT_EMAIL_FROM  e.g. "ASMR World <grown-ups@your-domain.com>"
//   PARENT_PAGE_URL     e.g. https://your-domain.com/grown-up
// Deploy: npx supabase functions deploy parent-consent --no-verify-jwt

import { corsHeaders, fail, json, requireEnv } from '../_shared/http.ts';
import { adminClient, callerId, deleteUserCompletely } from '../_shared/supabase.ts';

const LINK_DAYS = 7;
const MAX_EMAILS_PER_DAY = 5;
const MIN_MINUTES_BETWEEN_EMAILS = 2;

type Body = { action?: string; token?: string; approve?: boolean };

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

async function sendEmail(to: string, childName: string, link: string) {
  const name = escapeHtml(childName);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${requireEnv('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: requireEnv('CONSENT_EMAIL_FROM'),
      to: [to],
      subject: 'Your child asked to join ASMR World',
      text:
        `Hello,\n\nA child (profile name: ${childName}) signed up for ASMR World with this email address and asked for your permission to post slime and squishy recipes and to comment.\n\n` +
        `Open this link to say yes or no, or to delete the account. It works for ${LINK_DAYS} days:\n${link}\n\n` +
        `If you don't know about this, you can ignore this email. The account cannot post or comment without your OK.\n\nASMR World`,
      html:
        `<p>Hello,</p><p>A child (profile name: <b>${name}</b>) signed up for ASMR World with this email address and asked for your permission to post slime and squishy recipes and to comment.</p>` +
        `<p><a href="${escapeHtml(link)}">Say yes or no, or delete the account</a> (the link works for ${LINK_DAYS} days).</p>` +
        `<p>If you don't know about this, you can ignore this email. The account cannot post or comment without your OK.</p><p>ASMR World</p>`,
    }),
  });
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${await res.text()}`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Use POST', 405);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }

  try {
    const admin = adminClient();

    // ----- Kid asks for the email to be sent -----
    if (body.action === 'send') {
      const childId = await callerId(req, admin);
      if (!childId) return fail('Please sign in again.', 401);

      const { data: settings } = await admin
        .from('account_settings')
        .select('account_type, parent_consent')
        .eq('id', childId)
        .maybeSingle();
      if (!settings || settings.account_type !== 'kid') return json({ status: 'not_needed' });
      if (settings.parent_consent === 'approved') return json({ status: 'approved' });

      const { data: consent } = await admin
        .from('parental_consents')
        .select('parent_email')
        .eq('child_id', childId)
        .maybeSingle();
      if (!consent?.parent_email) return fail('No grown-up email saved yet.');

      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data: recent } = await admin
        .from('parent_consent_links')
        .select('created_at')
        .eq('child_id', childId)
        .gte('created_at', since)
        .order('created_at', { ascending: false });
      if ((recent?.length ?? 0) >= MAX_EMAILS_PER_DAY) {
        return fail('We already sent a few emails today. Please ask your grown-up to check their inbox and spam folder.', 429);
      }
      const last = recent?.[0]?.created_at;
      if (last && Date.now() - new Date(last).getTime() < MIN_MINUTES_BETWEEN_EMAILS * 60 * 1000) {
        return fail('Email just sent! Please wait a couple of minutes before sending another.', 429);
      }

      const { data: profile } = await admin.from('profiles').select('display_name').eq('id', childId).maybeSingle();
      const token = randomToken();
      const { error: insertError } = await admin.from('parent_consent_links').insert({
        child_id: childId,
        token_hash: await sha256(token),
        expires_at: new Date(Date.now() + LINK_DAYS * 24 * 3600 * 1000).toISOString(),
      });
      if (insertError) throw insertError;

      const link = `${requireEnv('PARENT_PAGE_URL')}?token=${encodeURIComponent(token)}`;
      await sendEmail(consent.parent_email, profile?.display_name ?? 'a new member', link);
      return json({ status: settings.parent_consent, sent: true });
    }

    // ----- Grown-up's link page -----
    if (!body.token) return fail('This link is not complete. Please open it again from the email.');
    const { data: linkRow } = await admin
      .from('parent_consent_links')
      .select('id, child_id, expires_at')
      .eq('token_hash', await sha256(body.token))
      .maybeSingle();
    if (!linkRow) return fail('This link is not valid. It may have been used to delete the account.', 404);
    if (new Date(linkRow.expires_at).getTime() < Date.now()) {
      return fail('This link has expired. Ask your child to send a new one from the app, or email us.', 410);
    }

    if (body.action === 'view') {
      const [{ data: profile }, { data: settings }] = await Promise.all([
        admin.from('profiles').select('display_name').eq('id', linkRow.child_id).maybeSingle(),
        admin.from('account_settings').select('parent_consent').eq('id', linkRow.child_id).maybeSingle(),
      ]);
      return json({
        childName: profile?.display_name ?? null,
        status: settings?.parent_consent ?? 'pending',
        expiresAt: linkRow.expires_at,
      });
    }

    if (body.action === 'decide') {
      const approve = body.approve === true;
      const { error } = await admin.rpc('record_parent_decision', {
        p_child_id: linkRow.child_id,
        p_approve: approve,
        p_method: 'email_link',
      });
      if (error) throw error;
      await admin
        .from('parent_consent_links')
        .update({ decided_at: new Date().toISOString(), decision: approve ? 'approved' : 'revoked' })
        .eq('id', linkRow.id);
      return json({ status: approve ? 'approved' : 'revoked' });
    }

    if (body.action === 'delete') {
      await deleteUserCompletely(admin, linkRow.child_id);
      return json({ deleted: true });
    }

    return fail('Unknown action');
  } catch (e) {
    console.error('parent-consent failed', e);
    return fail('Something went wrong. Please try again in a minute.', 500);
  }
});
