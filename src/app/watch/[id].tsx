import { Image } from 'expo-image';
import { Redirect, Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { JoinPrompt } from '@/components/JoinPrompt';
import { PinVideo, pinMediaStyle } from '@/components/PinVideo';
import { Banner, Body, Button, Card, Chip, Heading, Loading, Row, Screen, Title } from '@/components/ui';
import { REACTIONS } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { fetchPublicPin, friendlyError, type PublicPinDetail } from '@/lib/posts';
import type { Enums } from '@/types/database';
import { theme } from '@/theme';

const DIFFICULTY_LABEL = { easy: '⭐ Easy', medium: '⭐⭐ Medium', hard: '⭐⭐⭐ Hard' } as const;
const MESS_LABEL = ['', '🧽 Tidy', '💦 A bit messy', '🌊 Very messy'];
const REACTION_EMOJI: Record<Enums<'reaction_kind'>, string> = { heart: '💖', sparkle: '✨', made_it: '🎉' };

/**
 * A published pin for watchers (no account): video, recipe and reaction
 * counts. Comments are left out. Every action button opens "Join to do this".
 */
export default function WatchPinScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isOnboarded } = useAuth();
  const [detail, setDetail] = useState<PublicPinDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showJoin, setShowJoin] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!id || isOnboarded) return;
      let live = true;
      fetchPublicPin(id)
        .then((d) => live && setDetail(d))
        .catch((e) => live && setError(friendlyError(e)))
        .finally(() => live && setLoading(false));
      return () => {
        live = false;
      };
    }, [id, isOnboarded])
  );

  // Already a member: open the full pin page.
  if (isOnboarded && id) return <Redirect href={{ pathname: '/pin/[id]', params: { id } }} />;

  const backToFeed = () => (router.canGoBack() ? router.back() : router.replace('/watch'));

  if (loading) return <Loading />;
  if (!detail) {
    return (
      <Screen>
        <Title center>Pin not found</Title>
        <Body center soft>
          {error ?? 'It may have been removed, or hidden while a helper checks a report.'}
        </Body>
        <Button label="See more pins" onPress={backToFeed} />
      </Screen>
    );
  }

  const { pin, ingredients, steps, reactions } = detail;
  const askToJoin = () => setShowJoin(true);

  return (
    <>
      <Stack.Screen options={{ title: pin.title }} />
      <Screen edges={[]}>
        {pin.videoUrl ? (
          <PinVideo uri={pin.videoUrl} />
        ) : pin.coverUrl ? (
          <Image source={{ uri: pin.coverUrl }} style={pinMediaStyle.frame} contentFit="cover" />
        ) : null}

        <Title>{pin.title}</Title>
        {pin.authorName ? <Body soft>by @{pin.authorName}</Body> : null}
        <Row wrap>
          <Chip label={DIFFICULTY_LABEL[pin.difficulty]} />
          {pin.time_minutes ? <Chip label={`⏱ ${pin.time_minutes} min`} /> : null}
          {pin.mess_level ? <Chip label={MESS_LABEL[pin.mess_level]} /> : null}
        </Row>
        {pin.description ? <Body>{pin.description}</Body> : null}
        {pin.tags.length ? (
          <Row wrap>
            {pin.tags.map((t) => (
              <Chip key={t} label={`#${t}`} color={theme.colors.sky} selected />
            ))}
          </Row>
        ) : null}

        {/* Counts only. Tapping asks to join. */}
        <Row wrap>
          {REACTIONS.map((r) => (
            <Chip
              key={r.kind}
              label={`${REACTION_EMOJI[r.kind]} ${r.label} ${reactions[r.kind] || ''}`}
              onPress={askToJoin}
            />
          ))}
          <Chip label="💾 Save" onPress={askToJoin} />
          <Chip label="💬 Comment" onPress={askToJoin} />
          <Chip label="🚩 Report" onPress={askToJoin} />
        </Row>
        {showJoin ? <JoinPrompt onClose={() => setShowJoin(false)} /> : null}

        <Card>
          <Heading>🧴 Ingredients</Heading>
          {ingredients.map((i) => (
            <Body key={i.position}>
              • {i.name}
              {i.amount ? <Text style={styles.amount}> {i.amount}</Text> : null}
            </Body>
          ))}
        </Card>
        <Card>
          <Heading>📋 Steps</Heading>
          {steps.map((s) => (
            <View key={s.position} style={styles.step}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{s.position}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Body>{s.body}</Body>
              </View>
            </View>
          ))}
        </Card>

        <Banner tone="info">👀 You are just watching. Comments are only shown to members.</Banner>
        <Button label="See more pins" variant="secondary" onPress={backToFeed} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  amount: { color: theme.colors.plumSoft },
  step: { flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'flex-start' },
  stepNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.bubblegum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontFamily: theme.fonts.bodyBold, color: theme.colors.plum },
});
