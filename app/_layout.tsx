import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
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
          <Stack.Screen name="collect/new" options={{ title: 'Log a collection', presentation: 'modal' }} />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
