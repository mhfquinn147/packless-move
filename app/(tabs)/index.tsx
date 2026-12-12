import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { CAPACITY_LABEL, parseNumber } from '@/domain/calc';
import { displayOrder, duration, KIND_LABEL, nextStop, runStats } from '@/domain/run';
import type { Capacity, Journey, Stop, Vehicle } from '@/domain/types';
import { createJourney, lastOdometer } from '@/data/journeys';
import { todaysStops } from '@/data/run';
import { loadOverview } from '@/data/store';
import { navigateTo } from '@/lib/satnav';
import { BigButton, Body, Button, Choice, Field, Half, Hero, HeroTitle, Pair, Screen, Stat, Tag } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

const CAPACITIES: Capacity[] = ['empty', 'p75', 'p50', 'p25', 'none'];
const KIND_COLOR = { drop: fixed.drop, collection: fixed.collection, packless: fixed.packless } as const;

function powerWord(v: Vehicle | null): string {
  if (!v) return '';
  return v.powertrain === 'electric' ? 'Electric' : v.powertrain === 'hybrid' ? 'Hybrid' : 'Diesel or petrol';
}

export default function Run() {
  const router = useRouter();
  const t = useTheme();
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [shift, setShift] = useState<Journey | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [now, setNow] = useState(Date.now());
  const [starting, setStarting] = useState(false);
  const [capacity, setCapacity] = useState<Capacity>('p50');
  const [odo, setOdo] = useState('');
  const [level, setLevel] = useState('');

  const load = useCallback(() => {
    (async () => {
      const o = await loadOverview();
      setVehicle(o.vehicle);
      setShift(o.active);
      setStops(await todaysStops());
      const last = await lastOdometer();
      if (last !== null) setOdo(prev => (prev === '' ? String(last) : prev));
    })().catch(() => undefined);
  }, []);
  useFocusEffect(load);
  // Coming back to the phone after the car screen: pick up stops ticked off in the car.
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => { if (st === 'active') load(); });
    return () => sub.remove();
  }, [load]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);

  const stats = runStats(stops);
  const next = nextStop(stops);
  const shiftTime = shift?.startedAt ? duration(now - Date.parse(shift.startedAt)) : null;
  const levelLabel = vehicle?.powertrain === 'electric' ? 'Battery %' : 'Fuel %';

  async function startShift() {
    const j = await createJourney({ destination: "Today's shift", capacity, odometer: parseNumber(odo), energyPct: parseNumber(level) });
    if (!j) { Alert.alert('A shift is already running'); return; }
    setStarting(false);
    setLevel('');
    load();
  }

  return (
    <Screen>
      <Hero>
        <HeroTitle sub={[vehicle ? `${vehicle.make} ${vehicle.model}` : null, powerWord(vehicle)].filter(Boolean).join(' · ')}>
          {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
        </HeroTitle>
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Stat value={String(stats.left)} label={stats.left === 1 ? 'stop left' : 'stops left'} />
          <Stat value={String(stats.parcelsLeft)} label="parcels to go" />
          <Stat value={shiftTime ?? '–'} label={shift ? 'on shift' : 'shift not started'} />
        </View>
        {stats.total > 0 && (
          <View style={{ height: 8, borderRadius: 4, backgroundColor: '#3A423F', overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(((stats.done + stats.failed) / stats.total) * 100)}%`, height: 8, backgroundColor: fixed.heroAccent }} />
          </View>
        )}
      </Hero>

      {next ? (
        <BigButton label={`Drive to ${next.name}`} onPress={() => void navigateTo({ name: next.name, address: next.address, lat: next.lat, lon: next.lon, door: next.door }, vehicle)} />
      ) : (
        <BigButton label={stats.total ? 'All done. Add a stop' : 'Add your first stop'} onPress={() => router.push('/stop/add')} />
      )}

      <Pair>
        <Half><Button label="+ Drop" kind="secondary" onPress={() => router.push('/stop/add?kind=drop')} /></Half>
        <Half><Button label="+ Collection" kind="secondary" onPress={() => router.push('/stop/add?kind=collection')} /></Half>
      </Pair>

      {displayOrder(stops).map((s, i) => {
        const done = s.status !== 'todo';
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            onPress={() => router.push(`/stop/${s.id}`)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18,
              backgroundColor: t.surface, borderWidth: 1, borderColor: s.id === next?.id ? t.accent : t.line,
              opacity: done ? 0.55 : pressed ? 0.85 : 1,
            })}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: done ? fixed.heroQuiet : KIND_COLOR[s.kind], fontWeight: '900', fontSize: 16 }}>{done ? (s.status === 'done' ? '✓' : '✕') : i + 1}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Tag label={KIND_LABEL[s.kind]} color={KIND_COLOR[s.kind]} />
              <Text numberOfLines={1} style={{ color: t.text, fontSize: 18, fontWeight: '800', textDecorationLine: done ? 'line-through' : 'none' }}>{s.name}</Text>
              {s.address ? <Text numberOfLines={1} style={{ color: t.quiet, fontSize: 14 }}>{s.address}</Text> : null}
            </View>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ color: t.text, fontSize: 26, fontWeight: '900' }}>{s.parcels}</Text>
              <Text style={{ color: t.quiet, fontSize: 12 }}>{s.parcels === 1 ? 'parcel' : 'parcels'}</Text>
            </View>
          </Pressable>
        );
      })}

      {shift ? (
        <Button label={`End shift (${CAPACITY_LABEL[shift.capacity].toLowerCase()} space)`} kind="secondary" onPress={() => router.push(`/journey/${shift.id}`)} />
      ) : starting ? (
        <View style={{ gap: space.m }}>
          <Choice label="Space free in the van" options={CAPACITIES.map(c => ({ value: c, label: CAPACITY_LABEL[c] }))} value={capacity} onChange={setCapacity} />
          <Pair>
            <Half><Field label="Odometer" value={odo} onChangeText={setOdo} keyboardType="decimal-pad" /></Half>
            <Half><Field label={levelLabel} value={level} onChangeText={setLevel} keyboardType="number-pad" /></Half>
          </Pair>
          <Button label="Start shift" onPress={() => void startShift()} />
        </View>
      ) : (
        <Button label="Start shift: log miles and fuel or charge" kind="secondary" onPress={() => setStarting(true)} />
      )}

      <Pressable onPress={() => router.push('/collections')} accessibilityRole="button" style={{ paddingVertical: space.s }}>
        <Body quiet>PACKLESS collections near your run: see examples →</Body>
      </Pressable>
    </Screen>
  );
}
