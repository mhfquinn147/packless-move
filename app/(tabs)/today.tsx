import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { CAPACITY_LABEL, parseNumber } from '@/domain/calc';
import { bestRunOrder, displayOrder, duration, KIND_LABEL, nextStop, runStats } from '@/domain/run';
import type { Capacity, Journey, Stop, Vehicle } from '@/domain/types';
import { createJourney, lastOdometer } from '@/data/journeys';
import { addStop, todaysStops } from '@/data/run';
import { deleteRound, listRounds, saveRound, type Round } from '@/data/rounds';
import { repo } from '@/data/store';
import { here } from '@/lib/here';
import { allowance } from '@/domain/plan';
import { loadOverview } from '@/data/store';
import { navigateTo } from '@/lib/satnav';
import { Button, Choice, Field, Half, Hero, HeroTitle, Pair, Screen, Stat } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

const CAPACITIES: Capacity[] = ['empty', 'p75', 'p50', 'p25', 'none'];
const KIND_COLOR = { drop: fixed.drop, collection: fixed.collection, packless: fixed.packless } as const;
type IconName = keyof typeof Ionicons.glyphMap;
const KIND_ICON: Record<Stop['kind'], IconName> = { drop: 'cube', collection: 'return-down-back', packless: 'leaf' };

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
  const [rounds, setRounds] = useState<Round[]>([]);
  const [naming, setNaming] = useState<string | null>(null);
  const [showRounds, setShowRounds] = useState(false);
  const [sorting, setSorting] = useState(false);

  const load = useCallback(() => {
    (async () => {
      const o = await loadOverview();
      setVehicle(o.vehicle);
      setShift(o.active);
      setStops(await todaysStops());
      setRounds(await listRounds());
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

  const ordered = displayOrder(stops);
  const progress = stats.total ? (stats.done + stats.failed) / stats.total : 0;
  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const statRow = (
    <View style={{ flexDirection: 'row', gap: space.m }}>
      <Stat value={String(stats.left)} label={stats.left === 1 ? 'stop left' : 'stops left'} />
      <Stat value={String(stats.parcelsLeft)} label="parcels to go" />
      <Stat value={shiftTime ?? '–'} label={shift ? 'on shift' : 'not on shift'} />
    </View>
  );
  const bar = stats.total > 0 && (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: '#3A423F', overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(progress * 100)}%`, height: 8, backgroundColor: fixed.heroAccent }} />
    </View>
  );

  return (
    <Screen>
      <Pressable
        accessibilityRole="search"
        accessibilityLabel="Where to? Search a place, address or postcode"
        onPress={() => router.push('/stop/add?go=1')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60, paddingHorizontal: space.m, borderRadius: 30, backgroundColor: t.surface, borderWidth: 2, borderColor: t.line, opacity: pressed ? 0.85 : 1 })}
      >
        <Ionicons name="search" size={24} color={t.text} />
        <Text style={{ flex: 1, color: t.quiet, fontSize: 18, fontWeight: '700' }}>Where to?</Text>
        <Ionicons name="scan" size={24} color={t.quiet} />
      </Pressable>
      <Hero>
        <HeroTitle sub={[vehicle ? `${vehicle.make} ${vehicle.model}` : null, powerWord(vehicle)].filter(Boolean).join(' · ')}>{dateLabel}</HeroTitle>
        {statRow}
        {bar}
        {stats.total > 0 && <Text style={{ color: fixed.heroQuiet, fontSize: 13, fontWeight: '600' }}>{allowance(stats.total, 'free').label}</Text>}
      </Hero>

      {next ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Drive to ${next.name}`}
          onPress={() => void navigateTo({ name: next.name, address: next.address, lat: next.lat, lon: next.lon, door: next.door, doorLat: next.doorLat, doorLon: next.doorLon }, vehicle)}
          style={({ pressed }) => ({ backgroundColor: fixed.heroBg, borderRadius: 22, padding: space.m, flexDirection: 'row', alignItems: 'center', gap: space.m, opacity: pressed ? 0.85 : 1 })}
        >
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: fixed.heroAccent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="navigate" size={30} color={fixed.heroBg} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: fixed.heroQuiet, fontSize: 14, fontWeight: '700' }}>
              {`Stop ${stats.done + stats.failed + 1} of ${stats.total} · ${next.parcels} ${next.parcels === 1 ? 'parcel' : 'parcels'}${next.locker ? ` · Locker ${next.locker}` : ''}`}
            </Text>
            <Text numberOfLines={1} style={{ color: fixed.heroAccent, fontSize: 24, fontWeight: '900' }}>{next.name}</Text>
            {next.address ? <Text numberOfLines={1} style={{ color: fixed.heroText, fontSize: 14 }}>{next.address}</Text> : null}
          </View>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/stop/add')}
          style={({ pressed }) => ({ backgroundColor: fixed.heroBg, borderRadius: 22, padding: space.l, alignItems: 'center', gap: space.s, opacity: pressed ? 0.85 : 1 })}
        >
          <Ionicons name={stats.total ? 'checkmark-done-circle' : 'add-circle'} size={48} color={fixed.heroAccent} />
          <Text style={{ color: fixed.heroAccent, fontSize: 22, fontWeight: '900' }}>{stats.total ? 'All done! Add another stop' : 'Add your first stop'}</Text>
        </Pressable>
      )}

      <View style={{ flexDirection: 'row', gap: space.m }}>
        {(['drop', 'collection'] as const).map(k => (
          <Pressable
            key={k}
            accessibilityRole="button"
            onPress={() => router.push(`/stop/add?kind=${k}`)}
            style={({ pressed }) => ({ flex: 1, minHeight: 64, borderRadius: 18, backgroundColor: t.surface, borderWidth: 2, borderColor: t.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, opacity: pressed ? 0.8 : 1 })}
          >
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={KIND_ICON[k]} size={18} color={KIND_COLOR[k]} />
            </View>
            <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{k === 'drop' ? 'Drop' : 'Collection'}</Text>
            <Ionicons name="add" size={20} color={t.quiet} />
          </Pressable>
        ))}
      </View>

      {ordered.map((s, i) => {
        const done = s.status !== 'todo';
        const isNext = s.id === next?.id;
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${i + 1}. ${KIND_LABEL[s.kind]}, ${s.name}, ${s.parcels} ${s.parcels === 1 ? 'parcel' : 'parcels'}`}
            onPress={() => router.push(`/stop/${s.id}`)}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'stretch', borderRadius: 18, overflow: 'hidden',
              backgroundColor: t.surface, borderWidth: isNext ? 2 : 1, borderColor: isNext ? t.accent : t.line,
              opacity: done ? 0.5 : pressed ? 0.85 : 1,
            })}
          >
            <View style={{ width: 8, backgroundColor: done ? t.line : KIND_COLOR[s.kind] }} />
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
                {done
                  ? <Ionicons name={s.status === 'done' ? 'checkmark' : 'close'} size={24} color={fixed.heroQuiet} />
                  : <Text style={{ color: KIND_COLOR[s.kind], fontWeight: '900', fontSize: 18 }}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name={KIND_ICON[s.kind]} size={14} color={t.quiet} />
                  <Text style={{ color: t.quiet, fontSize: 13, fontWeight: '800', letterSpacing: 0.5 }}>{KIND_LABEL[s.kind].toUpperCase()}{s.locker ? ` · LOCKER ${s.locker}` : ''}{isNext ? ' · NEXT' : ''}</Text>
                </View>
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 18, fontWeight: '800', textDecorationLine: done ? 'line-through' : 'none' }}>{s.name}</Text>
                {s.address ? <Text numberOfLines={1} style={{ color: t.quiet, fontSize: 14 }}>{s.address}</Text> : null}
              </View>
              <View style={{ minWidth: 48, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: t.dark ? '#3A423F' : '#EEF0EA', alignItems: 'center' }}>
                <Ionicons name="cube-outline" size={16} color={t.quiet} />
                <Text style={{ color: t.text, fontSize: 20, fontWeight: '900' }}>{s.parcels}</Text>
              </View>
            </View>
          </Pressable>
        );
      })}

      {stops.some(s => s.status === 'todo') && (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Pressable
            accessibilityRole="button"
            disabled={sorting}
            onPress={async () => {
              setSorting(true);
              const at = await here();
              setSorting(false);
              if (!at) { Alert.alert("Can't find where you are", 'Turn location on to sort from here.'); return; }
              const r = bestRunOrder(stops, at);
              for (const s of r.stops) await repo.saveStop(s);
              load();
              const saved = r.milesBefore - r.milesAfter;
              Alert.alert('Best order set', saved >= 0.5 ? `About ${saved.toFixed(1)} miles shorter in a straight line. Move any stop up or down if you know better.` : 'Your order was already about as short as it gets.');
            }}
            style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: fixed.heroBg, opacity: pressed || sorting ? 0.8 : 1 })}
          >
            <Ionicons name="git-branch" size={20} color={fixed.heroAccent} />
            <Text style={{ color: fixed.heroAccent, fontSize: 17, fontWeight: '800' }}>{sorting ? 'Sorting…' : 'Best order'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setNaming(naming === null ? `${new Date().toLocaleDateString('en-GB', { weekday: 'long' })} round` : null)}
            style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderWidth: 2, borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
          >
            <Ionicons name="bookmark-outline" size={20} color={t.text} />
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Save as a round</Text>
          </Pressable>
        </View>
      )}
      {naming !== null && (
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
          <TextInput value={naming} onChangeText={setNaming} accessibilityLabel="Round name" style={{ flex: 1, minHeight: 52, borderWidth: 2, borderColor: t.line, borderRadius: 14, paddingHorizontal: 12, color: t.text, fontSize: 17, backgroundColor: t.surface }} />
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              const name = naming.trim() || 'My round';
              await saveRound(name, displayOrder(stops).map(s => ({ kind: s.kind, name: s.name, address: s.address, lat: s.lat, lon: s.lon, door: s.door, doorLat: s.doorLat ?? null, doorLon: s.doorLon ?? null, locker: s.locker ?? null, parcels: s.parcels, note: s.note })));
              setNaming(null);
              load();
              Alert.alert('Round saved', `"${name}": load it any day from Today.`);
            }}
            style={{ minHeight: 52, paddingHorizontal: space.m, borderRadius: 14, backgroundColor: fixed.heroBg, justifyContent: 'center' }}
          >
            <Text style={{ color: fixed.heroAccent, fontWeight: '800', fontSize: 17 }}>Save</Text>
          </Pressable>
        </View>
      )}
      {rounds.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setShowRounds(!showRounds)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: '700', textDecorationLine: 'underline' }}>{showRounds ? 'Hide saved rounds' : `Load a saved round (${rounds.length})`}</Text>
        </Pressable>
      )}
      {showRounds && rounds.map(r => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{r.name}</Text>
            <Text style={{ color: t.quiet, fontSize: 14 }}>{`${r.stops.length} ${r.stops.length === 1 ? 'stop' : 'stops'}`}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Load ${r.name}`}
            onPress={async () => {
              for (const s of r.stops) await addStop(s);
              setShowRounds(false);
              load();
              Alert.alert('Round loaded', 'Remove any stops that aren’t on today, then tap Best order.');
            }}
            style={{ minHeight: 44, paddingHorizontal: space.m, borderRadius: 14, backgroundColor: fixed.heroBg, justifyContent: 'center' }}
          >
            <Text style={{ color: fixed.heroAccent, fontWeight: '800' }}>Load</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete ${r.name}`}
            hitSlop={10}
            onPress={() => Alert.alert(`Delete "${r.name}"?`, '', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteRound(r.id); load(); } }])}
          >
            <Ionicons name="trash-outline" size={22} color={t.quiet} />
          </Pressable>
        </View>
      ))}

      {shift ? (
        <Button label={`End shift · ${shiftTime ?? ''} on shift`} kind="secondary" onPress={() => router.push(`/journey/${shift.id}`)} />
      ) : starting ? (
        <View style={{ gap: space.m, backgroundColor: t.surface, borderRadius: 18, padding: space.m, borderWidth: 1, borderColor: t.line }}>
          <Choice label="Space free in the van" options={CAPACITIES.map(c => ({ value: c, label: CAPACITY_LABEL[c] }))} value={capacity} onChange={setCapacity} />
          <Pair>
            <Half><Field label="Odometer" value={odo} onChangeText={setOdo} keyboardType="decimal-pad" /></Half>
            <Half><Field label={levelLabel} value={level} onChangeText={setLevel} keyboardType="number-pad" /></Half>
          </Pair>
          <Button label="Start shift" onPress={() => void startShift()} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setStarting(true)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 2, borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="speedometer-outline" size={26} color={t.text} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>Start shift</Text>
            <Text style={{ color: t.quiet, fontSize: 14 }}>{vehicle?.powertrain === 'electric' ? 'Miles and battery' : 'Miles and fuel'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={t.quiet} />
        </Pressable>
      )}

      <Pressable
        onPress={() => router.push('/recycling')}
        accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 2, borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: fixed.packless, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="location" size={22} color={fixed.heroBg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>Near me</Text>
          <Text style={{ color: t.quiet, fontSize: 14 }}>Recycling, food banks, warm spaces and Reuse Crew Points</Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color={t.quiet} />
      </Pressable>

    </Screen>
  );
}
