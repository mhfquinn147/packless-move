// Today's run on the phone.
import { dayKey } from '@/domain/run';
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
  parcels: number;
  note: string;
}

export async function todaysStops(): Promise<Stop[]> {
  return repo.listStops(dayKey());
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
