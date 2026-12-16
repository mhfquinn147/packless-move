// Finds a place to drive to, like a sat nav's search. Free sources, asked together; only the
// typed words and your rounded position (to rank nearby places first) are sent:
//  - postcodes.io for UK postcodes (with or without the space, full or just the first half)
//  - Photon (OpenStreetMap) for addresses, streets, shops, fuel stations, chargers, anything named
//  - WhichDoor's search (same owner), which also knows the best stop point, door and fuel prices
//  - OpenStreetMap shops and places by name within about 15 miles of you (catches retail parks
//    and branches the address search ranks below ones far away)
//  - Nominatim (OpenStreetMap) as a fallback when the others find little nearby
import { normalisePostcode, outcodeOf } from './postcode';
import { overpass } from './recycling';

export interface Place {
  name: string;
  address: string;
  lat: number;
  lon: number;
  door: string | null;
  /** The door's own position, when WhichDoor knows it. */
  doorLat?: number;
  doorLon?: number;
  /** Miles from you, when your position is known. */
  miles?: number;
  /** OpenStreetMap opening_hours, when known. */
  hours?: string;
}

export interface Near { lat: number; lon: number }

const WHICHDOOR = 'https://whichdoor.uk/api/voice-search';
const POSTCODES = 'https://api.postcodes.io';
const PHOTON = 'https://photon.komoot.io/api/';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const HEADERS = { 'User-Agent': 'TheReuseCrew/1.0 (Android app; +https://thereusecrew.com)', Accept: 'application/json' };
const TIMEOUT_MS = 8000;

async function getJson(url: string): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: HEADERS });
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
  const body = (await getJson(`${PHOTON}?q=${encodeURIComponent(q)}&limit=12&lang=en${bias}&location_bias_scale=0.3`)) as { features?: PhotonFeature[] } | null;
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

async function whichDoor(q: string, near: Near | null): Promise<Place[]> {
  const at = near ? `&lat=${near.lat.toFixed(4)}&lon=${near.lon.toFixed(4)}` : '';
  const body = (await getJson(`${WHICHDOOR}?q=${encodeURIComponent(q)}${at}&mode=delivering`)) as { results?: WdRaw[] } | null;
  const out: Place[] = [];
  for (const r of body?.results ?? []) {
    const lat = r.stop?.lat ?? r.door?.lat ?? r.lat;
    const lon = r.stop?.lon ?? r.door?.lon ?? r.lon;
    if (!num(lat) || !num(lon)) continue;
    const dl = r.door?.lat, dn = r.door?.lon;
    out.push({ name: r.name || q, address: r.address ?? '', lat, lon, door: r.door?.label || null, ...(num(dl) && num(dn) ? { doorLat: dl, doorLon: dn } : {}) });
  }
  return out;
}

interface NominatimHit { lat?: string; lon?: string; name?: string; display_name?: string }

async function nominatim(q: string, near: Near | null): Promise<Place[]> {
  const box = near ? `&viewbox=${near.lon - 0.5},${near.lat + 0.3},${near.lon + 0.5},${near.lat - 0.3}` : '';
  const body = (await getJson(`${NOMINATIM}?format=jsonv2&countrycodes=gb&limit=8&q=${encodeURIComponent(q)}${box}`)) as NominatimHit[] | null;
  return (body ?? []).flatMap(h => {
    const lat = Number(h.lat), lon = Number(h.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const parts = (h.display_name ?? '').split(', ');
    const name = h.name || parts[0] || q;
    const address = parts.filter(p => p !== name && !/^United Kingdom$|^England$|^Wales$|^Scotland$/.test(p)).slice(0, 3).join(', ');
    return [{ name, address, lat, lon, door: null }];
  });
}

/** The words of a name search, as an Overpass pattern that ignores apostrophes and case. */
export function namePattern(word: string): string | null {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (w.length < 3) return null;
  return w.split('').join("['’]?");
}

/** Named shops and places near you whose name contains the longest word typed ("Barnardos" in "Barnardos runcorn"). */
async function namedNearby(q: string, near: Near): Promise<Place[]> {
  const words = q.split(/\s+/).filter(w => /[a-z]/i.test(w)).sort((a, b) => b.length - a.length);
  const pat = words[0] ? namePattern(words[0]) : null;
  if (!pat) return [];
  const els = await overpass(`["name"~"${pat}",i]`, near.lat, near.lon, 25000);
  return els.flatMap(e => {
    const t = e.tags ?? {};
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!num(lat) || !num(lon) || !t.name) return [];
    const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
    const address = [street, t['addr:place'], t['addr:city'] || t['addr:town'], t['addr:postcode']].filter(Boolean).join(', ');
    return [{ name: t.name, address, lat, lon, door: null, ...(t.opening_hours ? { hours: t.opening_hours } : {}) }];
  });
}

function milesFrom(near: Near, p: Place): number {
  const k = Math.cos((near.lat * Math.PI) / 180) * 69.17;
  return Math.round(Math.hypot((p.lon - near.lon) * k, (p.lat - near.lat) * 69.05) * 10) / 10;
}

/** Roughly 25 m apart or more counts as a different place. */
function samePlace(a: Place, b: Place): boolean {
  return Math.abs(a.lat - b.lat) < 0.00025 && Math.abs(a.lon - b.lon) < 0.0004;
}

export async function searchPlaces(query: string, near: Near | null = null): Promise<Place[]> {
  const q = query.trim();
  if (!q) return [];

  const pc = normalisePostcode(q);
  const oc = pc ? null : outcodeOf(q);
  const pcHit = pc ? await postcodeLookup(pc).catch(() => null) : null;
  // A house number or street with the postcode ("12 High St WA6 6UN") searches near that postcode.
  const rest = pc ? q.replace(/[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/i, '').replace(/[,\s]+$/, '').trim() : q;

  const [addr, biz, area, named] = await Promise.all([
    rest ? photon(pcHit && rest !== q ? `${rest}, ${pcHit.postcode}` : rest, pcHit ?? near).catch(() => []) : Promise.resolve<Place[]>([]),
    whichDoor(q, near).catch(() => []),
    oc ? outcodeLookup(oc).catch(() => null) : Promise.resolve(null),
    !pc && near ? namedNearby(q, near).catch(() => []) : Promise.resolve<Place[]>([]),
  ]);

  const list: Place[] = [];
  const add = (p: Place) => { if (!list.some(x => samePlace(x, p))) list.push(p); };
  if (pc && rest) addr.forEach(add); // the exact house first when a postcode was given
  biz.forEach(add);
  if (pcHit) add({ name: pcHit.postcode, address: pcHit.area ? `${pcHit.postcode}, ${pcHit.area}` : pcHit.postcode, lat: pcHit.lat, lon: pcHit.lon, door: null });
  if (!(pc && rest)) addr.forEach(add);
  named.forEach(add);
  if (area) add(area);
  const centre = pcHit ?? near;
  if (list.filter(p => !centre || milesFrom(centre, p) <= 30).length < 2) (await nominatim(q, centre).catch(() => [])).forEach(add);
  if (!near) return list.slice(0, 8);
  return rankNear(list.map(p => ({ ...p, miles: milesFrom(near, p) })), pc && rest ? 1 : 0).slice(0, 8);
}

/**
 * Nearest first, like a sat nav. When a postcode was given, the first [keep] results (the exact
 * address) stay on top. Places over 60 miles away are dropped when anything nearer was found.
 */
export function rankNear(list: Place[], keep = 0): Place[] {
  const head = list.slice(0, keep);
  const tail = list.slice(keep);
  const close = tail.filter(p => (p.miles ?? 0) <= 60);
  return [...head, ...(close.length > 0 ? close : tail).sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0))];
}
