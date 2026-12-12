// Finds a place to drive to. Three free sources, asked together, and only the typed search
// words are sent:
//  - postcodes.io for UK postcodes (with or without the space, full or just the first half)
//  - Photon (OpenStreetMap) for house addresses and streets
//  - WhichDoor's search (same owner) for shops and businesses, which also knows the best stop
//    point and door.
import { normalisePostcode, outcodeOf } from './postcode';

export interface Place {
  name: string;
  address: string;
  lat: number;
  lon: number;
  door: string | null;
}

const WHICHDOOR = 'https://whichdoor.uk/api/voice-search';
const POSTCODES = 'https://api.postcodes.io';
const PHOTON = 'https://photon.komoot.io/api/';
const TIMEOUT_MS = 8000;

async function getJson(url: string): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(t);
  }
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

interface PostcodeHit { postcode: string; lat: number; lon: number; area: string }

async function postcodeLookup(pc: string): Promise<PostcodeHit | null> {
  const body = (await getJson(`${POSTCODES}/postcodes/${encodeURIComponent(pc)}`)) as { result?: Record<string, unknown> } | null;
  const r = body?.result;
  if (!r || !num(r.latitude) || !num(r.longitude)) return null;
  const area = [str(r.parish).replace(/, unparished area$/i, ''), str(r.admin_district)].filter(Boolean);
  return { postcode: str(r.postcode) || pc, lat: r.latitude, lon: r.longitude, area: [...new Set(area)].join(', ') };
}

async function outcodeLookup(oc: string): Promise<Place | null> {
  const body = (await getJson(`${POSTCODES}/outcodes/${encodeURIComponent(oc)}`)) as { result?: Record<string, unknown> } | null;
  const r = body?.result;
  if (!r || !num(r.latitude) || !num(r.longitude)) return null;
  const district = Array.isArray(r.admin_district) ? str(r.admin_district[0]) : '';
  return { name: oc, address: district ? `${oc} area, ${district}` : `${oc} area`, lat: r.latitude, lon: r.longitude, door: null };
}

interface PhotonFeature {
  geometry?: { coordinates?: unknown[] };
  properties?: Record<string, unknown>;
}

async function photon(q: string, near: { lat: number; lon: number } | null): Promise<Place[]> {
  const bias = near ? `&lat=${near.lat}&lon=${near.lon}` : '';
  const body = (await getJson(`${PHOTON}?q=${encodeURIComponent(q)}&limit=8&lang=en${bias}`)) as { features?: PhotonFeature[] } | null;
  const out: Place[] = [];
  for (const f of body?.features ?? []) {
    const p = f.properties ?? {};
    if (str(p.countrycode).toUpperCase() !== 'GB') continue;
    const [lon, lat] = f.geometry?.coordinates ?? [];
    if (!num(lat) || !num(lon)) continue;
    const street = [str(p.housenumber), str(p.street)].filter(Boolean).join(' ');
    const town = str(p.city) || str(p.town) || str(p.village) || str(p.locality) || str(p.district) || str(p.county);
    const name = str(p.name) || street || town;
    if (!name) continue;
    const address = [name === street ? '' : street, town, str(p.postcode)].filter(Boolean).join(', ');
    out.push({ name, address, lat, lon, door: null });
  }
  return out;
}

interface WdRaw {
  name?: string;
  address?: string;
  lat?: number;
  lon?: number;
  stop?: { lat?: number; lon?: number };
  door?: { lat?: number; lon?: number; label?: string };
}

async function whichDoor(q: string): Promise<Place[]> {
  const body = (await getJson(`${WHICHDOOR}?q=${encodeURIComponent(q)}&mode=delivering`)) as { results?: WdRaw[] } | null;
  const out: Place[] = [];
  for (const r of body?.results ?? []) {
    const lat = r.stop?.lat ?? r.door?.lat ?? r.lat;
    const lon = r.stop?.lon ?? r.door?.lon ?? r.lon;
    if (!num(lat) || !num(lon)) continue;
    out.push({ name: r.name || q, address: r.address ?? '', lat, lon, door: r.door?.label || null });
  }
  return out;
}

/** Roughly 25 m apart or more counts as a different place. */
function samePlace(a: Place, b: Place): boolean {
  return Math.abs(a.lat - b.lat) < 0.00025 && Math.abs(a.lon - b.lon) < 0.0004;
}

export async function searchPlaces(query: string): Promise<Place[]> {
  const q = query.trim();
  if (!q) return [];

  const pc = normalisePostcode(q);
  const oc = pc ? null : outcodeOf(q);
  const pcHit = pc ? await postcodeLookup(pc).catch(() => null) : null;
  // A house number or street with the postcode ("12 High St WA6 6UN") searches near that postcode.
  const rest = pc ? q.replace(/[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/i, '').replace(/[,\s]+$/, '').trim() : q;

  const [addr, biz, area] = await Promise.all([
    rest ? photon(pcHit && rest !== q ? `${rest}, ${pcHit.postcode}` : rest, pcHit).catch(() => []) : Promise.resolve<Place[]>([]),
    whichDoor(q).catch(() => []),
    oc ? outcodeLookup(oc).catch(() => null) : Promise.resolve(null),
  ]);

  const list: Place[] = [];
  const add = (p: Place) => { if (!list.some(x => samePlace(x, p))) list.push(p); };
  if (pc && rest) addr.forEach(add); // the exact house first when a postcode was given
  biz.forEach(add);
  if (pcHit) add({ name: pcHit.postcode, address: pcHit.area ? `${pcHit.postcode}, ${pcHit.area}` : pcHit.postcode, lat: pcHit.lat, lon: pcHit.lon, door: null });
  if (!(pc && rest)) addr.forEach(add);
  if (area) add(area);
  return list.slice(0, 6);
}
