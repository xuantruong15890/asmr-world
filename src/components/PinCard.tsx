import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { VIDEO_FRAME_ASPECT } from '@/constants/interests';
import type { PublicPin } from '@/lib/posts';
import type { Enums } from '@/types/database';
import { theme } from '@/theme';

const { colors, fonts, fontSizes, spacing, radii, borders } = theme;

/** Anything a card can show: a full pin (signed in) or a public pin (watch-only mode). */
export type CardPin = PublicPin & { status?: Enums<'moderation_status'> };

const CATEGORY_COLOR: Record<string, string> = {
  slime: colors.lavender,
  squishy: colors.mint,
  asmr: colors.butter,
  other: colors.sky,
};

/** Video pins all use one frame size; photo-only pins keep Pinterest-style variety (stable ratio from the id). */
export function pinAspect(pin: CardPin): number {
  if (pin.video_path) return VIDEO_FRAME_ASPECT;
  const ratios = [3 / 4, 4 / 5, 2 / 3, 1];
  const n = parseInt(pin.id.replace(/-/g, '').slice(-4), 16) || 0;
  return ratios[n % ratios.length];
}

function FeedVideo({ uri, active }: { uri: string; active: boolean }) {
  // Videos in the feed play muted and looping while on screen (no separate Reels tab).
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = true;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  return <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />;
}

export function PinCard({
  pin,
  active = false,
  showStatus = false,
  watchOnly = false,
}: {
  pin: CardPin;
  active?: boolean;
  showStatus?: boolean;
  /** Opens the no-account pin page instead of the full one. */
  watchOnly?: boolean;
}) {
  const aspect = pinAspect(pin);
  return (
    <Link href={{ pathname: watchOnly ? '/watch/[id]' : '/pin/[id]', params: { id: pin.id } }} asChild>
      <Pressable style={styles.card} accessibilityLabel={pin.title}>
        <View style={[styles.media, { aspectRatio: aspect }]}>
          {pin.videoUrl && (active || !pin.coverUrl) ? (
            <FeedVideo uri={pin.videoUrl} active={active} />
          ) : pin.coverUrl ? (
            <Image source={{ uri: pin.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.empty]}>
              <Text style={{ fontSize: 32 }}>🫧</Text>
            </View>
          )}
          {pin.video_path ? (
            <View style={styles.playBadge}>
              <Text style={styles.playText}>▶ {pin.video_seconds ? `${pin.video_seconds}s` : ''}</Text>
            </View>
          ) : null}
          {showStatus && pin.status && pin.status !== 'approved' ? (
            <View style={[styles.status, { backgroundColor: pin.status === 'pending' ? colors.butter : colors.bubblegumSoft }]}>
              <Text style={styles.playText}>{pin.status === 'pending' ? '⏳ Being checked' : '✋ Not shown'}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {pin.title}
          </Text>
          <View style={styles.metaRow}>
            <View style={[styles.tag, { backgroundColor: CATEGORY_COLOR[pin.category] }]}>
              <Text style={styles.tagText}>{pin.category}</Text>
            </View>
            {pin.authorName ? (
              <Text style={styles.author} numberOfLines={1}>
                @{pin.authorName}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.card,
    borderWidth: borders.width,
    borderColor: borders.color,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  media: { width: '100%', backgroundColor: colors.bubblegumSoft, overflow: 'hidden' },
  // Explicit 100% size so the video really fills the frame on the web too.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  empty: { alignItems: 'center', justifyContent: 'center' },
  playBadge: {
    position: 'absolute',
    right: spacing.sm,
    top: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  status: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  playText: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.plum },
  info: { padding: spacing.sm, gap: spacing.xs },
  title: { fontFamily: fonts.bodyBold, fontSize: fontSizes.small + 1, color: colors.plum },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tag: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 1 },
  tagText: { fontFamily: fonts.bodyBold, fontSize: 11, color: colors.plum, textTransform: 'capitalize' },
  author: { flex: 1, fontFamily: fonts.body, fontSize: 12, color: colors.plumSoft },
});
