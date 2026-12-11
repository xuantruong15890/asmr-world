import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MasonryFeed } from '@/components/MasonryFeed';
import { Banner, Body, Button, Card, Chip, Heading, Row } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { friendlyError, withMedia, type Pin } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';
import { theme } from '@/theme';

export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId, isPremium } = useAuth();
  const [board, setBoard] = useState<Tables<'boards'> | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [{ data: b }, { data: rows }] = await Promise.all([
      supabase.from('boards').select('*').eq('id', id).maybeSingle(),
      supabase.from('board_pins').select('created_at, posts(*)').eq('board_id', id).order('created_at', { ascending: false }),
    ]);
    setBoard(b ?? null);
    const posts = (rows ?? []).map((r) => r.posts).filter((p): p is Tables<'posts'> => !!p);
    setPins(await withMedia(posts));
    setLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const isOwner = board?.owner_id === userId;

  const toggleOffline = async () => {
    if (!board) return;
    setError(null);
    const { error: err } = await supabase.from('boards').update({ offline_enabled: !board.offline_enabled }).eq('id', board.id);
    if (err) setError(friendlyError(err));
    else load();
  };

  const deleteBoard = async () => {
    if (!board) return;
    const { error: err } = await supabase.from('boards').delete().eq('id', board.id);
    if (err) setError(friendlyError(err));
    else router.back();
  };

  return (
    <View style={styles.safe}>
      <Stack.Screen options={{ title: board?.name ?? 'Board' }} />
      <MasonryFeed
        pins={pins}
        loading={loading}
        header={
          isOwner && board ? (
            <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.md }}>
              <Card>
                <Heading>📥 Watch offline</Heading>
                {isPremium ? (
                  <>
                    <Body soft>Keep this board on your phone so it works without internet.</Body>
                    <Row>
                      <Chip label={board.offline_enabled ? '✓ Saved for offline' : 'Save for offline'} selected={board.offline_enabled} onPress={toggleOffline} />
                    </Row>
                    <Banner tone="warn">Video downloads arrive in the next update. Your choice is remembered.</Banner>
                  </>
                ) : (
                  <>
                    <Body soft>Premium lets you watch your boards without internet.</Body>
                    <Button label="See Premium" variant="secondary" onPress={() => router.push('/premium')} />
                  </>
                )}
              </Card>
              {error ? <Banner tone="error">{error}</Banner> : null}
            </View>
          ) : null
        }
        empty={<Body center soft>No pins saved here yet. Tap “Save” on any pin!</Body>}
      />
      {isOwner ? (
        <View style={styles.footer}>
          <Button label="Delete board" variant="ghost" onPress={deleteBoard} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.cream },
  footer: { padding: theme.spacing.md },
});
