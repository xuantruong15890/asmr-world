import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { Banner, Body, Button, Card, Mochi, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';

/**
 * Kid accounts (10-12). The email used at sign-up belongs to a grown-up and is
 * saved as the consent contact. We email them a link (parent-consent Edge
 * Function). Until the grown-up says yes, the kid can look around but cannot
 * post, comment, react or save.
 */
export default function ParentConsentScreen() {
  const { session, settings, refresh } = useAuth();
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  const send = useCallback(async () => {
    try {
      setSending(true);
      const { error } = await supabase.rpc('request_parent_consent');
      if (error) throw error;
      await callFunction('parent-consent', { action: 'send' });
      setMessage({ tone: 'info', text: 'Email sent! Ask your grown-up to open it (check spam too).' });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not send the email.' });
    } finally {
      setSending(false);
    }
  }, []);

  // Send the first email automatically, once, when the screen opens.
  const sentOnce = useRef(false);
  const pending = settings?.parent_consent === 'pending';
  useFocusEffect(
    useCallback(() => {
      if (pending && !sentOnce.current) {
        sentOnce.current = true;
        send();
      }
    }, [pending, send])
  );

  const approved = settings?.parent_consent === 'approved';
  const declined = settings?.parent_consent === 'revoked';

  return (
    <Screen>
      <Mochi />
      <Title center>Ask a grown-up</Title>
      <Card>
        <Body>
          We&apos;ll ask the grown-up at <Body>{session?.user.email ?? 'your email'}</Body> to say yes.
        </Body>
        <Body soft>
          While you wait you can watch and explore. Posting, comments, reactions and saving unlock once they approve.
        </Body>
      </Card>
      {approved ? (
        <Banner tone="ok">Your grown-up said yes! 🎉</Banner>
      ) : declined ? (
        <Banner tone="warn">Your grown-up said not yet. You can still watch and explore.</Banner>
      ) : message ? (
        <Banner tone={message.tone}>{message.text}</Banner>
      ) : null}
      <Button label="Check again" variant="secondary" onPress={refresh} />
      {!approved ? <Button label="Send the email again" variant="ghost" onPress={send} loading={sending} /> : null}
      <Button label="Continue" onPress={() => router.replace('/interests')} />
    </Screen>
  );
}
