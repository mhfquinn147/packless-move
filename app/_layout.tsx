import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ensureStarterVehicle } from '@/data/store';
import { getMode, type Mode } from '@/lib/session';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const t = useTheme();
  const [mode, setMode] = useState<Mode | undefined>(undefined);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    ensureStarterVehicle().catch(() => undefined);
  }, []);

  // Re-check the sign-in state whenever the route changes (sign in and sign out both move screens).
  useEffect(() => {
    getMode().then(setMode).catch(() => setMode(null));
  }, [segments]);

  useEffect(() => {
    if (mode === undefined) return;
    const onSignIn = segments[0] === 'sign-in';
    if (!mode && !onSignIn) router.replace('/sign-in');
    if (mode && onSignIn) router.replace('/');
  }, [mode, segments, router]);

  return (
    <SafeAreaProvider>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {mode === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
          <ActivityIndicator color={t.text} />
        </View>
      ) : (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: t.bg },
            headerTintColor: t.text,
            contentStyle: { backgroundColor: t.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
          <Stack.Screen name="journey/[id]" options={{ title: 'Journey' }} />
          <Stack.Screen name="vehicle" options={{ title: 'Vehicle' }} />
          <Stack.Screen name="stop/add" options={{ title: 'Add a stop', presentation: 'modal' }} />
          <Stack.Screen name="stop/[id]" options={{ title: 'Stop' }} />
          <Stack.Screen name="recycling" options={{ title: 'Near me' }} />
          <Stack.Screen name="collect/new" options={{ title: 'Log a collection', presentation: 'modal' }} />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
