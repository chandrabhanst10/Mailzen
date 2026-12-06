import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { ToastProvider } from '@/components/Toast';
import { GlobalBanners } from '@/components/GlobalBanners';
import { isApiError } from '@/api/errors';
import { AuthProvider, useAuth } from '@/lib/auth';
import { LockProvider, useLock } from '@/lib/lock';
import { colors } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();

export const unstable_settings = { anchor: '(tabs)' };

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Do not retry auth or validation errors; the client already retries network failures once.
      retry: (count, err) =>
        count < 1 && !(isApiError(err) && err.status >= 400 && err.status < 500),
    },
  },
});

function RootNavigator() {
  const { status } = useAuth();
  const { ready, locked } = useLock();
  const loading = status === 'loading' || !ready;

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;
  const signedIn = status === 'signedIn';

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn} redirectTo="/">
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && locked} redirectTo={signedIn ? '/' : '/login'}>
        <Stack.Screen name="lock" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !locked} redirectTo={signedIn ? '/lock' : '/login'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="preview" />
        <Stack.Screen name="designations" />
        <Stack.Screen name="templates/index" />
        <Stack.Screen name="templates/[id]" />
        <Stack.Screen name="mail-connection" />
        <Stack.Screen name="security" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="resume" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  if (!fontsLoaded && fontError === null) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <LockProvider>
            <ToastProvider>
              <StatusBar style="dark" />
              <RootNavigator />
              <GlobalBanners />
            </ToastProvider>
          </LockProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
