import { Stack } from 'expo-router';

import { theme } from '@/theme';

export const unstable_settings = {
  initialRouteName: 'welcome',
};

/**
 * Sign-up flow, no email: about you (birth year + ready-made name) →
 * interests (3 already ticked) → secret passcode (6 numbers, typed twice),
 * then a guest account is made and the feed opens. Profile name + passcode
 * is how they sign back in. Kids 10-12 add one step, a grown-up's email
 * (account screen), and see "Ask a grown-up" before the feed. Accounts can be saved with an email
 * later on the Me page. Signing in skips straight to whatever is unfinished.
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
      <Stack.Screen name="about-you" options={{ title: 'Join Tingles' }} />
      <Stack.Screen name="interests" options={{ title: 'Join Tingles' }} />
      <Stack.Screen name="passcode" options={{ title: 'Join Tingles' }} />
      <Stack.Screen name="account" options={{ title: 'Join Tingles' }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="parent-consent" options={{ title: 'Ask a grown-up', headerBackVisible: false }} />
    </Stack>
  );
}
