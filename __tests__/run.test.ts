import { bestRunOrder, dayKey, displayOrder, duration, moveStop, nextStop, runStats } from '../src/domain/run';
import type { Stop } from '../src/domain/types';

const stop = (id: string, order: number, over: Partial<Stop> = {}): Stop => ({
  id, day: '2026-12-12', kind: 'drop', name: id, address: '', lat: null, lon: null, door: null,
  parcels: 1, note: '', status: 'todo', order, doneAt: null, createdAt: '2026-12-12T08:00:00Z', ...over,
});

describe("today's run", () => {
  const run = [stop('a', 0, { status: 'done', parcels: 3 }), stop('b', 1, { parcels: 2 }), stop('c', 2, { status: 'failed' }), stop('d', 3, { parcels: 4 })];

  it('counts stops and parcels left and done', () => {
    expect(runStats(run)).toEqual({ total: 4, left: 2, done: 1, failed: 1, parcelsLeft: 6, parcelsDone: 3 });
  });
  it('picks the first stop still to do as next', () => {
    expect(nextStop(run)?.id).toBe('b');
    expect(nextStop([stop('x', 0, { status: 'done' })])).toBeNull();
  });
  it('shows stops to do first, then finished ones', () => {
    expect(displayOrder(run).map(s => s.id)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('moves a stop and renumbers the run', () => {
    expect(moveStop(run, 'd', -1).map(s => `${s.id}${s.order}`)).toEqual(['a0', 'b1', 'd2', 'c3']);
    expect(moveStop(run, 'a', -1).map(s => s.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('uses the local date for the day', () => {
    expect(dayKey(new Date(2026, 11, 12, 0, 30))).toBe('2026-12-12');
  });
  it('formats shift length', () => {
    expect(duration(134 * 60000)).toBe('2h 14m');
    expect(duration(9 * 60000)).toBe('9m');
  });
});

describe('bestRunOrder', () => {
  const base = { day: '2026-12-15', kind: 'drop' as const, address: '', door: null, parcels: 1, note: '', doneAt: null, createdAt: '' };
  const st = (id: string, lat: number | null, order: number, status: 'todo' | 'done' = 'todo') => ({ ...base, id, name: id, lat, lon: lat === null ? null : -2.7, status, order });

  it('keeps done stops first, sorts the rest nearest-first, puts unmapped last', () => {
    const r = bestRunOrder([st('far', 53.33, 0), st('done', 53.4, 1, 'done'), st('nomap', null, 2), st('near', 53.31, 3)], { lat: 53.3, lon: -2.7 });
    expect(r.stops.map(s => s.id)).toEqual(['done', 'near', 'far', 'nomap']);
    expect(r.stops.map(s => s.order)).toEqual([0, 1, 2, 3]);
    expect(r.milesAfter).toBeLessThan(r.milesBefore);
  });
});
