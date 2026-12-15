import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import type { Vehicle } from '@/domain/types';
import { planDropOffRun, type DropOffRun } from '@/domain/dropoff';
import { loadOverview } from '@/data/store';
import { findDropOffs, findErrandPlaces, TAKES_LABEL, type Takes } from '@/lib/recycling';
import { navigateTo } from '@/lib/satnav';
import { askForPickUp, CONTACT_EMAIL } from '@/lib/contact';
import { hoursLine } from '@/domain/hours';
import { BigButton, Body, Screen, Title } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;
const CHOICES: { take: Takes; label: string; icon: IconName }[] = [
  { take: 'bags', label: 'Soft plastics and pouches', icon: 'bag-handle' },
  { take: 'glass', label: 'Glass', icon: 'wine' },
  { take: 'cardboard', label: 'Cardboard and paper', icon: 'cube' },
  { take: 'cans', label: 'Cans', icon: 'beer' },
  { take: 'clothes', label: 'Clothes and shoes', icon: 'shirt' },
  { take: 'charity', label: 'Charity shop', icon: 'heart' },
  { take: 'parcels', label: 'Parcel returns', icon: 'mail' },
  { take: 'garden', label: 'Garden waste', icon: 'flower' },
  { take: 'batteries', label: 'Batteries', icon: 'battery-half' },
  { take: 'centre', label: 'The tip (recycling centre)', icon: 'business' },
];

type State = { kind: 'choose' } | { kind: 'planning' } | { kind: 'no-location' } | { kind: 'error' } | { kind: 'ready'; run: DropOffRun };

/** Drop-off run: tick what you've got, get the fewest nearest places in driving order, go. */
export default function DropOffRunScreen() {
  const t = useTheme();
  const [picked, setPicked] = useState<Takes[]>([]);
  const [state, setState] = useState<State>({ kind: 'choose' });
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [leg, setLeg] = useState(0);

  useEffect(() => { loadOverview().then(o => setVehicle(o.vehicle)).catch(() => undefined); }, []);

  function toggle(k: Takes) {
    setPicked(p => (p.includes(k) ? p.filter(x => x !== k) : [...p, k]));
    setState({ kind: 'choose' });
  }

  async function plan() {
    setState({ kind: 'planning' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setState({ kind: 'no-location' }); return; }
      const pos = (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const { latitude: la, longitude: lo } = pos.coords;
      const needRecycling = picked.some(k => k !== 'charity' && k !== 'parcels');
      const [recycling, errands] = await Promise.all([
        needRecycling ? findDropOffs(la, lo, 16000) : Promise.resolve([]),
        findErrandPlaces(picked, la, lo).catch(() => []),
      ]);
      const places = [...recycling, ...errands];
      setLeg(0);
      setState({ kind: 'ready', run: planDropOffRun(places, picked, pos.coords.latitude, pos.coords.longitude) });
    } catch {
      setState({ kind: 'error' });
    }
  }

  async function go(i: number) {
    if (state.kind !== 'ready') return;
    const l = state.run.legs[i];
    if (!l) return;
    setLeg(i);
    const r = await navigateTo({ name: l.place.name, address: l.drop.map(d => TAKES_LABEL[d]).join(', '), lat: l.place.lat, lon: l.place.lon }, vehicle);
    // Arrived: straight on to the next drop-off.
    if (r === 'arrived' && state.run.legs[i + 1]) void go(i + 1);
  }

  return (
    <Screen>
      <Title>Drop-off run</Title>
      <Body quiet>Tick what's in the boot. We'll find the fewest, nearest places that take it, in driving order.</Body>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {CHOICES.map(c => {
          const on = picked.includes(c.take);
          return (
            <Pressable
              key={c.take}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(c.take)}
              style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m, borderRadius: 18, borderWidth: 2, borderColor: on ? fixed.heroBg : t.line, backgroundColor: on ? fixed.heroBg : t.surface, opacity: pressed ? 0.85 : 1 })}
            >
              <Ionicons name={on ? 'checkmark-circle' : c.icon} size={22} color={on ? fixed.heroAccent : t.text} />
              <Text style={{ flex: 1, minWidth: 0, color: on ? fixed.heroText : t.text, fontSize: 15, fontWeight: '700' }}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <BigButton label={state.kind === 'planning' ? 'Finding places…' : 'Plan my run'} disabled={picked.length === 0 || state.kind === 'planning'} onPress={() => void plan()} />

      {state.kind === 'planning' && <ActivityIndicator color={t.text} />}
      {state.kind === 'no-location' && <Body>Turn on location so we can find places near you.</Body>}
      {state.kind === 'error' && <Body>The map is busy. Try again in a moment.</Body>}

      {state.kind === 'ready' && (
        <View style={{ gap: space.m }}>
          {state.run.legs.length === 0 && <Body>Nothing mapped within 10 miles takes those. Check your council's website for the tip.</Body>}
          {state.run.legs.map((l, i) => (
            <View key={l.place.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: i === leg ? 2 : 1, borderColor: i === leg ? t.text : t.line, backgroundColor: t.surface }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: fixed.heroAccent, fontWeight: '900', fontSize: 18 }}>{i + 1}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{l.place.name}</Text>
                <Text style={{ color: t.quiet, fontSize: 14 }}>{l.drop.map(d => TAKES_LABEL[d]).join(' · ')}</Text>
                <Text style={{ color: t.quiet, fontSize: 13 }}>{l.place.miles} mi from you{hoursLine(l.place.hours, new Date()) ? ` · ${hoursLine(l.place.hours, new Date())}` : ''}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Drive to ${l.place.name}`} onPress={() => void go(i)} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="navigate" size={22} color={fixed.heroAccent} />
              </Pressable>
            </View>
          ))}
          {state.run.legs.length > 0 && <BigButton label={`Start · ${state.run.legs.length} ${state.run.legs.length === 1 ? 'stop' : 'stops'}`} onPress={() => void go(0)} />}
          {state.run.notFound.length > 0 && (
            <Body quiet>{`Nothing mapped nearby for: ${state.run.notFound.map(d => TAKES_LABEL[d]).join(', ')}. Your council's tip usually takes these.`}</Body>
          )}
          <Pressable accessibilityRole="button" onPress={async () => { if (!(await askForPickUp(picked.map(k => TAKES_LABEL[k])))) Alert.alert('Email us', `Send what you've got and your town or postcode to ${CONTACT_EMAIL}`); }} style={{ padding: space.m, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: t.line }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Can't go? Book a Reuse Crew pick-up</Text>
            <Text style={{ color: t.quiet, fontSize: 14 }}>{`Email ${CONTACT_EMAIL}`}</Text>
          </Pressable>
          <Body quiet>Map data © OpenStreetMap contributors. Check the signs when you get there.</Body>
        </View>
      )}
    </Screen>
  );
}
