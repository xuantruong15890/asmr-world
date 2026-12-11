/** Product id of Premium, the same in App Store Connect and Play Console. */
export const PREMIUM_PRODUCT_ID = process.env.EXPO_PUBLIC_PREMIUM_PRODUCT_ID || 'premium_3_years';

/** Premium plan from the spec: paid once, lasts 3 years, no auto-renew. */
export const PREMIUM = {
  priceLabel: '1,000,000 VND',
  years: 3,
  /** Reminders start this many days before Premium ends. */
  reminderDays: 30,
} as const;

/**
 * Friendly renewal reminder (spec: 30 days before and on expiry, no pushy upsell).
 * Returns null when no reminder is due.
 */
export function premiumReminder(expiresAt: string | null, now = new Date()): string | null {
  if (!expiresAt) return null;
  const end = new Date(expiresAt);
  const daysLeft = Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
  if (daysLeft <= 0 && daysLeft > -PREMIUM.reminderDays) {
    return 'Your Premium has ended. You can renew it any time from the Premium page.';
  }
  if (daysLeft > 0 && daysLeft <= PREMIUM.reminderDays) {
    return `Your Premium ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`;
  }
  return null;
}
