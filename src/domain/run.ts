import { bestOrder, runMiles } from './errands';
// Today's run: pure helpers, tested.
import type { Stop, StopKind } from './types';

export const KIND_LABEL: Record<StopKind, string> = { drop: 'Drop', collection: 'Collection', packless: 'Reuse Crew' };
export const DONE_LABEL: Record<StopKind, string> = { drop: 'Delivered', collection: 'Collected', packless: 'Collected' };

/** Local date as YYYY-MM-DD (not UTC, so a 00:30 stop belongs to the right day). */
export function dayKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export interface RunStats {
  total: number;
  left: number;
  done: number;
  failed: number;
  parcelsLeft: number;
  parcelsDone: number;
}

export function runStats(stops: Stop[]): RunStats {
  const s: RunStats = { total: stops.length, left: 0, done: 0, failed: 0, parcelsLeft: 0, parcelsDone: 0 };
  for (const x of stops) {
    if (x.status === 'todo') { s.left++; s.parcelsLeft += x.parcels; }
    else if (x.status === 'done') { s.done++; s.parcelsDone += x.parcels; }
    else s.failed++;
  }
  return s;
}

/** The next stop to drive to: the first one still to do, in run order. */
export function nextStop(stops: Stop[]): Stop | null {
  return [...stops].sort((a, b) => a.order - b.order).find(s => s.status === 'todo') ?? null;
}

/** Stops in the order they're shown: to do first (in run order), then done and failed. */
export function displayOrder(stops: Stop[]): Stop[] {
  const rank = (s: Stop) => (s.status === 'todo' ? 0 : 1);
  return [...stops].sort((a, b) => rank(a) - rank(b) || a.order - b.order);
}

/** Moves a stop up or down among the stops still to do. Returns the stops with new order numbers. */
export function moveStop(stops: Stop[], id: string, dir: -1 | 1): Stop[] {
  const list = [...stops].sort((a, b) => a.order - b.order);
  const i = list.findIndex(s => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const a = list[i]!, b = list[j]!;
  list[i] = b; list[j] = a;
  return list.map((s, k) => ({ ...s, order: k }));
}

/** "2h 14m" from milliseconds. */
export function duration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/**
 * One-tap best order for today's run, from where you are. Stops already done keep their place
 * at the top; stops with no map point go to the end in the order they were in. Returns the stops
 * with new `order` values, and the straight-line miles before and after.
 */
export function bestRunOrder(stops: Stop[], from: { lat: number; lon: number }, backToStart = false): { stops: Stop[]; milesBefore: number; milesAfter: number } {
  const ordered = displayOrder(stops);
  const done = ordered.filter(s => s.status !== 'todo');
  const todo = ordered.filter(s => s.status === 'todo');
  const mapped = todo.filter((s): s is Stop & { lat: number; lon: number } => s.lat !== null && s.lon !== null);
  const unmapped = todo.filter(s => s.lat === null || s.lon === null);
  const spots = mapped.map(s => ({ ...s, id: s.id, name: s.name, lat: s.lat, lon: s.lon }));
  const sorted = bestOrder(from, spots, backToStart);
  const next = [...done, ...sorted.map(sp => mapped.find(m => m.id === sp.id)!), ...unmapped].map((s, i) => ({ ...s, order: i }));
  return { stops: next, milesBefore: runMiles(from, spots, backToStart), milesAfter: runMiles(from, sorted, backToStart) };
}
