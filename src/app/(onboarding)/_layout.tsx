import { Stack } from 'expo-router';

import { theme } from '@/theme';

export const unstable_settings = {
  initialRouteName: 'welcome',
};

/**
 * Sign-up flow: welcome → age gate → account → profile name → (kids: ask a
 * grown-up) → interests. Signing in skips straight to whatever is unfinished.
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
      <Stack.Screen name="age-gate" options={{ title: 'Welcome' }} />
      <Stack.Screen name="account" options={{ title: 'Make your account' }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="profile-name" options={{ title: 'Your name', headerBackVisible: false }} />
      <Stack.Screen name="parent-consent" options={{ title: 'Ask a grown-up', headerBackVisible: false }} />
      <Stack.Screen name="interests" options={{ title: 'What do you love?' }} />
    </Stack>
  );
}
