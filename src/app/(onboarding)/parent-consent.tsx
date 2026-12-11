import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Banner, Body, Button, Card, Mochi, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/**
 * Kid accounts (10-12). The email used at sign-up belongs to a grown-up and is
 * saved as the consent contact. Until the grown-up says yes, the kid can look
 * around but cannot post, comment, react or save.
 */
export default function ParentConsentScreen() {
  const { session, settings, refresh } = useAuth();
  const [sent, setSent] = useState(false);

  useEffect(() => {
    supabase.rpc('request_parent_consent').then(({ error }) => setSent(!error));
  }, []);

  const approved = settings?.parent_consent === 'approved';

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
      ) : sent ? (
        <Banner tone="info">Request saved. Waiting for your grown-up…</Banner>
      ) : null}
      <Button label="Check again" variant="secondary" onPress={refresh} />
      <Button label="Continue" onPress={() => router.replace('/interests')} />
    </Screen>
  );
}
