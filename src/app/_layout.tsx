import { Baloo2_600SemiBold, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { Nunito_400Regular, Nunito_700Bold, useFonts } from '@expo-google-fonts/nunito';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useNetworkState } from 'expo-network';
import { useEffect } from 'react';

import { OfflineScreen } from '@/components/OfflineScreen';
import { AuthProvider, useAuth } from '@/lib/auth';

import { theme } from '@/theme';

SplashScreen.preventAutoHideAsync();
const hideSplash = () => {
  SplashScreen.hideAsync();
};

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.colors.bubblegum,
    background: theme.colors.cream,
    card: theme.colors.cream,
    text: theme.colors.plum,
    border: theme.colors.bubblegumSoft,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Baloo2_600SemiBold,
    Baloo2_700Bold,
    Nunito_400Regular,
    Nunito_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="dark" />
      <AuthProvider>
        <RootNavigator onReady={hideSplash} />
      </AuthProvider>
    </ThemeProvider>
  );
}

/**
 * Signed-out users (or users who have not finished sign-up) only see the
 * onboarding screens, plus watch-only mode (published pins, no account).
 * Everyone else sees the app. With no internet the app
 * shows the "No internet" screen (Premium members can open offline boards).
 */
function RootNavigator({ onReady }: { onReady: () => void }) {
  const { loading, isOnboarded, isModerator } = useAuth();
  const network = useNetworkState();

  useEffect(() => {
    if (!loading) onReady();
  }, [loading, onReady]);

  if (loading) return null;

  if (network.isInternetReachable === false) {
    return <OfflineScreen />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.cream },
        headerTintColor: theme.colors.plum,
        headerTitleStyle: { fontFamily: theme.fonts.heading },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.colors.cream },
      }}>
      <Stack.Protected guard={isOnboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="pin/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="board/[id]" options={{ headerShown: true, title: 'Board' }} />
        <Stack.Screen name="premium" options={{ presentation: 'modal', headerShown: true, title: 'Premium' }} />
        <Stack.Protected guard={isModerator}>
          <Stack.Screen name="moderation" options={{ headerShown: true, title: 'Safety check' }} />
        </Stack.Protected>
      </Stack.Protected>
      {/* Opened from the parent consent email: no sign-in needed. */}
      <Stack.Screen name="grown-up" />
      <Stack.Protected guard={!isOnboarded}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      {/* Watch-only mode: no account. Members are sent to the full app. */}
      <Stack.Screen name="watch/index" />
      <Stack.Screen name="watch/[id]" options={{ headerShown: true, title: '' }} />
    </Stack>
  );
}
