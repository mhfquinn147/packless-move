import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CAPACITY_LABEL, parseNumber } from '@/domain/calc';
import type { Capacity, Journey, Vehicle } from '@/domain/types';
import { createJourney, lastOdometer } from '@/data/journeys';
import { loadOverview } from '@/data/store';
import { searchPlaces, type Place } from '@/lib/places';
import { navigate } from '@/lib/satnav';
import { Banner, BigButton, Body, Button, Choice, Field, Half, Heading, Pair, Panel, Screen, Title } from '@/ui/components';

const CAPACITIES: Capacity[] = ['empty', 'p75', 'p50', 'p25', 'none'];

export default function Today() {
  const router = useRouter();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [active, setActive] = useState<Journey | null>(null);
  const [todayCount, setTodayCount] = useState(0);

  const [where, setWhere] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [chosen, setChosen] = useState<Place | null>(null);
  const [searching, setSearching] = useState(false);
  const [capacity, setCapacity] = useState<Capacity>('p50');
  const [odo, setOdo] = useState('');
  const [battery, setBattery] = useState('');

  const load = useCallback(() => {
    (async () => {
      const o = await loadOverview();
      setVehicle(o.vehicle);
      setActive(o.active);
      setTodayCount(o.today.length);
      const last = await lastOdometer();
      if (last !== null) setOdo(prev => (prev === '' ? String(last) : prev));
    })().catch(() => undefined);
  }, []);
  useFocusEffect(load);

  async function find() {
    if (!where.trim()) return;
    setSearching(true);
    setChosen(null);
    try {
      const results = await searchPlaces(where);
      setFound(results);
      if (results.length === 0) Alert.alert('Nothing found', 'Try a postcode or a fuller address. You can still start without it.');
    } catch {
      Alert.alert('No signal for search', 'You can still start the journey and navigate later.');
    } finally {
      setSearching(false);
    }
  }

  async function start() {
    const dest = chosen ? chosen.name : where.trim();
    if (!dest) return;
    const j = await createJourney({
      destination: dest,
      destLat: chosen?.lat ?? null,
      destLon: chosen?.lon ?? null,
      capacity,
      odometer: parseNumber(odo),
      energyPct: parseNumber(battery),
    });
    if (!j) { Alert.alert('A journey is already under way', 'Finish it first.'); return; }
    setWhere(''); setFound([]); setChosen(null); setBattery('');
    load();
    await navigate(j, vehicle);
    router.push(`/journey/${j.id}`);
  }

  if (active) {
    return (
      <Screen>
        <Title>On the way</Title>
        <Panel>
          <Heading>{active.destination}</Heading>
          <Body quiet>Space: {CAPACITY_LABEL[active.capacity]}</Body>
        </Panel>
        <BigButton label="Navigate" onPress={() => void navigate(active, vehicle)} />
        <Button label="Finish journey" onPress={() => router.push(`/journey/${active.id}`)} />
        <Body quiet>{todayCount} {todayCount === 1 ? 'journey' : 'journeys'} today</Body>
      </Screen>
    );
  }

  const unit = vehicle?.powertrain === 'electric' ? 'Battery %' : 'Fuel %';
  return (
    <Screen>
      <Title>Where to?</Title>
      <Field label="Destination" value={chosen ? chosen.name : where} onChangeText={t => { setWhere(t); setChosen(null); }} placeholder="Postcode, address or place" />
      {!chosen && where.trim() !== '' && <Button label={searching ? 'Searching…' : 'Find it'} kind="secondary" disabled={searching} onPress={() => void find()} />}
      {!chosen && found.map(p => (
        <Button key={`${p.lat},${p.lon}`} kind="secondary" label={p.address ? `${p.name} · ${p.address}` : p.name} onPress={() => { setChosen(p); setFound([]); }} />
      ))}
      {chosen?.door ? <Body quiet>Door: {chosen.door}</Body> : null}

      <Choice label="Space free" options={CAPACITIES.map(c => ({ value: c, label: CAPACITY_LABEL[c] }))} value={capacity} onChange={setCapacity} />
      <Pair>
        <Half><Field label="Odometer" value={odo} onChangeText={setOdo} keyboardType="decimal-pad" /></Half>
        <Half><Field label={unit} value={battery} onChangeText={setBattery} keyboardType="number-pad" /></Half>
      </Pair>

      <BigButton label="Start" disabled={!where.trim() && !chosen} onPress={() => void start()} />

      <Banner>Collections: examples only until the PACKLESS pilot starts.</Banner>
    </Screen>
  );
}
