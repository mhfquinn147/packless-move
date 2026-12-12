import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CAPACITY_LABEL, parseNumber } from '@/domain/calc';
import type { Capacity, Journey, JourneyType, SavedRoute, Vehicle } from '@/domain/types';
import { emptyEvidence, repo } from '@/data/store';
import { newId } from '@/lib/ids';
import { Body, Button, Choice, Field, Heading, Panel, Screen, Title } from '@/ui/components';

const TYPES: { value: JourneyType; label: string }[] = [
  { value: 'existing', label: 'Existing journey' },
  { value: 'return', label: 'Return journey' },
  { value: 'recurring', label: 'Recurring route' },
  { value: 'dedicated', label: 'Dedicated collection' },
];
const CAPACITIES: Capacity[] = ['empty', 'p75', 'p50', 'p25', 'none'];

export default function JourneyTab() {
  const router = useRouter();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [type, setType] = useState<JourneyType>('existing');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [planned, setPlanned] = useState('');
  const [capacity, setCapacity] = useState<Capacity>('p50');
  const [maxMiles, setMaxMiles] = useState('');
  const [maxMinutes, setMaxMinutes] = useState('');
  const [minEarn, setMinEarn] = useState('');
  const [odometer, setOdometer] = useState('');
  const [battery, setBattery] = useState('');

  useFocusEffect(useCallback(() => {
    (async () => {
      const [vs, id, rs] = await Promise.all([repo.listVehicles(), repo.activeVehicleId(), repo.listRoutes()]);
      setVehicle(vs.find(v => v.id === id) ?? vs[0] ?? null);
      setRoutes(rs);
    })().catch(() => undefined);
  }, []));

  const ready = !!vehicle && origin.trim() !== '' && destination.trim() !== '';

  async function create(start: boolean) {
    if (!vehicle) return;
    const active = (await repo.listJourneys()).find(j => j.status === 'active');
    if (start && active) {
      Alert.alert('A journey is already under way', 'Finish it first, from the Today screen.');
      return;
    }
    const now = new Date().toISOString();
    const minPounds = parseNumber(minEarn);
    const j: Journey = {
      id: newId(),
      type,
      status: start ? 'active' : 'planned',
      vehicleId: vehicle.id,
      origin: origin.trim(),
      destination: destination.trim(),
      plannedDeparture: start ? now : null,
      expectedArrival: null,
      capacity,
      maxExtraMiles: parseNumber(maxMiles),
      maxExtraMinutes: parseNumber(maxMinutes),
      minExtraEarningsPence: minPounds === null ? null : Math.round(minPounds * 100),
      plannedMiles: parseNumber(planned),
      createdAt: now,
      startedAt: start ? now : null,
      endedAt: null,
    };
    await repo.saveJourney(j);
    const e = emptyEvidence(j.id);
    e.startOdometer.value = parseNumber(odometer);
    e.startEnergyPct.value = parseNumber(battery);
    await repo.saveEvidence(e);
    router.push(`/journey/${j.id}`);
  }

  async function saveRoute() {
    await repo.saveRoute({ id: newId(), name: `${origin.trim()} → ${destination.trim()}`, origin: origin.trim(), destination: destination.trim(), plannedMiles: parseNumber(planned) });
    setRoutes(await repo.listRoutes());
  }

  return (
    <Screen>
      <Title>Journey</Title>
      <Body quiet>Log a journey you're already making. Your own sat nav still does the driving.</Body>

      {routes.length > 0 && (
        <Panel>
          <Heading>Your routes</Heading>
          {routes.map(r => (
            <Button key={r.id} kind="secondary" label={r.name} onPress={() => { setOrigin(r.origin); setDestination(r.destination); setPlanned(r.plannedMiles === null ? '' : String(r.plannedMiles)); }} />
          ))}
        </Panel>
      )}

      <Choice label="Type of journey" options={TYPES} value={type} onChange={setType} />
      <Field label="From" value={origin} onChangeText={setOrigin} placeholder="e.g. Depot, Runcorn" />
      <Field label="To" value={destination} onChangeText={setDestination} placeholder="e.g. Chester" />
      <Field label="Planned miles (optional)" value={planned} onChangeText={setPlanned} keyboardType="decimal-pad" hint="Used to work out extra miles later." />
      <Choice label="Space free in the van" options={CAPACITIES.map(c => ({ value: c, label: CAPACITY_LABEL[c] }))} value={capacity} onChange={setCapacity} />
      <Body quiet>A rough guide only. Always check weight, size and load security yourself.</Body>

      <Heading>Your limits for extra work</Heading>
      <Field label="Most extra miles" value={maxMiles} onChangeText={setMaxMiles} keyboardType="decimal-pad" />
      <Field label="Most extra minutes" value={maxMinutes} onChangeText={setMaxMinutes} keyboardType="number-pad" />
      <Field label="Least extra earnings (£)" value={minEarn} onChangeText={setMinEarn} keyboardType="decimal-pad" />

      <Heading>Starting readings</Heading>
      <Field label="Odometer (miles)" value={odometer} onChangeText={setOdometer} keyboardType="decimal-pad" />
      <Field label={vehicle?.powertrain === 'electric' ? 'Battery %' : 'Fuel %'} value={battery} onChangeText={setBattery} keyboardType="number-pad" />

      <Button label="Start journey now" disabled={!ready} onPress={() => void create(true)} />
      <Button label="Save for later" kind="secondary" disabled={!ready} onPress={() => void create(false)} />
      <Button label="Save this route" kind="secondary" disabled={!ready} onPress={() => void saveRoute()} />
    </Screen>
  );
}
