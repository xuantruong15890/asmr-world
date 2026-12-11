import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/theme';

const { colors, fonts, fontSizes, spacing, radii, borders } = theme;

/** Full-page scrolling screen with cream background and safe area. */
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: ('top' | 'bottom')[];
}) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, center }: { children: ReactNode; center?: boolean }) {
  return <Text style={[styles.title, center && { textAlign: 'center' }]}>{children}</Text>;
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text style={styles.heading}>{children}</Text>;
}

export function Body({ children, soft, center }: { children: ReactNode; soft?: boolean; center?: boolean }) {
  return (
    <Text style={[styles.body, soft && { color: colors.plumSoft }, center && { textAlign: 'center' }]}>{children}</Text>
  );
}

export function Mochi({ size = fontSizes.hero }: { size?: number }) {
  return (
    <Text style={{ fontSize: size, color: colors.bubblegum, textAlign: 'center' }} accessibilityLabel="Mochi the slime">
      ( ˘ ³˘)♥
    </Text>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', disabled, loading, style }: ButtonProps) {
  const bg =
    variant === 'primary'
      ? colors.bubblegum
      : variant === 'secondary'
        ? colors.lavender
        : variant === 'danger'
          ? colors.danger
          : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        variant === 'ghost' && { borderWidth: 0 },
        style,
      ]}>
      {loading ? <ActivityIndicator color={colors.plum} /> : <Text style={styles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color = colors.bubblegumSoft,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? color : colors.white, opacity: pressed ? 0.8 : 1 },
        selected && { borderColor: colors.plum },
      ]}>
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.plumSoft} {...props} style={[styles.input, props.style]} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Banner({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' | 'ok' }) {
  const bg = { info: colors.sky, warn: colors.butter, error: colors.bubblegumSoft, ok: colors.mint }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Text style={styles.bannerText}>{children}</Text>
    </View>
  );
}

export function Row({ children, wrap, style }: { children: ReactNode; wrap?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>;
}

/** "Step 2 of 3" dots at the top of the sign-up screens. */
export function ProgressDots({ step, total }: { step: number; total: number }) {
  return (
    <View
      style={styles.dots}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${total}`}
      accessibilityValue={{ min: 1, max: total, now: step }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.dot, i < step && styles.dotOn, i === step - 1 && styles.dotNow]} />
      ))}
      <Text style={styles.hint}>
        Step {step} of {total}
      </Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: spacing.xl, alignItems: 'center' }}>
      <ActivityIndicator color={colors.bubblegum} size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.title, color: colors.plum },
  heading: { fontFamily: fonts.headingMedium, fontSize: fontSizes.large, color: colors.plum },
  body: { fontFamily: fonts.body, fontSize: fontSizes.body, color: colors.plum, lineHeight: 24 },
  button: {
    minHeight: 52,
    borderRadius: radii.pill,
    borderWidth: borders.width,
    borderColor: borders.color,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.plum },
  chip: {
    borderRadius: radii.pill,
    borderWidth: borders.width,
    borderColor: colors.bubblegumSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipText: { fontFamily: fonts.bodyBold, fontSize: fontSizes.small, color: colors.plum },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.card,
    borderWidth: borders.width,
    borderColor: borders.color,
    padding: spacing.md,
    gap: spacing.sm,
    ...theme.shadows.card,
  },
  label: { fontFamily: fonts.bodyBold, fontSize: fontSizes.body, color: colors.plum },
  hint: { fontFamily: fonts.body, fontSize: fontSizes.small, color: colors.plumSoft },
  input: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: borders.width,
    borderColor: colors.bubblegumSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    color: colors.plum,
  },
  banner: { borderRadius: radii.sm, padding: spacing.md },
  bannerText: { fontFamily: fonts.bodyBold, fontSize: fontSizes.small, color: colors.plum, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dots: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bubblegumSoft },
  dotOn: { backgroundColor: colors.bubblegum },
  dotNow: { width: 24 },
});
