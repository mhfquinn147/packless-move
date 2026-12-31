import { useEffect } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ensureStarterVehicle } from '@/data/store';
import { useDriverMode } from '@/lib/session';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const t = useTheme();
  // Read once at start so the car screen knows whether driver mode is on.
  const driver = useDriverMode();

  useEffect(() => {
    ensureStarterVehicle().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {driver === undefined ? (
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
          <Stack.Screen name="journey/[id]" options={{ title: 'Journey' }} />
          <Stack.Screen name="vehicle" options={{ title: 'Vehicle' }} />
          <Stack.Screen name="stop/add" options={{ title: 'Add a stop', presentation: 'modal' }} />
          <Stack.Screen name="stop/[id]" options={{ title: 'Stop' }} />
          <Stack.Screen name="recycling" options={{ title: 'Near me' }} />
          <Stack.Screen name="dropoff" options={{ title: 'Drop-off run' }} />
          <Stack.Screen name="errands" options={{ title: 'Errand run' }} />
          <Stack.Screen name="reuse" options={{ title: 'Reuse Index' }} />
          <Stack.Screen name="collect/new" options={{ title: 'Log a collection', presentation: 'modal' }} />
          <Stack.Screen name="collect/note" options={{ title: 'Transfer note' }} />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}

/** If a screen hits an error, show what went wrong (to screenshot) instead of closing the app. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <View style={{ flex: 1, padding: 24, paddingTop: 64, gap: 16, backgroundColor: '#F7F8F4' }}>
      <Text style={{ fontSize: 26, fontWeight: '800', color: '#202624' }}>Something went wrong</Text>
      <Text style={{ fontSize: 16, color: '#202624' }}>Screenshot this and send it to Claude, then tap Try again.</Text>
      <Text selectable style={{ fontFamily: 'monospace', fontSize: 12, color: '#9A3412' }}>{`${error.name}: ${error.message}\n${(error.stack ?? '').slice(0, 1200)}`}</Text>
      <Pressable accessibilityRole="button" onPress={() => { void retry(); }} style={{ backgroundColor: '#202624', borderRadius: 18, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#A3E635', fontSize: 18, fontWeight: '800' }}>Try again</Text>
      </Pressable>
    </View>
  );
}
