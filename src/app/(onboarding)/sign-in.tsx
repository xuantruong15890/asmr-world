import { router } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Field, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { supabase } from '@/lib/supabase';

export default function SignInScreen() {
  const { refresh } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setBusy(false);
      setError(friendlyError(err));
      return;
    }
    await refresh();
    setBusy(false);
    // If sign-up is finished the app opens; otherwise welcome sends them to the next step.
    router.replace('/welcome');
  };

  return (
    <Screen>
      <Title>Welcome back! 🫧</Title>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button label="Sign in" onPress={signIn} disabled={!email || !password} loading={busy} />
    </Screen>
  );
}
