import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Vehicle } from '@/domain/types';
import { bestOrder, runMiles, separateTripsMiles } from '@/domain/errands';
import { hoursLine } from '@/domain/hours';
import { loadOverview } from '@/data/store';
import { askForPickUp, CONTACT_EMAIL } from '@/lib/contact';
import { here } from '@/lib/here';
import { searchPlaces, type Near, type Place } from '@/lib/places';
import { navigateTo } from '@/lib/satnav';
import { BigButton, Body, Screen, Title } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

interface Errand extends Place { id: string }

/** Errand run: add any places, get the best order, drive them one after another. */
export default function Errands() {
  const t = useTheme();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [stops, setStops] = useState<Errand[]>([]);
  const [home, setHome] = useState(true);
  const [start, setStart] = useState<Near | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [leg, setLeg] = useState(-1);

  useEffect(() => {
    void here().then(setStart);
    loadOverview().then(o => setVehicle(o.vehicle)).catch(() => undefined);
  }, []);

  async function find() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const at = start ?? (await here());
      if (at && !start) setStart(at);
      setFound(await searchPlaces(query, at));
    } catch {
      Alert.alert('No signal for search', 'Try again in a moment.');
    } finally {
      setSearching(false);
    }
  }

  function add(p: Place) {
    setStops(s => (start ? bestOrder(start, [...s, { ...p, id: `${p.lat},${p.lon},${Date.now()}` }], home) : [...s, { ...p, id: `${p.lat},${p.lon},${Date.now()}` }]));
    setFound([]);
    setQuery('');
  }

  function remove(id: string) {
    setStops(s => s.filter(x => x.id !== id));
  }

  async function go(i: number) {
    const s = stops[i];
    if (!s) {
      if (home && start && i === stops.length) void navigateTo({ name: 'Home', lat: start.lat, lon: start.lon }, vehicle);
      return;
    }
    setLeg(i);
    const r = await navigateTo({ name: s.name, address: s.address, lat: s.lat, lon: s.lon, door: s.door, doorLat: s.doorLat, doorLon: s.doorLon }, vehicle);
    if (r === 'arrived') void go(i + 1);
  }

  const now = new Date();
  const loop = start && stops.length > 1 ? runMiles(start, stops, home) : null;
  const apart = start && stops.length > 1 ? separateTripsMiles(start, stops) : null;

  return (
    <Screen>
      <Title>Errand run</Title>
      <Body quiet>Add your stops in any order: the shop, the tip, the chemist, your mum's. We'll sort the best order.</Body>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 56, paddingHorizontal: space.m, borderRadius: 28, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface }}>
        <Ionicons name="search" size={22} color={t.text} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void find()}
          returnKeyType="search"
          placeholder="Add a place, address or postcode"
          placeholderTextColor={t.quiet}
          style={{ flex: 1, minWidth: 0, color: t.text, fontSize: 17, paddingVertical: space.s }}
        />
        {searching && <ActivityIndicator color={t.text} />}
      </View>

      {found.map(p => (
        <Pressable key={`${p.lat},${p.lon},${p.name}`} accessibilityRole="button" onPress={() => add(p)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface, opacity: pressed ? 0.85 : 1 })}>
          <Ionicons name="add-circle" size={26} color={t.text} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{p.name}</Text>
            {p.address ? <Text numberOfLines={1} style={{ color: t.quiet, fontSize: 14 }}>{p.address}</Text> : null}
          </View>
          {p.miles !== undefined && <Text style={{ color: t.text, fontWeight: '800' }}>{p.miles} mi</Text>}
        </Pressable>
      ))}

      {stops.map((s, i) => {
        const hrs = hoursLine(s.hours, now);
        return (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: i === leg ? 2 : 1, borderColor: i === leg ? t.text : t.line, backgroundColor: t.surface }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: fixed.heroAccent, fontWeight: '900', fontSize: 18 }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{s.name}</Text>
              {s.address ? <Text numberOfLines={1} style={{ color: t.quiet, fontSize: 14 }}>{s.address}</Text> : null}
              {hrs ? <Text style={{ color: hrs.startsWith('Open') ? t.text : t.warn, fontSize: 13, fontWeight: '700' }}>{hrs}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${s.name}`} onPress={() => remove(s.id)} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={t.quiet} />
            </Pressable>
          </View>
        );
      })}

      {stops.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>Back home at the end</Text>
            <Switch value={home} onValueChange={v => { setHome(v); if (start) setStops(s => bestOrder(start, s, v)); }} />
          </View>
          {loop !== null && apart !== null && apart > loop && (
            <Body quiet>{`About ${loop.toFixed(1)} miles as one run, instead of about ${apart.toFixed(1)} as separate trips (straight-line, roads add a bit).`}</Body>
          )}
          <BigButton label={`Start · ${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}`} onPress={() => void go(0)} />
        </>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={async () => {
          const ok = await askForPickUp(stops.length ? stops.map(s => s.name) : ['(say what you have)']);
          if (!ok) Alert.alert('Email us', `Send what you've got and your town or postcode to ${CONTACT_EMAIL}`);
        }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
      >
        <Ionicons name="car" size={24} color={t.text} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Can't go? Book a Reuse Crew pick-up</Text>
          <Text style={{ color: t.quiet, fontSize: 14 }}>{`Email ${CONTACT_EMAIL}`}</Text>
        </View>
      </Pressable>
    </Screen>
  );
}
