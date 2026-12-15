// A drop-off run: you say what you've got (soft plastics, glass, garden waste…) and get the fewest,
// nearest places that take it all, in driving order. Like a delivery run, but for your recycling.
import type { DropOff, Takes } from '@/lib/recycling';

export interface RunLeg { place: DropOff; drop: Takes[] }
export interface DropOffRun { legs: RunLeg[]; notFound: Takes[] }

function miles(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const k = Math.cos((aLat * Math.PI) / 180) * 69.17;
  return Math.hypot((bLon - aLon) * k, (bLat - aLat) * 69.05);
}

/**
 * From where you are, repeatedly go to the place that takes the most of what's left, preferring
 * nearer places (a place taking two things is worth up to about 3 extra miles). Places further
 * than [maxMiles] are ignored.
 */
export function planDropOffRun(places: DropOff[], wanted: Takes[], lat: number, lon: number, maxMiles = 10): DropOffRun {
  const left = new Set(wanted);
  const legs: RunLeg[] = [];
  let at = { lat, lon };
  const usable = places.filter(p => miles(lat, lon, p.lat, p.lon) <= maxMiles);
  while (left.size > 0) {
    let best: { p: DropOff; drop: Takes[]; score: number } | null = null;
    for (const p of usable) {
      if (legs.some(l => l.place.id === p.id)) continue;
      const drop = p.takes.filter(t => left.has(t));
      if (drop.length === 0) continue;
      const score = miles(at.lat, at.lon, p.lat, p.lon) - 3 * (drop.length - 1);
      if (!best || score < best.score) best = { p, drop, score };
    }
    if (!best) break;
    legs.push({ place: best.p, drop: best.drop });
    best.drop.forEach(t => left.delete(t));
    at = { lat: best.p.lat, lon: best.p.lon };
  }
  return { legs, notFound: wanted.filter(t => left.has(t)) };
}
