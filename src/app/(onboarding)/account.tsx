import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Banner, Body, Button, Field, ProgressDots, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { draftToMetadata, isKidYear, saveInterests, saveProfile, useSignupDraft } from '@/lib/signup';
import { supabase } from '@/lib/supabase';

/**
 * Sign-up step 3 of 3: just email + password. Everything picked on steps 1-2
 * is saved in the same tap, then the feed opens. Kids (10-12) use a grown-up's
 * email and go to "Ask a grown-up" first.
 */
export default function AccountScreen() {
  const { refresh } = useAuth();
  const draft = useSignupDraft();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  // Opened directly (for example after a page reload on web): start at step 1.
  if (!draft.birthYear) return <Redirect href="/about-you" />;
  const isKid = isKidYear(draft.birthYear);

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 8;

  const signUp = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        // The server reads birth_year to decide kid or teen (and refuses under 10).
        // The rest lets us finish the profile later if email confirmation is on.
        options: { data: draftToMetadata(draft) },
      });
      if (err) throw err;
      if (!data.session || !data.user) {
        // Email confirmation is on in Supabase: they must tap the link first.
        setCheckEmail(true);
        return;
      }
      const uid = data.user.id;
      await saveProfile(uid, draft.displayName, draft.avatar);
      if (isKid) {
        // Interests are saved after "Ask a grown-up" (automatically).
        await refresh();
        router.replace('/parent-consent');
        return;
      }
      await saveInterests(uid, draft.interests, draft.watchingStyle);
      await refresh(); // the feed opens automatically now
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (checkEmail) {
    return (
      <Screen>
        <Title>Check your email 💌</Title>
        <Body>
          We sent a link to {email}. Tap it, then come back and sign in. Your name and picks are saved.
          {isKid ? ' Ask your grown-up to help!' : ''}
        </Body>
        <Button label="Go to sign in" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ProgressDots step={3} total={3} />
      <Title>{isKid ? 'Ask a grown-up to help' : 'Last step! Save your account'}</Title>
      <Body soft>
        {isKid
          ? "Use your parent's or guardian's email. We'll ask them to say yes before you can post, comment or save. You can watch right away."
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
        returnKeyType="next"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        hint="At least 8 characters."
        returnKeyType="done"
        onSubmitEditing={() => valid && !busy && signUp()}
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button label={isKid ? 'Create account' : 'Create account & start ✨'} onPress={signUp} disabled={!valid} loading={busy} />
    </Screen>
  );
}
