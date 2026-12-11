import { Redirect, router } from 'expo-router';

import { Banner, Body, Button, Mochi, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function WelcomeScreen() {
  const { session, profile, isKid, settings } = useAuth();

  // Signed in but sign-up not finished: continue where they stopped.
  if (session && !profile) return <Redirect href="/profile-name" />;
  if (session && profile) {
    if (isKid && settings?.parent_consent === 'pending') return <Redirect href="/parent-consent" />;
    return <Redirect href="/interests" />;
  }

  return (
    <Screen>
      <Mochi size={56} />
      <Title center>ASMR World</Title>
      <Body center soft>
        Share and discover slime, squishy and ASMR recipes with step-by-step videos. ✨
      </Body>
      {!isSupabaseConfigured ? (
        <Banner tone="warn">Setup needed: the app is not connected to Supabase yet (see README).</Banner>
      ) : null}
      <Button label="I'm new here" onPress={() => router.push('/age-gate')} />
      <Button label="I have an account" variant="secondary" onPress={() => router.push('/sign-in')} />
    </Screen>
  );
}
