import { Stack } from 'expo-router';

import { theme } from '@/theme';

/** Sign-up flow: age gate, profile name, interests, then parent consent for kids. */
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerTintColor: theme.colors.plum,
        headerTitleStyle: { fontFamily: theme.fonts.heading },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.colors.cream },
        contentStyle: { backgroundColor: theme.colors.cream },
      }}>
      <Stack.Screen name="age-gate" options={{ title: 'Welcome' }} />
      <Stack.Screen name="profile-name" options={{ title: 'Your name' }} />
      <Stack.Screen name="interests" options={{ title: 'What do you love?' }} />
      <Stack.Screen name="parent-consent" options={{ title: 'Ask a grown-up' }} />
    </Stack>
  );
}
