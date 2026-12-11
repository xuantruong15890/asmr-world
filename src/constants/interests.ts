/**
 * Interest tiles shown during sign-up (spec: "Profile name and interests").
 * The slugs match the rows seeded into public.interests by the first migration.
 */
export const INTERESTS = [
  { slug: 'fluffy-slime', label: 'Fluffy slime', emoji: '☁️' },
  { slug: 'clear-slime', label: 'Clear slime', emoji: '💧' },
  { slug: 'butter-slime', label: 'Butter slime', emoji: '🧈' },
  { slug: 'crunchy-slime', label: 'Crunchy slime', emoji: '🍪' },
  { slug: 'squishies', label: 'Squishies', emoji: '🍡' },
  { slug: 'paper-squishies', label: 'Paper squishies', emoji: '📄' },
  { slug: 'asmr-sounds', label: 'ASMR sounds', emoji: '🎧' },
  { slug: 'satisfying-clips', label: 'Satisfying clips', emoji: '✨' },
  { slug: 'glitter-and-charms', label: 'Glitter and charms', emoji: '💎' },
  { slug: 'easy-for-beginners', label: 'Easy for beginners', emoji: '🌱' },
] as const;

export const MIN_INTERESTS = 3;

/** Already ticked on the sign-up interests screen, so most people just tap "Next". */
export const SUGGESTED_INTERESTS = ['fluffy-slime', 'squishies', 'asmr-sounds'] as const;

/** Feed tabs on Home (spec: "Home feed"). "Following" comes later, once follows exist. */
export const FEED_TABS = [
  { label: 'For You', category: null },
  { label: 'Slime', category: 'slime' },
  { label: 'Squishy', category: 'squishy' },
  { label: 'ASMR', category: 'asmr' },
] as const;

/** Pin categories a creator can pick. */
export const CATEGORIES = [
  { value: 'slime', label: 'Slime' },
  { value: 'squishy', label: 'Squishy' },
  { value: 'asmr', label: 'ASMR' },
  { value: 'other', label: 'Other craft' },
] as const;

/** Fixed cute reactions (spec: "Reactions"). */
export const REACTIONS = [
  { kind: 'heart', label: 'Heart' },
  { kind: 'sparkle', label: 'Sparkle' },
  { kind: 'made_it', label: 'I made it!' },
] as const;

/** Longest video a pin can have, in seconds. */
export const MAX_VIDEO_SECONDS = 90;

/** Every video is shown in one portrait frame (3:4), filled edge to edge, in the feed, on the pin page and on Create. */
export const VIDEO_FRAME_ASPECT = 3 / 4;
/** Widest the video frame gets on big screens (desktop web), so it never turns into a wide box. */
export const VIDEO_FRAME_MAX_WIDTH = 420;
