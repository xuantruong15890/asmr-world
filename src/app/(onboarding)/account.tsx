import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Banner, Body, Button, Field, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { supabase } from '@/lib/supabase';

export default function AccountScreen() {
  const { birthYear } = useLocalSearchParams<{ birthYear: string }>();
  const { refresh } = useAuth();
  const year = Number(birthYear);
  const isKid = new Date().getFullYear() - year - 1 < 13;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 8;

  const signUp = async () => {
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // The server reads birth_year to decide kid or teen account.
      options: { data: { birth_year: year } },
    });
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    if (!data.session) {
      // Email confirmation is on in Supabase: they must tap the link first.
      setCheckEmail(true);
      return;
    }
    await refresh();
    router.replace('/profile-name');
  };

  if (checkEmail) {
    return (
      <Screen>
        <Title>Check your email 💌</Title>
        <Body>
          We sent a link to {email}. Tap it, then come back and sign in.
          {isKid ? ' Ask your grown-up to help!' : ''}
        </Body>
        <Button label="Go to sign in" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{isKid ? 'Ask a grown-up to help' : 'Make your account'}</Title>
      <Body soft>
        {isKid
          ? "Use your parent's or guardian's email. We'll ask them to say yes before you can post, comment or save."
          : 'Your email stays private. Nobody else can see it.'}
      </Body>
      <Field
        label={isKid ? "Grown-up's email" : 'Email'}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        placeholder="name@example.com"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        hint="At least 8 characters."
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button label="Create account" onPress={signUp} disabled={!valid} loading={busy} />
    </Screen>
  );
}
