// Packaging drop-off points near you, from OpenStreetMap (free, via the public Overpass API).
// Only the search area (your rounded position and a radius) is sent.

export type Takes = 'bags' | 'cardboard' | 'glass' | 'cans' | 'clothes' | 'centre';

export const TAKES_LABEL: Record<Takes, string> = {
  bags: 'Bags and soft plastics',
  cardboard: 'Cardboard and paper',
  glass: 'Glass',
  cans: 'Cans',
  clothes: 'Clothes',
  centre: 'Recycling centre',
};

export interface DropOff {
  id: string;
  name: string;
  lat: number;
  lon: number;
  takes: Takes[];
  /** Straight-line distance in miles. */
  miles: number;
}

const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

type Tags = Record<string, string | undefined>;
interface OsmElement { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Tags }

const yes = (t: Tags, ...keys: string[]) => keys.some(k => t[`recycling:${k}`] === 'yes');

/** What a recycling point takes, from its OpenStreetMap tags. */
export function takesFromTags(t: Tags): Takes[] {
  const out: Takes[] = [];
  if (t.recycling_type === 'centre') out.push('centre');
  if (yes(t, 'plastic_bags', 'plastic_packaging', 'plastic_film', 'plastic')) out.push('bags');
  if (yes(t, 'cardboard', 'paper', 'paper_packaging', 'cartons')) out.push('cardboard');
  if (yes(t, 'glass', 'glass_bottles')) out.push('glass');
  if (yes(t, 'cans', 'aluminium')) out.push('cans');
  if (yes(t, 'clothes', 'shoes')) out.push('clothes');
  return out;
}

export function milesBetween(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const k = Math.cos((aLat * Math.PI) / 180) * 69.17;
  return Math.hypot((bLon - aLon) * k, (bLat - aLat) * 69.05);
}

/** Turns an Overpass answer into a sorted list of useful drop-off points. */
export function parseDropOffs(body: unknown, lat: number, lon: number): DropOff[] {
  const els = (body as { elements?: OsmElement[] } | null)?.elements ?? [];
  const out: DropOff[] = [];
  for (const e of els) {
    const t = e.tags ?? {};
    const pLat = e.lat ?? e.center?.lat;
    const pLon = e.lon ?? e.center?.lon;
    if (typeof pLat !== 'number' || typeof pLon !== 'number') continue;
    const takes = takesFromTags(t);
    if (takes.length === 0) continue;
    const name = t.name || (t.operator ? `${t.operator} recycling` : takes.includes('centre') ? 'Recycling centre' : 'Recycling point');
    out.push({ id: `${e.type}/${e.id}`, name, lat: pLat, lon: pLon, takes, miles: Math.round(milesBetween(lat, lon, pLat, pLon) * 10) / 10 });
  }
  return out.sort((a, b) => a.miles - b.miles).slice(0, 25);
}

export async function findDropOffs(lat: number, lon: number, radiusM = 8000): Promise<DropOff[]> {
  const la = lat.toFixed(3);
  const lo = lon.toFixed(3);
  const q = `[out:json][timeout:15];(node["amenity"="recycling"](around:${radiusM},${la},${lo});way["amenity"="recycling"](around:${radiusM},${la},${lo}););out center 80;`;
  let lastError: unknown = null;
  for (const m of MIRRORS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(`${m}?data=${encodeURIComponent(q)}`, { signal: ctrl.signal });
      if (!res.ok) { lastError = new Error(`HTTP ${res.status}`); continue; }
      return parseDropOffs(await res.json(), lat, lon);
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error('No answer');
}
