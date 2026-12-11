/** Word lists kids use to build a safe username (spec: generated usernames). */
export const NAME_WORDS_A = [
  'Glitter',
  'Bubbly',
  'Fluffy',
  'Sparkly',
  'Squishy',
  'Sunny',
  'Jelly',
  'Cozy',
  'Rainbow',
  'Minty',
  'Peachy',
  'Cloudy',
] as const;

export const NAME_WORDS_B = [
  'Panda',
  'Bunny',
  'Kitty',
  'Puppy',
  'Unicorn',
  'Bear',
  'Fox',
  'Duck',
  'Frog',
  'Koala',
  'Mochi',
  'Otter',
] as const;

/** Sticker avatars: never a face photo. */
export const AVATAR_STICKERS = ['🍓', '🌈', '⭐', '🍭', '🦄', '🐼', '🧁', '🫧', '🌸', '🐸'] as const;

export const AVATAR_COLORS = [
  { label: 'Pink', value: '#FFD6E6' },
  { label: 'Lavender', value: '#C8B6FF' },
  { label: 'Mint', value: '#A8E6CF' },
  { label: 'Butter', value: '#FFE89A' },
  { label: 'Sky', value: '#A0D8FF' },
] as const;

// A small starter list. A real word filter (and human review) should replace this before launch.
const BLOCKED_PARTS = ['admin', 'moderator', 'official', 'sex', 'kill', 'hate', 'fuck', 'shit', 'bitch', 'nazi'];

/** Same shape rule as the database: 3-24 letters, numbers or _. */
export function isNameAllowed(name: string): boolean {
  if (!/^[A-Za-z0-9_]{3,24}$/.test(name)) return false;
  const lower = name.toLowerCase();
  return !BLOCKED_PARTS.some((w) => lower.includes(w));
}
