import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/theme';

type Props = {
  title: string;
  /** One line on what this screen will do, taken from the product spec. */
  description: string;
  children?: ReactNode;
};

/**
 * Temporary screen used while the app is only scaffolded.
 * Each route renders one of these until its real feature is built.
 */
export function PlaceholderScreen({ title, description, children }: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.mochi} accessibilityLabel="Mochi the slime mascot">
            ( ˘ ³˘)♥
          </Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Coming soon</Text>
          </View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.cream,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  card: {
    backgroundColor: theme.colors.white,
    borderRadius: theme.radii.card,
    borderWidth: theme.borders.width,
    borderColor: theme.borders.color,
    padding: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.md,
    ...theme.shadows.card,
  },
  mochi: {
    fontSize: theme.fontSizes.hero,
    color: theme.colors.bubblegum,
  },
  title: {
    fontFamily: theme.fonts.heading,
    fontSize: theme.fontSizes.title,
    color: theme.colors.plum,
    textAlign: 'center',
  },
  description: {
    fontFamily: theme.fonts.body,
    fontSize: theme.fontSizes.body,
    color: theme.colors.plumSoft,
    textAlign: 'center',
  },
  badge: {
    backgroundColor: theme.colors.butter,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  badgeText: {
    fontFamily: theme.fonts.bodyBold,
    fontSize: theme.fontSizes.small,
    color: theme.colors.plum,
  },
});
