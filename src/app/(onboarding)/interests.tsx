import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Chip, Heading, Mochi, ProgressDots, Row, Screen, Title } from '@/components/ui';
import { INTERESTS, MIN_INTERESTS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { draftFromUser, isKidYear, saveInterests, startAsGuest, updateDraft, useSignupDraft } from '@/lib/signup';
import { theme } from '@/theme';

/**
 * Sign-up last step (2 of 2) for 13+: big tiles, 3 already ticked. Tapping
 * "Start" makes a guest account (no email, no password) and opens the feed.
 * Kids 10-12 go on to step 3 (a grown-up's email) instead.
 *
 * When the person is already signed in (kids coming back from "Ask a grown-up",
 * or anyone who confirmed their email first) the picks made before the account
 * existed are saved automatically and the feed opens.
 */
export default function InterestsScreen() {
  const { userId, session, interestSlugs, settings, refresh } = useAuth();
  const draft = useSignupDraft();
  const signedIn = !!userId;
  const saved = draftFromUser(session?.user);

  const [picked, setPicked] = useState<string[]>(() => {
    if (!signedIn) return draft.interests;
    if (interestSlugs.length) return interestSlugs;
    return saved.interests?.length ? saved.interests : draft.interests;
  });
  const [style, setStyle] = useState(
    signedIn ? (saved.watchingStyle ?? settings?.watching_style ?? 'step_by_step') : draft.watchingStyle
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // True while the guest account is being made here (stops the auto-save below).
  const [creating, setCreating] = useState(false);
  const isKid = !!draft.birthYear && isKidYear(draft.birthYear);

  const finish = async (slugs: string[]) => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      await saveInterests(userId, slugs, style);
      await refresh(); // the app opens automatically now
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  // Picks were already made before the account existed: no need to ask again.
  const autoTried = useRef(false);
  // Only when this screen is the one showing (it can stay mounted behind "account").
  const focused = useIsFocused();
  const autoSave = focused && !creating && signedIn && (saved.interests?.length ?? 0) >= MIN_INTERESTS;
  useEffect(() => {
    if (autoSave && !autoTried.current) {
      autoTried.current = true;
      finish(saved.interests!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave]);

  const toggle = (slug: string) =>
    setPicked((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : [...p, slug]));

  const next = () => {
    if (signedIn) {
      finish(picked);
      return;
    }
    updateDraft({ interests: picked, watchingStyle: style });
    if (isKid) {
      router.push('/account');
      return;
    }
    startNow();
  };

  // 13+: no email needed. Make a guest account and open the feed.
  const startNow = async () => {
    setCreating(true);
    setBusy(true);
    setError(null);
    try {
      await startAsGuest({ ...draft, interests: picked, watchingStyle: style });
      await refresh(); // the feed opens automatically now
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  if (autoSave && busy && !error) {
    return (
      <Screen>
        <Mochi />
        <Title center>Opening your feed… ✨</Title>
      </Screen>
    );
  }

  const short = MIN_INTERESTS - picked.length;

  return (
    <Screen>
      {!signedIn || creating ? <ProgressDots step={2} total={isKid ? 3 : 2} /> : null}
      <Title>What do you love?</Title>
      <Body soft>We picked 3 to start. Tap to change, or just tap Next.</Body>
      <View style={styles.grid}>
        {INTERESTS.map((i) => {
          const on = picked.includes(i.slug);
          return (
            <Pressable
              key={i.slug}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(i.slug)}
              style={({ pressed }) => [styles.tile, on && styles.tileOn, { opacity: pressed ? 0.8 : 1 }]}>
              <Text style={styles.emoji}>{i.emoji}</Text>
              <Text style={styles.label}>{i.label}</Text>
              {on ? <Text style={styles.tick}>✓</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Heading>How do you like to watch?</Heading>
      <Row wrap>
        <Chip label="📋 Step-by-step" selected={style === 'step_by_step'} onPress={() => setStyle('step_by_step')} />
        <Chip label="⚡ Quick videos" selected={style === 'quick'} onPress={() => setStyle('quick')} />
      </Row>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button
        label={short > 0 ? `Pick ${short} more` : signedIn || !isKid ? "Let's go! ✨" : 'Next'}
        onPress={next}
        disabled={short > 0}
        loading={busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  tile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 84,
    borderRadius: theme.radii.card,
    borderWidth: theme.borders.width,
    borderColor: theme.colors.bubblegumSoft,
    backgroundColor: theme.colors.white,
    padding: theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
  },
  tileOn: { backgroundColor: theme.colors.mint, borderColor: theme.colors.plum },
  emoji: { fontSize: 28 },
  label: { fontFamily: theme.fonts.bodyBold, fontSize: theme.fontSizes.body, color: theme.colors.plum, textAlign: 'center' },
  tick: { position: 'absolute', top: 6, right: 12, fontFamily: theme.fonts.heading, fontSize: 18, color: theme.colors.plum },
});
