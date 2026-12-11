import { Redirect, router } from 'expo-router';

import { Banner, Body, Button, Mochi, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { hasPasscode } from '@/lib/passcode';
import { resetDraft } from '@/lib/signup';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function WelcomeScreen() {
  const { session, profile, isKid, isGuest, settings } = useAuth();

  // Signed in but sign-up not finished: continue where they stopped.
  if (session && !profile) return <Redirect href="/about-you" />;
  if (session && profile) {
    // New guest accounts must have a passcode (their only way back in).
    if (isGuest && !hasPasscode(session.user)) return <Redirect href="/passcode" />;
    if (isKid && settings?.parent_consent === 'pending') return <Redirect href="/parent-consent" />;
    return <Redirect href="/interests" />;
  }

  return (
    <Screen>
      <Mochi size={56} />
      <Title center>Tingles</Title>
      <Body center soft>
        Share and discover slime, squishy and ASMR recipes with step-by-step videos. ✨
      </Body>
      <Body center soft>
        Joining takes 3 quick steps. No email needed!
      </Body>
      {!isSupabaseConfigured ? (
        <Banner tone="warn">Setup needed: the app is not connected to Supabase yet (see README).</Banner>
      ) : null}
      <Button
        label="Join"
        onPress={() => {
          resetDraft();
          router.push('/about-you');
        }}
      />
      <Button label="👀 Just watch" variant="secondary" onPress={() => router.push('/watch')} />
      <Body center soft>
        No account and nothing saved about you. For any age.
      </Body>
      <Button label="I have an account" variant="ghost" onPress={() => router.push('/sign-in')} />
    </Screen>
  );
}
