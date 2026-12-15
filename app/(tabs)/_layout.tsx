import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDriverMode } from '@/lib/session';
import { useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;
function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: string; size: number }) {
    return <Ionicons name={name} color={color} size={size} />;
  };
}

export default function TabsLayout() {
  const t = useTheme();
  // Keep the tab bar above the phone's own navigation buttons.
  const insets = useSafeAreaInsets();
  // Everyone sees the public tabs. Driver mode (switched on in Profile) swaps Near me and Save money
  // for the driving tabs; both stay one tap away on Home.
  const driver = useDriverMode() === true;
  const only = (show: boolean) => (show ? {} : { href: null });
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.dark ? t.accent : t.text,
        tabBarInactiveTintColor: t.quiet,
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line, height: 64 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: driver ? 12 : 13, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="today" options={{ title: 'Today', tabBarIcon: icon('today-outline'), ...only(driver) }} />
      <Tabs.Screen name="near" options={{ title: 'Near me', tabBarLabel: 'Near me', headerShown: true, headerStyle: { backgroundColor: t.bg }, headerTintColor: t.text, tabBarIcon: icon('location-outline'), ...only(!driver) }} />
      <Tabs.Screen name="save" options={{ title: 'Save money', tabBarIcon: icon('wallet-outline'), ...only(!driver) }} />
      <Tabs.Screen name="journey" options={{ title: 'Journeys', tabBarIcon: icon('navigate-outline'), ...only(driver) }} />
      <Tabs.Screen name="collections" options={{ title: 'Collect', tabBarIcon: icon('repeat-outline') }} />
      <Tabs.Screen name="earnings" options={{ title: 'Earnings', tabBarIcon: icon('cash-outline'), ...only(driver) }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
