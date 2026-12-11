import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';

import { Banner, Body, Button, Card, Heading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';

const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;
const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL;

/**
 * "My account" on the Me page: email the grown-up again (kids), privacy
 * policy and terms links, and deleting the account (required by Apple and
 * Google). Deleting asks twice, then removes everything for good.
 */
export function AccountCard() {
  const { isKid, settings, signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const emailGrownUp = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { error } = await supabase.rpc('request_parent_consent');
      if (error) throw error;
      await callFunction('parent-consent', { action: 'send' });
      setMessage({ tone: 'info', text: 'Email sent to your grown-up! 💌' });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not send the email.' });
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await callFunction('delete-account', {});
      await signOut();
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not delete the account.' });
      setBusy(false);
    }
  };

  const needsGrownUp = isKid && settings?.parent_consent !== 'approved';

  return (
    <Card>
      <Heading>My account</Heading>
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

      {needsGrownUp ? <Button label="💌 Email my grown-up again" variant="secondary" onPress={emailGrownUp} loading={busy} /> : null}

      {PRIVACY_URL ? (
        <Button label="Privacy policy" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} />
      ) : null}
      {TERMS_URL ? <Button label="Terms of use" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} /> : null}

      {!confirming ? (
        <Button label="Delete my account" variant="ghost" onPress={() => setConfirming(true)} />
      ) : (
        <>
          <Banner tone="warn">
            This deletes your profile, all your pins, comments and boards for good. It cannot be undone.
            {isKid ? ' Ask your grown-up first.' : ''}
            {settings?.premium_expires_at ? ' Premium time left is not refunded by ASMR World.' : ''}
          </Banner>
          <Button label="Yes, delete everything" variant="danger" onPress={deleteAccount} loading={busy} />
          <Button label="No, keep my account" variant="secondary" onPress={() => setConfirming(false)} disabled={busy} />
        </>
      )}
      <Body soft>Questions? Ask a grown-up to email us.</Body>
    </Card>
  );
}
