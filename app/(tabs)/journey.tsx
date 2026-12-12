import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CAPACITY_LABEL, parseNumber } from '@/domain/calc';
import type { Capacity, Journey, JourneyType, SavedRoute } from '@/domain/types';
import { createJourney } from '@/data/journeys';
import { repo } from '@/data/store';
import { newId } from '@/lib/ids';
import { Body, Button, Choice, Field, Half, Heading, More, Pair, Screen, Title } from '@/ui/components';

const TYPES: { value: JourneyType; label: string }[] = [
  { value: 'existing', label: 'Existing journey' },
  { value: 'return', label: 'Return journey' },
  { value: 'recurring', label: 'Recurring route' },
  { value: 'dedicated', label: 'Dedicated collection' },
];
const CAPACITIES: Capacity[] = ['empty', 'p75', 'p50', 'p25', 'none'];
const STATUS: Record<Journey['status'], string> = { planned: 'Planned', active: 'Under way', completed: 'Done' };

export default function Journeys() {
  const router = useRouter();
  const [history, setHistory] = useState<Journey[]>([]);
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [type, setType] = useState<JourneyType>('existing');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [planned, setPlanned] = useState('');
  const [capacity, setCapacity] = useState<Capacity>('p50');
  const [maxMiles, setMaxMiles] = useState('');
  const [maxMinutes, setMaxMinutes] = useState('');
  const [minEarn, setMinEarn] = useState('');

  const load = useCallback(() => {
    (async () => {
      const [js, rs] = await Promise.all([repo.listJourneys(), repo.listRoutes()]);
      setHistory(js);
      setRoutes(rs);
    })().catch(() => undefined);
  }, []);
  useFocusEffect(load);

  const ready = destination.trim() !== '';

  async function plan() {
    const pounds = parseNumber(minEarn);
    const j = await createJourney({
      destination, origin, type, capacity, startNow: false,
      odometer: null, energyPct: null,
      plannedMiles: parseNumber(planned),
      maxExtraMiles: parseNumber(maxMiles),
      maxExtraMinutes: parseNumber(maxMinutes),
      minExtraEarningsPence: pounds === null ? null : Math.round(pounds * 100),
    });
    if (j) router.push(`/journey/${j.id}`);
  }

  async function saveRoute() {
    await repo.saveRoute({ id: newId(), name: `${origin.trim() || 'Start'} → ${destination.trim()}`, origin: origin.trim(), destination: destination.trim(), plannedMiles: parseNumber(planned) });
    load();
  }

  async function startRoute(r: SavedRoute) {
    const j = await createJourney({ destination: r.destination, origin: r.origin, capacity: 'p50', odometer: null, energyPct: null, plannedMiles: r.plannedMiles, type: 'recurring' });
    if (!j) { Alert.alert('A journey is already under way', 'Finish it first.'); return; }
    router.push(`/journey/${j.id}`);
  }

  return (
    <Screen>
      <Title>Journeys</Title>

      {routes.length > 0 && (
        <>
          <Heading>Your routes</Heading>
          {routes.map(r => <Button key={r.id} kind="secondary" label={`Start: ${r.name}`} onPress={() => void startRoute(r)} />)}
        </>
      )}

      <Heading>History</Heading>
      {history.length === 0 ? <Body quiet>No journeys yet. Start one from Today.</Body> : history.slice(0, 30).map(j => (
        <Button
          key={j.id}
          kind="secondary"
          label={`${new Date(j.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${j.destination} · ${STATUS[j.status]}`}
          onPress={() => router.push(`/journey/${j.id}`)}
        />
      ))}

      <More label="Plan a journey for later">
        <Choice label="Type" options={TYPES} value={type} onChange={setType} />
        <Field label="From" value={origin} onChangeText={setOrigin} placeholder="e.g. Depot, Runcorn" />
        <Field label="To" value={destination} onChangeText={setDestination} placeholder="e.g. Chester" />
        <Field label="Planned miles" value={planned} onChangeText={setPlanned} keyboardType="decimal-pad" hint="Used to work out extra miles later." />
        <Choice label="Space free" options={CAPACITIES.map(c => ({ value: c, label: CAPACITY_LABEL[c] }))} value={capacity} onChange={setCapacity} />
        <Body quiet>A rough guide only. Always check weight, size and load security yourself.</Body>
        <Pair>
          <Half><Field label="Most extra miles" value={maxMiles} onChangeText={setMaxMiles} keyboardType="decimal-pad" /></Half>
          <Half><Field label="Most extra mins" value={maxMinutes} onChangeText={setMaxMinutes} keyboardType="number-pad" /></Half>
        </Pair>
        <Field label="Least extra earnings (£)" value={minEarn} onChangeText={setMinEarn} keyboardType="decimal-pad" />
        <Button label="Save for later" disabled={!ready} onPress={() => void plan()} />
        <Button label="Save as a regular route" kind="secondary" disabled={!ready} onPress={() => void saveRoute()} />
      </More>
    </Screen>
  );
}
