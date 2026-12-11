/**
 * Interest tiles shown during sign-up (spec: "Profile name and interests").
 * The slugs match the rows seeded into public.interests by the first migration.
 */
export const INTERESTS = [
  { slug: 'fluffy-slime', label: 'Fluffy slime' },
  { slug: 'clear-slime', label: 'Clear slime' },
  { slug: 'butter-slime', label: 'Butter slime' },
  { slug: 'crunchy-slime', label: 'Crunchy slime' },
  { slug: 'squishies', label: 'Squishies' },
  { slug: 'paper-squishies', label: 'Paper squishies' },
  { slug: 'asmr-sounds', label: 'ASMR sounds' },
  { slug: 'satisfying-clips', label: 'Satisfying clips' },
  { slug: 'glitter-and-charms', label: 'Glitter and charms' },
  { slug: 'easy-for-beginners', label: 'Easy for beginners' },
] as const;

export const MIN_INTERESTS = 3;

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
