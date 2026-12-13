// Today's run on the phone.
import { syncCarRun, takeCarResults } from '../../modules/packless-nav';
import { dayKey, displayOrder } from '@/domain/run';
import { getMapMode, routingUrl } from '@/lib/satnav';
import type { Stop, StopKind } from '@/domain/types';
import { newId } from '@/lib/ids';
import { repo } from './store';

export interface NewStop {
  kind: StopKind;
  name: string;
  address: string;
  lat: number | null;
  lon: number | null;
  door: string | null;
  doorLat?: number | null;
  doorLon?: number | null;
  locker?: number | null;
  parcels: number;
  note: string;
}

/**
 * Today's stops. Also swaps notes with the Android Auto screen: first takes in anything ticked
 * off in the car, then gives the car the up-to-date list of stops still to do.
 */
export async function todaysStops(): Promise<Stop[]> {
  const day = dayKey();
  let stops = await repo.listStops(day);
  const fromCar = takeCarResults();
  if (fromCar.length > 0) {
    for (const r of fromCar) {
      const s = stops.find(x => x.id === r.id);
      if (s && s.status === 'todo') await repo.saveStop({ ...s, status: r.status, doneAt: new Date(r.at).toISOString() });
    }
    stops = await repo.listStops(day);
  }
  syncCarRun(
    displayOrder(stops)
      .filter(s => s.status === 'todo')
      .map(s => ({ id: s.id, kind: s.kind, name: s.name, address: s.address, lat: s.lat, lon: s.lon, parcels: s.parcels, door: s.door, doorLat: s.doorLat ?? null, doorLon: s.doorLon ?? null, locker: s.locker ?? null })),
    routingUrl(),
    await getMapMode(),
  );
  return stops;
}

export async function addStop(input: NewStop): Promise<Stop> {
  const day = dayKey();
  const existing = await repo.listStops(day);
  const s: Stop = {
    ...input,
    id: newId(),
    day,
    status: 'todo',
    order: existing.reduce((m, x) => Math.max(m, x.order + 1), 0),
    doneAt: null,
    createdAt: new Date().toISOString(),
  };
  await repo.saveStop(s);
  return s;
}

export async function setStopStatus(s: Stop, status: Stop['status']): Promise<void> {
  await repo.saveStop({ ...s, status, doneAt: status === 'todo' ? null : new Date().toISOString() });
}
