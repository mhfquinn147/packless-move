import { bestOrder, runMiles, separateTripsMiles, type Spot } from '../src/domain/errands';

const at = (id: string, lat: number, lon: number): Spot => ({ id, name: id, lat, lon });
const home = { lat: 53.3, lon: -2.7 };

describe('bestOrder', () => {
  it('puts stops along a line in order', () => {
    const out = bestOrder(home, [at('far', 53.33, -2.7), at('near', 53.31, -2.7), at('mid', 53.32, -2.7)], false);
    expect(out.map(s => s.id)).toEqual(['near', 'mid', 'far']);
  });

  it('never makes the run longer than the order given', () => {
    const given = [at('a', 53.35, -2.6), at('b', 53.31, -2.75), at('c', 53.36, -2.62), at('d', 53.29, -2.72)];
    expect(runMiles(home, bestOrder(home, given, true), true)).toBeLessThanOrEqual(runMiles(home, given, true) + 1e-9);
  });

  it('keeps every stop exactly once', () => {
    const given = [at('a', 53.35, -2.6), at('b', 53.31, -2.75), at('c', 53.36, -2.62)];
    expect(bestOrder(home, given, true).map(s => s.id).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('miles saved', () => {
  it('one loop beats separate trips', () => {
    const stops = [at('a', 53.31, -2.7), at('b', 53.32, -2.7)];
    expect(runMiles(home, stops, true)).toBeLessThan(separateTripsMiles(home, stops));
  });
});
