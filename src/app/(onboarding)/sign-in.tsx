import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Body, Button, Field, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cleanPasscode, PASSCODE_LENGTH, signInWithPasscode } from '@/lib/passcode';
import { friendlyError } from '@/lib/posts';
import { supabase } from '@/lib/supabase';

/**
 * "I have an account". Default: profile name + 6-digit secret passcode
 * (works on any phone, no email). People who saved their account with an
 * email can switch to email + password.
 */
export default function SignInScreen() {
  const { refresh } = useAuth();
  const [mode, setMode] = useState<'passcode' | 'email'>('passcode');
  const [name, setName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = mode === 'passcode' ? name.trim().length >= 3 && passcode.length === PASSCODE_LENGTH : !!email && !!password;

  const signIn = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'passcode') {
        await signInWithPasscode(name, passcode);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
      }
    } catch (e) {
      setBusy(false);
      setPasscode('');
      setError(friendlyError(e));
      return;
    }
    await refresh();
    setBusy(false);
    // If sign-up is finished the app opens; otherwise welcome sends them to the next step.
    router.replace('/welcome');
  };

  const switchMode = (next: 'passcode' | 'email') => {
    setMode(next);
    setError(null);
  };

  return (
    <Screen>
      <Title>Welcome back! 🫧</Title>
      {mode === 'passcode' ? (
        <>
          <Body soft>Type your profile name and your secret passcode.</Body>
          <Field
            label="Profile name"
            value={name}
            onChangeText={setName}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            placeholder="GlitterPanda42"
            maxLength={25}
          />
          <Field
            label="Secret passcode"
            value={passcode}
            onChangeText={(t) => setPasscode(cleanPasscode(t))}
            secureTextEntry
            keyboardType="number-pad"
            autoComplete="current-password"
            maxLength={PASSCODE_LENGTH}
            placeholder="6 numbers"
            returnKeyType="done"
            onSubmitEditing={signIn}
          />
        </>
      ) : (
        <>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            returnKeyType="done"
            onSubmitEditing={signIn}
          />
        </>
      )}
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button label="Sign in" onPress={signIn} disabled={!ready} loading={busy} />
      {mode === 'passcode' ? (
        <Button label="I saved my account with an email" variant="ghost" onPress={() => switchMode('email')} />
      ) : (
        <Button label="Use my profile name + passcode" variant="ghost" onPress={() => switchMode('passcode')} />
      )}
      {mode === 'passcode' ? (
        <Body soft center>
          Forgot your passcode? If you also saved an email, sign in with it and pick a new passcode on the Me page.
        </Body>
      ) : null}
    </Screen>
  );
}
