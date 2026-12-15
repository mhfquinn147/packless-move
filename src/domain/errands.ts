// Errand run: any places, in the best order. Distances are straight-line miles, good enough to
// order a handful of local stops; the sat nav works out the real roads.

export interface Spot { id: string; name: string; lat: number; lon: number }

export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const k = Math.cos((a.lat * Math.PI) / 180) * 69.17;
  return Math.hypot((b.lon - a.lon) * k, (b.lat - a.lat) * 69.05);
}

/** Miles from start through every stop in order (and back to start when [home]). */
export function runMiles(start: { lat: number; lon: number }, stops: Spot[], home: boolean): number {
  let total = 0, at = start;
  for (const s of stops) { total += milesBetween(at, s); at = s; }
  if (home && stops.length) total += milesBetween(at, start);
  return total;
}

/** Miles if each stop were its own trip there and back from start. */
export function separateTripsMiles(start: { lat: number; lon: number }, stops: Spot[]): number {
  return stops.reduce((m, s) => m + 2 * milesBetween(start, s), 0);
}

/**
 * Best order from [start]: nearest next stop first, then swap pairs of legs (2-opt) while that
 * makes the run shorter. Fine for up to a few dozen stops on a phone.
 */
export function bestOrder<T extends Spot>(start: { lat: number; lon: number }, stops: T[], home: boolean): T[] {
  const left = [...stops];
  const out: T[] = [];
  let at = start;
  while (left.length) {
    let bi = 0;
    for (let i = 1; i < left.length; i++) if (milesBetween(at, left[i]!) < milesBetween(at, left[bi]!)) bi = i;
    const [next] = left.splice(bi, 1);
    out.push(next!);
    at = next!;
  }
  let improved = true, guard = 0;
  while (improved && guard++ < 200) {
    improved = false;
    for (let i = 0; i < out.length - 1; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const trial = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
        if (runMiles(start, trial, home) < runMiles(start, out, home) - 1e-9) { out.splice(0, out.length, ...trial); improved = true; }
      }
    }
  }
  return out;
}
