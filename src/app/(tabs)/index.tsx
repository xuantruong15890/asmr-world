import { Link } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { FEED_TABS } from '@/constants/interests';
import { isSupabaseConfigured } from '@/lib/supabase';
import { theme } from '@/theme';

export default function HomeScreen() {
  return (
    <PlaceholderScreen
      title="ASMR World"
      description={`Masonry feed of pins with tabs: ${FEED_TABS.join(', ')}. "For You" is ranked by the interests picked at sign-up.`}>
      <Text style={styles.status}>
        {isSupabaseConfigured ? 'Connected to Supabase settings ✓' : 'Supabase keys missing: see README'}
      </Text>
      <Link href="/(onboarding)/age-gate" style={styles.link}>
        Preview sign-up screens
      </Link>
      <Link href="/pin/example" style={styles.link}>
        Preview a pin
      </Link>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  status: {
    fontFamily: theme.fonts.body,
    fontSize: theme.fontSizes.small,
    color: theme.colors.plumSoft,
  },
  link: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: theme.fontSizes.body,
    color: theme.colors.plum,
    backgroundColor: theme.colors.sky,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    overflow: 'hidden',
  },
});
