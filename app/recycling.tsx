import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { findDropOffs, TAKES_LABEL, type DropOff, type Takes } from '@/lib/recycling';
import { navigateTo } from '@/lib/satnav';
import { repo } from '@/data/store';
import type { Vehicle } from '@/domain/types';
import { Screen } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const TAKES_ICON: Record<Takes, IconName> = {
  bags: 'bag-handle', cardboard: 'cube', glass: 'wine', cans: 'beer', clothes: 'shirt', centre: 'business',
};
const FILTERS: (Takes | 'all')[] = ['all', 'bags', 'cardboard', 'glass', 'centre'];

type State = { kind: 'loading' } | { kind: 'no-permission' } | { kind: 'error' } | { kind: 'ready'; list: DropOff[] };

export default function Recycling() {
  const t = useTheme();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [filter, setFilter] = useState<Takes | 'all'>('all');
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setState({ kind: 'no-permission' }); return; }
      const pos = (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }))
        ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      setState({ kind: 'ready', list: await findDropOffs(pos.coords.latitude, pos.coords.longitude) });
    } catch {
      setState({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
    (async () => {
      const [vs, id] = await Promise.all([repo.listVehicles(), repo.activeVehicleId()]);
      setVehicle(vs.find(v => v.id === id) ?? vs[0] ?? null);
    })().catch(() => undefined);
  }, [load]);

  const list = state.kind === 'ready' ? state.list.filter(d => filter === 'all' || d.takes.includes(filter)) : [];

  return (
    <Screen>
      <View style={{ backgroundColor: fixed.heroBg, borderRadius: 24, padding: space.l, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: fixed.packless, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="leaf" size={30} color={fixed.heroBg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: fixed.heroText, fontSize: 22, fontWeight: '900' }}>Drop off packaging</Text>
          <Text style={{ color: fixed.heroQuiet, fontSize: 14 }}>Recycling points near you, nearest first</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {FILTERS.map(f => {
          const on = f === filter;
          return (
            <Pressable
              key={f}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(f)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: 22, backgroundColor: on ? fixed.heroBg : 'transparent', borderWidth: 2, borderColor: on ? fixed.heroBg : t.line }}
            >
              {f !== 'all' && <Ionicons name={TAKES_ICON[f]} size={16} color={on ? fixed.heroAccent : t.text} />}
              <Text style={{ color: on ? fixed.heroAccent : t.text, fontWeight: '800', fontSize: 15 }}>{f === 'all' ? 'All' : TAKES_LABEL[f]}</Text>
            </Pressable>
          );
        })}
      </View>

      {state.kind === 'loading' && <ActivityIndicator size="large" color={t.text} style={{ marginTop: space.l }} />}
      {state.kind === 'no-permission' && <Note icon="location" text="Allow location to find recycling points near you." action="Try again" onPress={load} />}
      {state.kind === 'error' && <Note icon="cloud-offline" text="Couldn't reach the map right now." action="Try again" onPress={load} />}
      {state.kind === 'ready' && list.length === 0 && <Note icon="search" text="Nothing like that mapped within 5 miles." />}

      {list.map(d => (
        <Pressable
          key={d.id}
          accessibilityRole="button"
          accessibilityLabel={`Drive to ${d.name}, ${d.miles} miles`}
          onPress={() => void navigateTo({ name: d.name, lat: d.lat, lon: d.lon }, vehicle)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, opacity: pressed ? 0.85 : 1 })}
        >
          <View style={{ alignItems: 'center', minWidth: 52 }}>
            <Text style={{ color: t.text, fontSize: 22, fontWeight: '900' }}>{d.miles}</Text>
            <Text style={{ color: t.quiet, fontSize: 12, fontWeight: '700' }}>miles</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text numberOfLines={1} style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{d.name}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {d.takes.map(k => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: t.dark ? '#3A423F' : '#EEF0EA' }}>
                  <Ionicons name={TAKES_ICON[k]} size={13} color={t.text} />
                  <Text style={{ color: t.text, fontSize: 12, fontWeight: '700' }}>{TAKES_LABEL[k]}</Text>
                </View>
              ))}
            </View>
          </View>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="navigate" size={22} color={fixed.heroAccent} />
          </View>
        </Pressable>
      ))}

      {state.kind === 'ready' && (
        <Text style={{ color: t.quiet, fontSize: 12 }}>
          Map data © OpenStreetMap contributors. What each point takes is as mapped by volunteers, so check the signs when you get there.
        </Text>
      )}
    </Screen>
  );
}

function Note({ icon, text, action, onPress }: { icon: IconName; text: string; action?: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.s, padding: space.l }}>
      <Ionicons name={icon} size={36} color={t.quiet} />
      <Text style={{ color: t.text, fontSize: 16, textAlign: 'center' }}>{text}</Text>
      {action && onPress && (
        <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingHorizontal: 20, minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 2, borderColor: t.line }}>
          <Text style={{ color: t.text, fontWeight: '800' }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}
