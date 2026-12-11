import { useState } from 'react';

import { Banner, Body, Button, Card, Field, Heading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { isPasscodeOnly } from '@/lib/passcode';
import { looksLikeEmail } from '@/lib/signup';
import { supabase } from '@/lib/supabase';

/**
 * "Save my account" on the Me page, for people who joined without an email.
 *
 *  1. Type an email → we send a link (Supabase "confirm email change" email).
 *  2. Tap the link → the guest account becomes a normal account.
 *  3. Pick a password → they can sign in on any phone or on the web.
 *
 * Kids are asked for their grown-up's email (never their own).
 * Shows nothing once the account is saved and has a password, or when it
 * is saved with a secret passcode only (PasscodeCard covers that).
 */
export function SaveAccountCard() {
  const { session, isGuest, isKid, refresh } = useAuth();
  const user = session?.user;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const waitingForLink = isGuest && !!user?.new_email;
  const needsPassword =
    !isGuest && !isPasscodeOnly(user) && meta.started_as_guest === true && meta.has_password !== true;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'ok'; text: string } | null>(null);

  if (!user || (!isGuest && !needsPassword)) return null;

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await job();
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) });
    } finally {
      setBusy(false);
    }
  };

  const sendLink = (to: string) =>
    run(async () => {
      const { error } = await supabase.auth.updateUser({ email: to.trim() });
      if (error) throw error;
      await refresh();
      setMessage({ tone: 'info', text: `Link sent to ${to.trim()}! Open it, tap the link, then come back here.` });
    });

  const checkLink = () =>
    run(async () => {
      // A fresh login token tells us if the link was tapped.
      await supabase.auth.refreshSession();
      await refresh();
      const { data } = await supabase.auth.getUser();
      if (data.user?.is_anonymous) {
        setMessage({ tone: 'info', text: 'Not yet! Tap the link in the email first (check spam too).' });
      }
    });

  const savePassword = () =>
    run(async () => {
      const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
      if (error) throw error;
      await refresh();
      setPassword('');
      setMessage({ tone: 'ok', text: 'All saved! Sign in with your email and password on any phone. 🎉' });
    });

  if (needsPassword) {
    return (
      <Card>
        <Heading>🔒 Last step: pick a password</Heading>
        <Body soft>Your account is saved to {user.email}. Pick a password so you can sign in on another phone.</Body>
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          hint="At least 8 characters."
        />
        {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
        <Button label="Save password" onPress={savePassword} disabled={password.length < 8} loading={busy} />
      </Card>
    );
  }

  return (
    <Card>
      <Heading>💌 Or save it with an email</Heading>
      <Body soft>
        {isKid
          ? 'An email helps if you ever forget your passcode. Ask your grown-up to add their email.'
          : 'An email helps if you ever forget your passcode. Your email stays private.'}
      </Body>
      {waitingForLink ? (
        <>
          <Banner tone="info">We sent a link to {user.new_email}. Tap it, then tap the button below.</Banner>
          <Button label="I tapped the link" onPress={checkLink} loading={busy} />
          <Button label="Send the link again" variant="ghost" onPress={() => sendLink(user.new_email!)} disabled={busy} />
        </>
      ) : (
        <>
          <Field
            label={isKid ? "Grown-up's email" : 'Email'}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="name@example.com"
          />
          <Button label="Send me a link" onPress={() => sendLink(email)} disabled={!looksLikeEmail(email)} loading={busy} />
        </>
      )}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
    </Card>
  );
}
