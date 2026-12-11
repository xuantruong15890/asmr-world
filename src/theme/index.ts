/**
 * ASMR World kawaii theme.
 * Values come from the "Kawaii visual direction" section of the v1 product spec.
 * Every screen should read colors, fonts, sizes and corners from here,
 * never hard-code them.
 */

export const colors = {
  /** Main buttons, active tab, hearts */
  bubblegum: '#FF8FB8',
  /** Secondary buttons, Slime tag */
  lavender: '#C8B6FF',
  /** Success, "I made it", Squishy tag */
  mint: '#A8E6CF',
  /** Highlights, badges, ASMR tag */
  butter: '#FFE89A',
  /** Links, info, Tutorial tag */
  sky: '#A0D8FF',
  /** App background */
  cream: '#FFF8F2',
  /** Body text (softer than black) */
  plum: '#5B4A6B',

  // Derived helpers
  white: '#FFFFFF',
  plumSoft: '#8C7C9B',
  bubblegumSoft: '#FFD6E6',
  outline: '#5B4A6B',
  danger: '#FF7A8A',
} as const;

/** Colors for the category tags shown on pins and feed tabs. */
export const tagColors = {
  slime: colors.lavender,
  squishy: colors.mint,
  asmr: colors.butter,
  tutorial: colors.sky,
} as const;

/** Font family names, loaded in src/app/_layout.tsx. */
export const fonts = {
  heading: 'Baloo2_700Bold',
  headingMedium: 'Baloo2_600SemiBold',
  body: 'Nunito_400Regular',
  bodyBold: 'Nunito_700Bold',
} as const;

/** Large sizes on purpose: many readers are 10 to 12 years old. */
export const fontSizes = {
  small: 14,
  body: 17,
  large: 20,
  title: 26,
  hero: 34,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

/** 20 to 28 px corners on cards, pill buttons. */
export const radii = {
  sm: 12,
  card: 24,
  cardLarge: 28,
  pill: 999,
} as const;

/** Chunky 2 px outlines. */
export const borders = {
  width: 2,
  color: colors.outline,
} as const;

/** Soft drop shadow for cards. */
export const shadows = {
  card: {
    shadowColor: colors.plum,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
} as const;

export const theme = {
  colors,
  tagColors,
  fonts,
  fontSizes,
  spacing,
  radii,
  borders,
  shadows,
} as const;

export type Theme = typeof theme;
