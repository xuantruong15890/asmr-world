import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Banner, Body, Button, Card, Chip, Heading, Loading, Row, Screen } from '@/components/ui';
import { friendlyError, withMedia, type Pin } from '@/lib/posts';
import { supabase } from '@/lib/supabase';
import type { Database, Tables } from '@/types/database';
import { theme } from '@/theme';

type OpenReport = Database['public']['Functions']['open_reports']['Returns'][number];

const REASON_LABEL: Record<string, string> = {
  unsafe: 'Unsafe',
  mean_or_bullying: 'Mean or bullying',
  personal_info: 'Personal info',
  spam: 'Spam',
  not_slime_or_asmr: 'Not slime / ASMR',
  other: 'Something else',
};

const REJECT_REASONS = ['Not safe to copy', 'Shows personal info', 'Not slime / ASMR', 'Mean or rude'];

/**
 * Moderators approve or reject pins and comments that are waiting for a
 * safety check. Only accounts listed in the "moderators" table see this.
 */
export default function ModerationScreen() {
  const [pins, setPins] = useState<Pin[]>([]);
  const [comments, setComments] = useState<Tables<'comments'>[]>([]);
  const [reports, setReports] = useState<OpenReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, c, r] = await Promise.all([
      supabase.from('posts').select('*').eq('status', 'pending').order('created_at').limit(30),
      supabase.from('comments').select('*').eq('status', 'pending').order('created_at').limit(50),
      supabase.rpc('open_reports'),
    ]);
    setReports(r.data ?? []);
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

  const resolveReport = async (reportId: string, action: 'remove' | 'keep') => {
    setError(null);
    const { error: err } = await supabase.rpc('resolve_report', { p_report_id: reportId, p_action: action });
    if (err) setError(friendlyError(err));
    load();
  };

  if (loading) return <Loading />;

  return (
    <Screen edges={['bottom']}>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Heading>Reports ({reports.length})</Heading>
      {reports.length === 0 ? <Body soft>No open reports. 🌈</Body> : null}
      {reports.map((r) => (
        <Card key={r.report_id}>
          <Body>
            {r.target_type === 'post' ? '📌 Pin' : r.target_type === 'comment' ? '💬 Comment' : '🙂 Profile'} by @
            {r.author_name ?? 'someone'} · reported {r.report_count}×
          </Body>
          <Text style={{ fontFamily: theme.fonts.bodyBold, color: theme.colors.plum }}>{r.preview ?? '(already deleted)'}</Text>
          <Body soft>{r.reasons.map((x) => REASON_LABEL[x] ?? x).join(' · ')}</Body>
          {r.details.map((d, i) => (
            <Body key={i} soft>
              “{d}”
            </Body>
          ))}
          {r.target_type === 'post' ? (
            <Button
              label="Open the pin"
              variant="ghost"
              onPress={() => router.push({ pathname: '/pin/[id]', params: { id: r.target_id } })}
            />
          ) : null}
          <Row>
            {r.target_type !== 'profile' ? (
              <Button label="🗑️ Remove" variant="danger" onPress={() => resolveReport(r.report_id, 'remove')} style={{ flex: 1 }} />
            ) : null}
            <Button
              label={r.target_type === 'profile' ? 'Done' : '👍 Keep'}
              variant="secondary"
              onPress={() => resolveReport(r.report_id, r.target_type === 'profile' ? 'remove' : 'keep')}
              style={{ flex: 1 }}
            />
          </Row>
          {r.target_type === 'profile' ? (
            <Body soft>To pause or delete a profile, use Supabase (Authentication → Users), then tap Done.</Body>
          ) : null}
        </Card>
      ))}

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
      {comments.length === 0 ? <Body soft>All caught up! 🎉</Body> : null}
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
