import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Card, Chip, Field, Heading, Row, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';
import { theme } from '@/theme';

type BoardRow = Tables<'boards'> & { pinCount: number };

export default function BoardsScreen() {
  const { userId, isKid, canParticipate } = useAuth();
  const [boards, setBoards] = useState<BoardRow[]>([]);
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('boards')
      .select('*, board_pins(count)')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false });
    setBoards(
      (data ?? []).map(({ board_pins, ...b }) => ({
        ...b,
        pinCount: (board_pins as unknown as { count: number }[])[0]?.count ?? 0,
      }))
    );
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const create = async () => {
    if (!userId || !name.trim()) return;
    setError(null);
    const { error: err } = await supabase
      .from('boards')
      // Kid boards are always private (the database enforces this too).
      .insert({ owner_id: userId, name: name.trim().slice(0, 40), is_private: isKid ? true : isPrivate });
    if (err) setError(friendlyError(err));
    else {
      setName('');
      load();
    }
  };

  return (
    <Screen>
      <Title>My boards 💖</Title>
      <Body soft>Save pins you love into boards, like “Slimes to try”.</Body>

      <View style={styles.grid}>
        {boards.map((b) => (
          <Link key={b.id} href={{ pathname: '/board/[id]', params: { id: b.id } }} asChild>
            <Pressable style={styles.board}>
              <Text style={{ fontSize: 34 }}>{b.offline_enabled ? '📥' : '📌'}</Text>
              <Text style={styles.boardName} numberOfLines={2}>
                {b.name}
              </Text>
              <Text style={styles.boardMeta}>
                {b.pinCount} pin{b.pinCount === 1 ? '' : 's'} · {b.is_private ? '🔒 Private' : '🌍 Public'}
              </Text>
            </Pressable>
          </Link>
        ))}
      </View>
      {boards.length === 0 ? <Body soft>No boards yet. Make your first one below!</Body> : null}

      {canParticipate ? (
        <Card>
          <Heading>New board</Heading>
          <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder="Crunchy favorites" />
          {!isKid ? (
            <Row>
              <Chip label="🔒 Private" selected={isPrivate} onPress={() => setIsPrivate(true)} />
              <Chip label="🌍 Public" selected={!isPrivate} onPress={() => setIsPrivate(false)} />
            </Row>
          ) : (
            <Body soft>Your boards are private, just for you.</Body>
          )}
          {error ? <Banner tone="error">{error}</Banner> : null}
          <Button label="Create board" onPress={create} disabled={!name.trim()} />
        </Card>
      ) : (
        <Banner tone="warn">Saving unlocks when your grown-up says yes.</Banner>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md },
  board: {
    width: '47%',
    backgroundColor: theme.colors.white,
    borderRadius: theme.radii.card,
    borderWidth: theme.borders.width,
    borderColor: theme.borders.color,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
    ...theme.shadows.card,
  },
  boardName: { fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.body, color: theme.colors.plum },
  boardMeta: { fontFamily: theme.fonts.body, fontSize: 12, color: theme.colors.plumSoft },
});
