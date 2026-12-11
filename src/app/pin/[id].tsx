import { Image } from 'expo-image';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Banner, Body, Button, Card, Chip, Field, Heading, Loading, Row, Screen, Title } from '@/components/ui';
import { REACTIONS, VIDEO_FRAME_ASPECT, VIDEO_FRAME_MAX_WIDTH } from '@/constants/interests';
import { useAuth } from '@/lib/auth';
import { friendlyError, withMedia, type Pin } from '@/lib/posts';
import { fileReport, REPORT_REASONS, REPORT_THANKS } from '@/lib/safety';
import { supabase } from '@/lib/supabase';
import type { Enums, Tables } from '@/types/database';
import { theme } from '@/theme';

const DIFFICULTY_LABEL = { easy: '⭐ Easy', medium: '⭐⭐ Medium', hard: '⭐⭐⭐ Hard' } as const;
const MESS_LABEL = ['', '🧽 Tidy', '💦 A bit messy', '🌊 Very messy'];
const REACTION_EMOJI: Record<Enums<'reaction_kind'>, string> = { heart: '💖', sparkle: '✨', made_it: '🎉' };

type CommentRow = Tables<'comments'> & { authorName?: string };

function PinVideo({ uri }: { uri: string }) {
  // Starts muted (spec), viewers can unmute with the controls.
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={styles.video} contentFit="cover" nativeControls />;
}

export default function PinDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId, canParticipate, isKid } = useAuth();

  const [pin, setPin] = useState<Pin | null>(null);
  const [ingredients, setIngredients] = useState<Tables<'post_ingredients'>[]>([]);
  const [steps, setSteps] = useState<Tables<'post_steps'>[]>([]);
  const [reactions, setReactions] = useState<Tables<'reactions'>[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [presets, setPresets] = useState<Tables<'comment_presets'>[]>([]);
  const [boards, setBoards] = useState<(Tables<'boards'> & { saved: boolean })[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [panel, setPanel] = useState<'none' | 'save' | 'report'>('none');
  const [reportingComment, setReportingComment] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [newBoard, setNewBoard] = useState('');

  const load = useCallback(async () => {
    if (!id || !userId) return;
    const { data: post } = await supabase.from('posts').select('*').eq('id', id).maybeSingle();
    if (!post) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    const [[full], ing, st, rx, cm, pr, bd, bp] = await Promise.all([
      withMedia([post]),
      supabase.from('post_ingredients').select('*').eq('post_id', id).order('position'),
      supabase.from('post_steps').select('*').eq('post_id', id).order('position'),
      supabase.from('reactions').select('*').eq('post_id', id),
      supabase.from('comments').select('*').eq('post_id', id).order('created_at'),
      supabase.from('comment_presets').select('*').order('sort_order'),
      supabase.from('boards').select('*').eq('owner_id', userId).order('created_at'),
      supabase.from('board_pins').select('board_id').eq('post_id', id),
    ]);
    const commentRows = cm.data ?? [];
    const authorIds = Array.from(new Set(commentRows.map((c) => c.author_id)));
    const names = authorIds.length
      ? ((await supabase.from('profiles').select('id, display_name').in('id', authorIds)).data ?? [])
      : [];
    const nameById = new Map(names.map((n) => [n.id, n.display_name]));
    const savedIn = new Set((bp.data ?? []).map((r) => r.board_id));

    setPin(full);
    setIngredients(ing.data ?? []);
    setSteps(st.data ?? []);
    setReactions(rx.data ?? []);
    setComments(commentRows.map((c) => ({ ...c, authorName: nameById.get(c.author_id) })));
    setPresets(pr.data ?? []);
    setBoards((bd.data ?? []).map((b) => ({ ...b, saved: savedIn.has(b.id) })));
    setLoading(false);
  }, [id, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (loading) return <Loading />;
  if (notFound || !pin || !userId) {
    return (
      <Screen>
        <Title center>Pin not found</Title>
        <Body center soft>
          It may have been removed, or hidden while a helper checks a report.
        </Body>
      </Screen>
    );
  }

  const isMine = pin.author_id === userId;
  const isApproved = pin.status === 'approved';
  const interactive = canParticipate && isApproved;

  const run = async (fn: () => PromiseLike<{ error: unknown }>, okMessage?: string) => {
    setError(null);
    const { error: err } = await fn();
    if (err) setError(friendlyError(err));
    else {
      if (okMessage) setNotice(okMessage);
      await load();
    }
  };

  const toggleReaction = (kind: Enums<'reaction_kind'>) => {
    const mine = reactions.some((r) => r.kind === kind && r.user_id === userId);
    return run(() =>
      mine
        ? supabase.from('reactions').delete().match({ post_id: pin.id, user_id: userId, kind })
        : supabase.from('reactions').insert({ post_id: pin.id, user_id: userId, kind })
    );
  };

  const toggleSave = (boardId: string, saved: boolean) =>
    run(() =>
      saved
        ? supabase.from('board_pins').delete().match({ board_id: boardId, post_id: pin.id })
        : supabase.from('board_pins').insert({ board_id: boardId, post_id: pin.id })
    );

  const createBoardAndSave = async () => {
    const name = newBoard.trim();
    if (!name) return;
    setError(null);
    const { data, error: err } = await supabase
      .from('boards')
      .insert({ owner_id: userId, name: name.slice(0, 40), is_private: true })
      .select('id')
      .single();
    if (err) return setError(friendlyError(err));
    setNewBoard('');
    await toggleSave(data.id, false);
  };

  const sendComment = (preset?: Tables<'comment_presets'>) =>
    run(
      () =>
        supabase.from('comments').insert({
          post_id: pin.id,
          author_id: userId,
          preset_key: preset?.key ?? null,
          body: preset ? preset.body : commentText.trim().slice(0, 300),
        }),
      'Comment posted!'
    ).then(() => setCommentText(''));

  const report = (reason: Enums<'report_reason'>) =>
    run(
      () => fileReport(userId, 'post', pin.id, reason),
      REPORT_THANKS
    ).then(() => setPanel('none'));

  const reportComment = (commentId: string, reason: Enums<'report_reason'>) =>
    run(() => fileReport(userId, 'comment', commentId, reason), REPORT_THANKS).then(() => setReportingComment(null));

  const block = () =>
    run(() => supabase.from('blocks').insert({ blocker_id: userId, blocked_id: pin.author_id })).then(() =>
      router.back()
    );

  const remove = () =>
    run(() => supabase.from('posts').delete().eq('id', pin.id)).then(() => router.back());

  const counts = (kind: Enums<'reaction_kind'>) => reactions.filter((r) => r.kind === kind).length;
  const savedAnywhere = boards.some((b) => b.saved);

  return (
    <>
      <Stack.Screen options={{ title: pin.title }} />
      <Screen edges={[]}>
        {!isApproved ? (
          <Banner tone={pin.status === 'pending' ? 'warn' : 'error'}>
            {pin.status === 'pending'
              ? '⏳ Hidden for now: a helper is checking a report. Only you can see this pin.'
              : `✋ This pin is not shown to others.${pin.rejection_reason ? ` Reason: ${pin.rejection_reason}` : ''}`}
          </Banner>
        ) : null}

        {pin.videoUrl ? (
          <PinVideo uri={pin.videoUrl} />
        ) : pin.coverUrl ? (
          <Image source={{ uri: pin.coverUrl }} style={styles.video} contentFit="cover" />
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
              <Chip
                key={t}
                label={`#${t}`}
                color={theme.colors.sky}
                selected
                onPress={() => router.navigate({ pathname: '/search', params: { q: `#${t}` } })}
              />
            ))}
          </Row>
        ) : null}

        {/* Reactions and save */}
        <Row wrap>
          {REACTIONS.map((r) => {
            const mine = reactions.some((x) => x.kind === r.kind && x.user_id === userId);
            return (
              <Chip
                key={r.kind}
                label={`${REACTION_EMOJI[r.kind]} ${r.label} ${counts(r.kind) || ''}`}
                selected={mine}
                onPress={interactive ? () => toggleReaction(r.kind) : undefined}
              />
            );
          })}
        </Row>
        {interactive ? (
          <Button
            label={savedAnywhere ? '💾 Saved' : '💾 Save to a board'}
            variant="secondary"
            onPress={() => setPanel(panel === 'save' ? 'none' : 'save')}
          />
        ) : null}
        {panel === 'save' ? (
          <Card>
            <Heading>Save to…</Heading>
            <Row wrap>
              {boards.map((b) => (
                <Chip key={b.id} label={`${b.saved ? '✓ ' : ''}${b.name}`} selected={b.saved} onPress={() => toggleSave(b.id, b.saved)} />
              ))}
            </Row>
            <Field label="New board" value={newBoard} onChangeText={setNewBoard} maxLength={40} placeholder="Slimes to try" />
            <Button label="Create and save" onPress={createBoardAndSave} disabled={!newBoard.trim()} />
          </Card>
        ) : null}
        {!canParticipate && isKid ? (
          <Banner tone="warn">Reactions, saving and comments unlock when your grown-up says yes.</Banner>
        ) : null}

        {notice ? <Banner tone="ok">{notice}</Banner> : null}
        {error ? <Banner tone="error">{error}</Banner> : null}

        {/* Recipe */}
        <Card>
          <Heading>🧴 Ingredients</Heading>
          {ingredients.map((i) => (
            <Body key={i.id}>
              • {i.name}
              {i.amount ? <Text style={styles.amount}> {i.amount}</Text> : null}
            </Body>
          ))}
        </Card>
        <Card>
          <Heading>📋 Steps</Heading>
          {steps.map((s) => (
            <View key={s.id} style={styles.step}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{s.position}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Body>{s.body}</Body>
              </View>
            </View>
          ))}
        </Card>

        {/* Comments */}
        <Card>
          <Heading>💬 Comments</Heading>
          {comments.length === 0 ? <Body soft>No comments yet.</Body> : null}
          {comments.map((c) => (
            <View key={c.id} style={styles.comment}>
              <Text style={styles.commentAuthor}>@{c.authorName ?? 'someone'}</Text>
              <Body>{c.body}</Body>
              {c.status === 'pending' ? <Text style={styles.pending}>⏳ Hidden while a helper checks a report</Text> : null}
              {c.author_id !== userId && c.status === 'approved' ? (
                <Text
                  accessibilityRole="button"
                  style={styles.pending}
                  onPress={() => setReportingComment(reportingComment === c.id ? null : c.id)}>
                  🚩 Report
                </Text>
              ) : null}
              {reportingComment === c.id ? (
                <Row wrap>
                  {REPORT_REASONS.map((r) => (
                    <Chip key={r.value} label={r.label} onPress={() => reportComment(c.id, r.value)} />
                  ))}
                </Row>
              ) : null}
            </View>
          ))}
          {interactive ? (
            <>
              <Body soft>{isKid ? 'Tap a message to send it:' : 'Tap a message, or write your own:'}</Body>
              <Row wrap>
                {presets.map((p) => (
                  <Chip key={p.key} label={p.body} onPress={() => sendComment(p)} />
                ))}
              </Row>
              {!isKid ? (
                <>
                  <Field label="Your comment" value={commentText} onChangeText={setCommentText} maxLength={300} multiline />
                  <Button label="Send" onPress={() => sendComment()} disabled={!commentText.trim()} />
                </>
              ) : null}
            </>
          ) : null}
        </Card>

        {/* Safety */}
        {isMine ? (
          <Button label="Delete my pin" variant="danger" onPress={remove} />
        ) : (
          <>
            <Button label="🚩 Report this pin" variant="ghost" onPress={() => setPanel(panel === 'report' ? 'none' : 'report')} />
            {panel === 'report' ? (
              <Card>
                <Heading>What&apos;s wrong?</Heading>
                <Row wrap>
                  {REPORT_REASONS.map((r) => (
                    <Chip key={r.value} label={r.label} onPress={() => report(r.value)} />
                  ))}
                </Row>
                <Button label={`Block @${pin.authorName ?? 'this creator'}`} variant="danger" onPress={block} />
              </Card>
            ) : null}
          </>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  video: {
    // One frame size for every video: 3:4 portrait, filled edge to edge (no purple bars).
    width: '100%',
    maxWidth: VIDEO_FRAME_MAX_WIDTH,
    alignSelf: 'center',
    aspectRatio: VIDEO_FRAME_ASPECT,
    borderRadius: theme.radii.card,
    backgroundColor: theme.colors.plum,
    overflow: 'hidden',
  },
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
  comment: { gap: 2, paddingVertical: theme.spacing.xs },
  commentAuthor: { fontFamily: theme.fonts.bodyBold, fontSize: theme.fontSizes.small, color: theme.colors.plumSoft },
  pending: { fontFamily: theme.fonts.body, fontSize: 12, color: theme.colors.plumSoft },
});
