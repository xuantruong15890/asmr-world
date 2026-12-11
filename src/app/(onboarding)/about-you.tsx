import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Card, Chip, Field, Heading, ProgressDots, Row, Screen, Title } from '@/components/ui';
import { AVATAR_STICKERS, isNameAllowed } from '@/constants/profile';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { ageFromYear, isKidYear, randomAvatar, randomName, saveProfile, updateDraft, useSignupDraft } from '@/lib/signup';
import { theme } from '@/theme';

const THIS_YEAR = new Date().getFullYear();
const NEWEST = THIS_YEAR - 3;
const OLDEST = THIS_YEAR - 72;
// Neutral list (no hint about the minimum age): pick a decade, then the year.
const DECADES = Array.from(
  { length: Math.floor(NEWEST / 10) - Math.floor(OLDEST / 10) + 1 },
  (_, i) => (Math.floor(NEWEST / 10) - i) * 10
);
const yearsIn = (decade: number) =>
  Array.from({ length: 10 }, (_, i) => decade + 9 - i).filter((y) => y <= NEWEST && y >= OLDEST);

/**
 * Sign-up step 1 (of 3, or 4 for kids): birth year (age gate) + a ready-made safe name.
 * The name is already filled in, so most people only tap their year and Next.
 *
 * Also used, without the year, by someone who made an account with the old
 * flow but never picked a name ("finish" mode: they are already signed in).
 */
export default function AboutYouScreen() {
  const { userId, isKid: signedInKid, settings, refresh } = useAuth();
  const draft = useSignupDraft();
  const finishing = !!userId;

  const [decade, setDecade] = useState<number | null>(draft.birthYear ? Math.floor(draft.birthYear / 10) * 10 : null);
  const [typing, setTyping] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const year = draft.birthYear;
  const isKid = finishing ? signedInKid : year ? isKidYear(year) : true;
  const nameOk = isNameAllowed(draft.displayName);

  const shuffle = () => {
    setTyping(false);
    updateDraft({ displayName: randomName(), avatar: randomAvatar() });
  };

  const next = async () => {
    if (!finishing) {
      if (!year) return;
      // Same rule as the server: under 10 cannot join.
      if (ageFromYear(year) < 10) {
        setBlocked(true);
        return;
      }
      router.push('/interests');
      return;
    }
    // Already signed in (old flow): save the name now.
    setBusy(true);
    setError(null);
    try {
      await saveProfile(userId, draft.displayName, draft.avatar);
      await refresh();
      if (signedInKid && settings?.parent_consent === 'pending') router.replace('/parent-consent');
      else router.replace('/interests');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (blocked) {
    return (
      <Screen>
        <Title center>Thanks for stopping by! 💕</Title>
        <Body center>Tingles is for ages 10 and up. Come back when you&apos;re a little older!</Body>
      </Screen>
    );
  }

  return (
    <Screen>
      {!finishing ? <ProgressDots step={1} total={year && !isKidYear(year) ? 3 : 4} /> : null}

      {!finishing ? (
        <>
          <Title>What year were you born?</Title>
          <Body soft>We only keep the year. It helps us keep everyone safe.</Body>
          <Row wrap>
            {DECADES.map((d) => (
              <Chip
                key={d}
                label={`${d}s`}
                selected={d === decade}
                onPress={() => {
                  setDecade(d);
                  if (year && Math.floor(year / 10) * 10 !== d) updateDraft({ birthYear: null });
                }}
              />
            ))}
          </Row>
          {decade ? (
            <Row wrap>
              {yearsIn(decade).map((y) => (
                <Chip
                  key={y}
                  label={String(y)}
                  selected={y === year}
                  color={theme.colors.lavender}
                  onPress={() => {
                    // Kids always get a made-up name, so drop anything typed.
                    if (typing && isKidYear(y)) {
                      setTyping(false);
                      updateDraft({ birthYear: y, displayName: randomName() });
                    } else updateDraft({ birthYear: y });
                  }}
                />
              ))}
            </Row>
          ) : null}
        </>
      ) : null}

      <Heading>Your name in Tingles</Heading>
      <Card style={styles.nameCard}>
        <View style={[styles.avatar, { backgroundColor: draft.avatar.color }]}>
          <Text style={{ fontSize: 30 }}>{draft.avatar.sticker}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          @{draft.displayName}
        </Text>
        <Button label="🎲 New name" variant="secondary" onPress={shuffle} />
        <Body soft center>
          Made up for you, so you never share your real name.
        </Body>
      </Card>

      <Row wrap>
        {AVATAR_STICKERS.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={`Sticker ${s}`}
            onPress={() => updateDraft({ avatar: { ...draft.avatar, sticker: s } })}
            style={[styles.pick, s === draft.avatar.sticker && styles.picked]}>
            <Text style={{ fontSize: 22 }}>{s}</Text>
          </Pressable>
        ))}
      </Row>

      {/* Only 13+ may type their own name (still checked). Kids always get a made-up one. */}
      {!isKid && (finishing || year) ? (
        typing ? (
          <Field
            label="Type your own name"
            value={draft.displayName}
            onChangeText={(t) => updateDraft({ displayName: t.trim() })}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={24}
            hint="3 to 24 letters, numbers or _ . No real names, please."
          />
        ) : (
          <Button label="✏️ Or type my own" variant="ghost" onPress={() => setTyping(true)} />
        )
      ) : null}

      {!nameOk ? <Banner tone="warn">That name can&apos;t be used. Tap 🎲 for a new one.</Banner> : null}
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button
        label={finishing ? "That's me!" : year ? 'Next' : 'Pick your birth year first'}
        onPress={next}
        disabled={!nameOk || (!finishing && !year)}
        loading={busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  nameCard: { alignItems: 'center' },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: theme.borders.width,
    borderColor: theme.borders.color,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.large, color: theme.colors.plum },
  pick: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.white,
    borderWidth: theme.borders.width,
    borderColor: theme.colors.bubblegumSoft,
  },
  picked: { borderColor: theme.colors.plum },
});
