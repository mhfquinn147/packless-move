import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { DONE_LABEL, KIND_LABEL, moveStop, nextStop } from '@/domain/run';
import type { Stop, Vehicle } from '@/domain/types';
import { setStopStatus, todaysStops } from '@/data/run';
import { loadOverview, repo } from '@/data/store';
import { navigateTo } from '@/lib/satnav';
import { BigButton, Body, Button, Half, Hero, HeroTitle, Pair, Screen, Stat, Tag } from '@/ui/components';
import { fixed, space } from '@/ui/theme';

const KIND_COLOR = { drop: fixed.drop, collection: fixed.collection, packless: fixed.packless } as const;

export default function StopDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [stop, setStop] = useState<Stop | null>(null);
  const [all, setAll] = useState<Stop[]>([]);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  const load = useCallback(() => {
    (async () => {
      const stops = await todaysStops();
      setAll(stops);
      setStop(stops.find(s => s.id === id) ?? null);
      setVehicle((await loadOverview()).vehicle);
    })().catch(() => undefined);
  }, [id]);
  useFocusEffect(load);

  if (!stop) return <Screen><Body>Loading…</Body></Screen>;

  async function mark(status: Stop['status']) {
    if (!stop) return;
    await setStopStatus(stop, status);
    router.back();
    // Straight on to the next stop, like a sat nav run.
    const next = nextStop(all.map(s => (s.id === stop.id ? { ...s, status } : s)));
    if (next && next.lat !== null && next.lon !== null) {
      void navigateTo({ name: next.name, address: next.address, lat: next.lat, lon: next.lon, door: next.door, doorLat: next.doorLat, doorLon: next.doorLon }, vehicle);
    }
  }

  async function move(dir: -1 | 1) {
    for (const s of moveStop(all, stop!.id, dir)) await repo.saveStop(s);
    load();
  }

  function remove() {
    Alert.alert('Remove this stop?', '', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { await repo.deleteStop(stop!.id); router.back(); } },
    ]);
  }

  const todo = stop.status === 'todo';
  return (
    <Screen>
      <Hero>
        <Tag label={KIND_LABEL[stop.kind]} color={KIND_COLOR[stop.kind]} />
        <HeroTitle sub={stop.address || undefined}>{stop.name}</HeroTitle>
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Stat value={String(stop.parcels)} label={stop.parcels === 1 ? 'parcel' : 'parcels'} />
          {stop.locker ? <Stat value={String(stop.locker)} label="locker" /> : null}
          <Stat value={todo ? 'To do' : stop.status === 'done' ? DONE_LABEL[stop.kind] : 'Not done'} label="status" />
        </View>
      </Hero>
      {stop.door ? <Body>Door: {stop.door}</Body> : null}
      {stop.note ? <Body>Note: {stop.note}</Body> : null}

      {todo ? (
        <>
          <BigButton label="Navigate" onPress={() => void navigateTo({ name: stop.name, address: stop.address, lat: stop.lat, lon: stop.lon, door: stop.door, doorLat: stop.doorLat, doorLon: stop.doorLon }, vehicle)} />
          <Pair>
            <Half><Button label={DONE_LABEL[stop.kind]} onPress={() => void mark('done')} /></Half>
            <Half><Button label="Couldn't do it" kind="secondary" onPress={() => void mark('failed')} /></Half>
          </Pair>
          <Pair>
            <Half><Button label="Move up" kind="secondary" onPress={() => void move(-1)} /></Half>
            <Half><Button label="Move down" kind="secondary" onPress={() => void move(1)} /></Half>
          </Pair>
        </>
      ) : (
        <Button label="Put back on the run" kind="secondary" onPress={() => void mark('todo')} />
      )}
      <Button label="Log packaging collected" kind="secondary" onPress={() => router.push({ pathname: '/collect/new', params: { business: stop.name, address: stop.address ?? '' } })} />
      <Button label="Remove stop" kind="danger" onPress={remove} />
    </Screen>
  );
}
