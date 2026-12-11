import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Banner, Body, Button, Field, ProgressDots, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { passcodeProblem } from '@/lib/passcode';
import { isKidYear, looksLikeEmail, startAsGuest, updateDraft, useSignupDraft } from '@/lib/signup';

/**
 * Sign-up step 4 of 4, kids 10-12 only: a grown-up's email. The law asks for
 * a parent's OK, so this is the only email we ask for, and it is the
 * grown-up's, never the child's. No password: the account starts as a
 * guest account and the grown-up can save it later. Then "Ask a grown-up"
 * opens. 13+ never see this screen (they start right after step 3, the
 * passcode).
 */
export default function GrownUpEmailScreen() {
  const { refresh } = useAuth();
  const draft = useSignupDraft();

  const [email, setEmail] = useState(draft.parentEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Opened directly (for example after a page reload on web): start at step 1.
  if (!draft.birthYear) return <Redirect href="/about-you" />;
  if (!isKidYear(draft.birthYear)) return <Redirect href="/interests" />;
  if (passcodeProblem(draft.passcode)) return <Redirect href="/passcode" />;

  const valid = looksLikeEmail(email);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const parentEmail = email.trim();
      updateDraft({ parentEmail });
      await startAsGuest({ ...draft, parentEmail });
      await refresh();
      router.replace('/parent-consent');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ProgressDots step={4} total={4} />
      <Title>Ask a grown-up to help</Title>
      <Body soft>
        Type your parent&apos;s or guardian&apos;s email. We&apos;ll ask them to say yes before you can post, comment or
        save. You can watch right away!
      </Body>
      <Field
        label="Grown-up's email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        placeholder="name@example.com"
        returnKeyType="done"
        onSubmitEditing={() => valid && !busy && start()}
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button label="Start ✨" onPress={start} disabled={!valid} loading={busy} />
    </Screen>
  );
}
