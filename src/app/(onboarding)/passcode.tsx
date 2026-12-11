import { Redirect, router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Card, Field, ProgressDots, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cleanPasscode, hasPasscode, PASSCODE_LENGTH, passcodeProblem, savePasscode } from '@/lib/passcode';
import { friendlyError } from '@/lib/posts';
import { isKidYear, startAsGuest, updateDraft, useSignupDraft } from '@/lib/signup';
import { theme } from '@/theme';

/**
 * Sign-up step 3: pick a 6-number secret passcode (and type it again).
 * With their profile name it is how they sign back in on any phone.
 *
 * 13+: this is the last step. "Let's go" makes the guest account, saves the
 * passcode (only a bcrypt hash, on the server) and opens the feed.
 * Kids 10-12: "Next" goes on to step 4 (a grown-up's email), which makes the
 * account.
 *
 * Also shown to someone whose guest account was made but whose passcode was
 * not saved (for example the internet dropped right then): they are signed
 * in already, so it only saves the passcode and carries on.
 */
export default function PasscodeScreen() {
  const { session, profile, isKid: signedInKid, isGuest, settings, refresh } = useAuth();
  const draft = useSignupDraft();
  const focused = useIsFocused();
  const signedIn = !!session;

  const [code, setCode] = useState(signedIn ? '' : draft.passcode);
  const [again, setAgain] = useState(signedIn ? '' : draft.passcode);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // True while the account is being made here, so the screen does not jump.
  const [creating, setCreating] = useState(false);

  if (focused && !creating) {
    // Opened directly (for example after a page reload on web): start at step 1.
    if (!signedIn && !draft.birthYear) return <Redirect href="/about-you" />;
    // Signed in: only guests without a passcode need this screen.
    if (signedIn && (!profile || !isGuest || hasPasscode(session.user))) return <Redirect href="/welcome" />;
  }

  const isKid = signedIn ? signedInKid : !!draft.birthYear && isKidYear(draft.birthYear);
  const name = signedIn ? (profile?.display_name ?? '') : draft.displayName;

  const problem = code.length === PASSCODE_LENGTH ? passcodeProblem(code) : null;
  const mismatch = again.length === PASSCODE_LENGTH && again !== code;
  const ready = code.length === PASSCODE_LENGTH && !problem && again === code;

  const next = async () => {
    if (!ready || busy) return;
    setError(null);

    if (signedIn) {
      // Account already made: just save the passcode, then carry on.
      setBusy(true);
      try {
        await savePasscode(code);
        await refresh();
        if (signedInKid && settings?.parent_consent === 'pending') router.replace('/parent-consent');
        else router.replace('/interests');
      } catch (e) {
        setError(friendlyError(e));
      } finally {
        setBusy(false);
      }
      return;
    }

    updateDraft({ passcode: code });
    if (isKid) {
      router.push('/account');
      return;
    }
    // 13+: make the account now and open the feed.
    setCreating(true);
    setBusy(true);
    try {
      await startAsGuest({ ...draft, passcode: code });
      await refresh(); // the feed opens automatically now
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
      setCreating(false);
    }
  };

  return (
    <Screen>
      {!signedIn || creating ? <ProgressDots step={3} total={isKid ? 4 : 3} /> : null}
      <Title>Pick a secret passcode 🔐</Title>
      <Body soft>6 numbers only you know. You&apos;ll need it to log back in.</Body>

      <Card style={styles.keyCard}>
        <Body soft center>
          To log back in on any phone, you need both:
        </Body>
        <Text style={styles.name} numberOfLines={1}>
          @{name}
        </Text>
        <Text style={styles.plus}>+ your 6 secret numbers</Text>
        <Body soft center>
          Remember them, or write them down somewhere safe. Never share your passcode with friends.
        </Body>
      </Card>

      <Field
        label="Secret passcode"
        value={code}
        onChangeText={(t) => setCode(cleanPasscode(t))}
        secureTextEntry={!show}
        keyboardType="number-pad"
        autoComplete="new-password"
        maxLength={PASSCODE_LENGTH}
        placeholder="6 numbers"
        hint="Easy for you to remember, hard for others to guess. Not 123456 or 111111."
      />
      <Field
        label="Type it again"
        value={again}
        onChangeText={(t) => setAgain(cleanPasscode(t))}
        secureTextEntry={!show}
        keyboardType="number-pad"
        autoComplete="new-password"
        maxLength={PASSCODE_LENGTH}
        placeholder="6 numbers"
        returnKeyType="done"
        onSubmitEditing={next}
      />
      <View style={styles.showRow}>
        <Button
          label={show ? '🙈 Hide numbers' : '👀 Show numbers'}
          variant="ghost"
          onPress={() => setShow((s) => !s)}
        />
      </View>

      {problem ? <Banner tone="warn">{problem}</Banner> : null}
      {mismatch ? <Banner tone="warn">The two passcodes are not the same.</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button
        label={signedIn ? 'Save and continue' : isKid ? 'Next' : "Let's go! ✨"}
        onPress={next}
        disabled={!ready}
        loading={busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyCard: { alignItems: 'center', backgroundColor: theme.colors.butter },
  name: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.large, color: theme.colors.plum },
  plus: { fontFamily: theme.fonts.bodyBold, fontSize: theme.fontSizes.body, color: theme.colors.plum },
  showRow: { alignItems: 'flex-start', marginTop: -theme.spacing.sm },
});
