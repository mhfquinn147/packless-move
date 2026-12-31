import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { here } from '@/lib/here';
import { findNear, TAKES_LABEL, type DropOff, type NearKind, type Takes } from '@/lib/recycling';
import { navigateTo } from '@/lib/satnav';
import { repo } from '@/data/store';
import type { Vehicle } from '@/domain/types';
import { Screen } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const TAKES_ICON: Record<Takes, IconName> = {
  bags: 'bag-handle', cardboard: 'cube', glass: 'wine', cans: 'beer', clothes: 'shirt', garden: 'flower', batteries: 'battery-half', charity: 'heart', parcels: 'mail', centre: 'business', foodbank: 'basket', warm: 'flame', point: 'grid',
};
const FILTERS: (Takes | 'all')[] = ['all', 'bags', 'cardboard', 'glass', 'garden', 'batteries', 'centre'];

const KINDS: { kind: NearKind; label: string; icon: IconName; title: string; sub: string; empty: string }[] = [
  { kind: 'recycling', label: 'Recycling', icon: 'leaf', title: 'Drop off packaging', sub: 'Recycling points near you, nearest first', empty: 'Nothing like that mapped within 5 miles.' },
  { kind: 'foodbank', label: 'Food banks', icon: 'basket', title: 'Food banks', sub: 'Opening times vary, check before you go', empty: 'No food banks mapped within 10 miles.' },
  { kind: 'warm', label: 'Warm spaces', icon: 'flame', title: 'Warm spaces', sub: 'Libraries and community centres near you', empty: 'No libraries or community centres mapped within 5 miles.' },
  { kind: 'charity', label: 'Charity shops', icon: 'heart', title: 'Charity shops', sub: 'Donate clothes, books and homeware', empty: 'No charity shops mapped within 5 miles.' },
  { kind: 'point', label: 'Reuse Crew Points', icon: 'grid', title: 'Reuse Crew Points', sub: 'Local shops that pass packaging on', empty: 'Reuse Crew Points are starting soon.' },
];

type State = { kind: 'loading' } | { kind: 'no-permission' } | { kind: 'no-position' } | { kind: 'error' } | { kind: 'ready'; list: DropOff[] };

export default function Recycling() {
  const t = useTheme();
  const params = useLocalSearchParams<{ what?: string; take?: string }>();
  const navigation = useNavigation();
  const [what, setWhat] = useState<NearKind>(params.what === 'foodbank' || params.what === 'warm' || params.what === 'charity' || params.what === 'point' ? params.what : 'recycling');
  const info = KINDS.find(k => k.kind === what) ?? KINDS[0]!;
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [filter, setFilter] = useState<Takes | 'all'>(FILTERS.find(f => f === params.take) ?? 'all');
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  const asked = useRef(0);
  const [slow, setSlow] = useState(false);
  const load = useCallback(async () => {
    // Only the newest search may change the screen (switching tabs mid-search).
    const n = ++asked.current;
    const mine = (st: State) => { if (n === asked.current) setState(st); };
    setState({ kind: 'loading' });
    setSlow(false);
    const slowTimer = setTimeout(() => { if (n === asked.current) setSlow(true); }, 8000);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { mine({ kind: 'no-permission' }); return; }
      // here() never waits more than about 14 seconds for a position.
      const at = await here();
      if (!at) { mine({ kind: 'no-position' }); return; }
      const list = await Promise.race([
        findNear(what, at.lat, at.lon),
        new Promise<never>((_, no) => setTimeout(() => no(new Error('slow')), 40000)),
      ]);
      mine({ kind: 'ready', list });
    } catch {
      mine({ kind: 'error' });
    } finally {
      clearTimeout(slowTimer);
    }
  }, [what]);

  useEffect(() => { navigation.setOptions({ title: info.title }); }, [info.title, navigation]);

  useEffect(() => {
    void load();
    (async () => {
      const [vs, id] = await Promise.all([repo.listVehicles(), repo.activeVehicleId()]);
      setVehicle(vs.find(v => v.id === id) ?? vs[0] ?? null);
    })().catch(() => undefined);
  }, [load]);

  const list = state.kind === 'ready' ? state.list.filter(d => what !== 'recycling' || filter === 'all' || d.takes.includes(filter)) : [];

  return (
    <Screen>
      <View style={{ backgroundColor: fixed.heroBg, borderRadius: 24, padding: space.l, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: fixed.packless, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={info.icon} size={30} color={fixed.heroBg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: fixed.heroText, fontSize: 22, fontWeight: '900' }}>{info.title}</Text>
          <Text style={{ color: fixed.heroQuiet, fontSize: 14 }}>{info.sub}</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {KINDS.map(k => {
          const on = k.kind === what;
          return (
            <Pressable
              key={k.kind}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => { setWhat(k.kind); setFilter('all'); }}
              style={{ flexGrow: 1, flexBasis: '45%', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 64, borderRadius: 18, backgroundColor: on ? fixed.packless : t.surface, borderWidth: 2, borderColor: on ? fixed.packless : t.line }}
            >
              <Ionicons name={k.icon} size={22} color={on ? fixed.heroBg : t.text} />
              <Text numberOfLines={1} style={{ color: on ? fixed.heroBg : t.text, fontWeight: '800', fontSize: 13 }}>{k.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {what === 'recycling' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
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
      </View>}

      {state.kind === 'loading' && <ActivityIndicator size="large" color={t.text} style={{ marginTop: space.l }} />}
      {state.kind === 'no-permission' && <Note icon="location" text="Allow location to find places near you." action="Try again" onPress={load} />}
      {state.kind === 'error' && <Note icon="cloud-offline" text="Couldn't reach the map right now." action="Try again" onPress={load} />}
      {state.kind === 'no-position' && <Note icon="locate" text="Can't find where you are. Check location is on, then try again." action="Try again" onPress={load} />}
      {state.kind === 'loading' && slow && <Text style={{ color: t.quiet, fontSize: 15, textAlign: 'center' }}>The free map is slow right now, still looking…</Text>}
      {state.kind === 'ready' && list.length === 0 && <Note icon="search" text={info.empty} />}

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
            {d.askInside && <Text style={{ color: t.text, fontSize: 14, fontWeight: '700' }}>Ask inside: most big stores have a bin.</Text>}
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

      {state.kind === 'ready' && list.length > 0 && (
        <Text style={{ color: t.quiet, fontSize: 12 }}>
          {what === 'point' ? 'Reuse Crew Points are local shops that keep spare packaging for anyone to take.' : `Map data © OpenStreetMap contributors. ${what === 'foodbank' ? 'Opening times vary, so check before you go.' : what === 'charity' ? 'Opening times vary, and some shops can’t take every kind of donation, so check first.' : what === 'warm' ? 'Many libraries and community centres open as free warm spaces in winter. Not all of them do, so check times with the place or your council before you go.' : 'What each point takes is as mapped by volunteers, so check the signs when you get there.'}`}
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
