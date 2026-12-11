import { Stack } from 'expo-router';

import { theme } from '@/theme';

export const unstable_settings = {
  initialRouteName: 'welcome',
};

/**
 * Sign-up flow, 3 steps: about you (birth year + ready-made name) → interests
 * (3 already ticked) → account (email + password), then the feed opens.
 * Kids 10-12 see "Ask a grown-up" before the feed. Signing in skips straight
 * to whatever is unfinished.
 */
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerTintColor: theme.colors.plum,
        headerTitleStyle: { fontFamily: theme.fonts.heading },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.colors.cream },
        contentStyle: { backgroundColor: theme.colors.cream },
        headerBackButtonDisplayMode: 'minimal',
      }}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="about-you" options={{ title: 'Join ASMR World' }} />
      <Stack.Screen name="interests" options={{ title: 'Join ASMR World' }} />
      <Stack.Screen name="account" options={{ title: 'Join ASMR World' }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="parent-consent" options={{ title: 'Ask a grown-up', headerBackVisible: false }} />
    </Stack>
  );
}
