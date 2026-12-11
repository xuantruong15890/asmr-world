import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';

import { Banner, Body, Button, Card, Heading, Loading, Mochi, Screen, Title } from '@/components/ui';
import { callFunction } from '@/lib/functions';

const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;

type ConsentView = { childName: string | null; status: 'pending' | 'approved' | 'revoked' | 'not_needed'; expiresAt: string };

/**
 * The page a grown-up opens from the consent email (works on the web and in
 * the app, no sign-in needed: the private link is the key). They can say
 * yes, say not yet, or delete the child's account.
 */
export default function GrownUpScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [info, setInfo] = useState<ConsentView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setInfo(await callFunction<ConsentView>('parent-consent', { action: 'view', token }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const answer = await callFunction<{ deleted?: boolean }>('parent-consent', { ...body, token });
      if (answer.deleted) setDeleted(true);
      else await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const shownError = token ? error : 'This link is not complete. Please open it again from the email.';
  const name = info?.childName ? `@${info.childName}` : 'your child';

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'For grown-ups' }} />
      <Screen>
        <Mochi />
        <Title center>Hello, grown-up! 👋</Title>
        {shownError ? <Banner tone="error">{shownError}</Banner> : null}

        {deleted ? (
          <Banner tone="ok">The account and everything in it has been deleted.</Banner>
        ) : !info ? (
          shownError ? null : <Loading />
        ) : (
          <>
            <Card>
              <Heading>{name} wants to join ASMR World</Heading>
              <Body>
                ASMR World is a place to share slime, squishy and ASMR craft recipes. With your OK, {name} can post
                recipes, videos and photos, react, save to boards, and comment using friendly preset phrases.
              </Body>
              <Body>
                For kids under 13: a person checks every post and comment before others see it. There are no private
                messages, no location, no real names and no ads.
              </Body>
              <Body soft>Without your OK, {name} can only watch and explore.</Body>
            </Card>

            {info.status === 'approved' ? (
              <Banner tone="ok">You said yes. Thank you! You can change your mind below.</Banner>
            ) : info.status === 'revoked' ? (
              <Banner tone="warn">You said not yet. {name} can only watch and explore.</Banner>
            ) : null}

            {info.status !== 'approved' ? (
              <Button label={`Yes, ${name} can post`} onPress={() => act({ action: 'decide', approve: true })} loading={busy} />
            ) : null}
            {info.status !== 'revoked' ? (
              <Button
                label={info.status === 'approved' ? 'Turn off posting' : 'Not yet'}
                variant="secondary"
                onPress={() => act({ action: 'decide', approve: false })}
                disabled={busy}
              />
            ) : null}

            {!confirmDelete ? (
              <Button label="Delete this account" variant="ghost" onPress={() => setConfirmDelete(true)} disabled={busy} />
            ) : (
              <>
                <Banner tone="warn">This deletes the account, its posts, comments and boards for good.</Banner>
                <Button label="Yes, delete it" variant="danger" onPress={() => act({ action: 'delete' })} loading={busy} />
                <Button label="Cancel" variant="secondary" onPress={() => setConfirmDelete(false)} disabled={busy} />
              </>
            )}

            <Body soft center>
              This link works until {new Date(info.expiresAt).toLocaleDateString()}.
            </Body>
            {PRIVACY_URL ? (
              <Button label="Read our privacy policy" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} />
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}
