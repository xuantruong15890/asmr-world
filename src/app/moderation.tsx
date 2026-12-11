import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Banner, Body, Button, Card, Chip, Heading, Loading, Row, Screen } from '@/components/ui';
import { friendlyError, withMedia, type Pin } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/database';
import { theme } from '@/theme';

const REJECT_REASONS = ['Not safe to copy', 'Shows personal info', 'Not slime / ASMR', 'Mean or rude'];

/**
 * Moderators approve or reject pins and comments that are waiting for a
 * safety check. Only accounts listed in the "moderators" table see this.
 */
export default function ModerationScreen() {
  const [pins, setPins] = useState<Pin[]>([]);
  const [comments, setComments] = useState<Tables<'comments'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      supabase.from('posts').select('*').eq('status', 'pending').order('created_at').limit(30),
      supabase.from('comments').select('*').eq('status', 'pending').order('created_at').limit(50),
    ]);
    setPins(await withMedia(p.data ?? []));
    setComments(c.data ?? []);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const decidePost = async (id: string, approve: boolean, reason?: string) => {
    setError(null);
    const { error: err } = await supabase.rpc('moderate_post', {
      p_post_id: id,
      p_status: approve ? 'approved' : 'rejected',
      p_reason: reason ?? null,
    });
    if (err) setError(friendlyError(err));
    setRejecting(null);
    load();
  };

  const decideComment = async (id: string, approve: boolean) => {
    setError(null);
    const { error: err } = await supabase.rpc('moderate_comment', {
      p_comment_id: id,
      p_status: approve ? 'approved' : 'rejected',
    });
    if (err) setError(friendlyError(err));
    load();
  };

  if (loading) return <Loading />;

  return (
    <Screen edges={['bottom']}>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Heading>Pins waiting ({pins.length})</Heading>
      {pins.length === 0 ? <Body soft>All caught up! 🎉</Body> : null}
      {pins.map((p) => (
        <Card key={p.id}>
          <Text style={{ fontFamily: theme.fonts.heading, fontSize: theme.fontSizes.large, color: theme.colors.plum }}>
            {p.title}
          </Text>
          <Body soft>
            @{p.authorName} · {p.category} · {p.video_path ? `video ${p.video_seconds ?? '?'}s` : 'photo'}
          </Body>
          {p.description ? <Body>{p.description}</Body> : null}
          <Button label="Open full pin (watch video, read steps)" variant="ghost" onPress={() => router.push({ pathname: '/pin/[id]', params: { id: p.id } })} />
          <Row>
            <Button label="✅ Approve" onPress={() => decidePost(p.id, true)} style={{ flex: 1 }} />
            <Button label="✋ Reject" variant="danger" onPress={() => setRejecting(rejecting === p.id ? null : p.id)} style={{ flex: 1 }} />
          </Row>
          {rejecting === p.id ? (
            <View style={{ gap: theme.spacing.xs }}>
              <Body soft>Why? (the creator sees this)</Body>
              <Row wrap>
                {REJECT_REASONS.map((r) => (
                  <Chip key={r} label={r} onPress={() => decidePost(p.id, false, r)} />
                ))}
              </Row>
            </View>
          ) : null}
        </Card>
      ))}

      <Heading>Comments waiting ({comments.length})</Heading>
      {comments.map((c) => (
        <Card key={c.id}>
          <Body>{c.body}</Body>
          {c.preset_key ? <Body soft>Preset phrase</Body> : null}
          <Row>
            <Button label="✅" onPress={() => decideComment(c.id, true)} style={{ flex: 1 }} />
            <Button label="✋" variant="danger" onPress={() => decideComment(c.id, false)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
