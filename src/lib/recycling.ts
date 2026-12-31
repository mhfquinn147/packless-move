// Packaging drop-off points near you, from OpenStreetMap (free, via the public Overpass API).
// Only the search area (your rounded position and a radius) is sent.

export type Takes = 'bags' | 'cardboard' | 'glass' | 'cans' | 'clothes' | 'garden' | 'batteries' | 'charity' | 'parcels' | 'centre' | 'foodbank' | 'warm' | 'point';

export const TAKES_LABEL: Record<Takes, string> = {
  bags: 'Bags and soft plastics',
  cardboard: 'Cardboard and paper',
  glass: 'Glass',
  cans: 'Cans',
  clothes: 'Clothes',
  garden: 'Garden waste',
  batteries: 'Batteries',
  charity: 'Charity shop',
  parcels: 'Parcel returns',
  centre: 'Recycling centre',
  foodbank: 'Food bank',
  warm: 'Warm space',
  point: 'Reuse Crew Point',
};

export interface DropOff {
  id: string;
  name: string;
  lat: number;
  lon: number;
  takes: Takes[];
  /** Straight-line distance in miles. */
  miles: number;
  /** OpenStreetMap opening_hours, when mapped. */
  hours?: string;
  /** A big supermarket: most have a soft plastics bin indoors, but the map can't prove this one does. */
  askInside?: boolean;
}

const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

type Tags = Record<string, string | undefined>;
export interface OsmElement { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Tags }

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
  if (yes(t, 'green_waste', 'garden_waste')) out.push('garden');
  if (yes(t, 'batteries')) out.push('batteries');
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
    out.push({ id: `${e.type}/${e.id}`, name, lat: pLat, lon: pLon, takes, miles: Math.round(milesBetween(lat, lon, pLat, pLon) * 10) / 10, ...(t.opening_hours ? { hours: t.opening_hours } : {}) });
  }
  return out.sort((a, b) => a.miles - b.miles).slice(0, 25);
}

/** What a "near me" search is for. */
export type NearKind = 'recycling' | 'foodbank' | 'warm' | 'charity' | 'point';

/** Works out from typed or spoken words whether someone wants a near-me list. */
export function nearKindFromWords(words: string): NearKind | null {
  const t = words.toLowerCase();
  if (/food ?banks?/.test(t)) return 'foodbank';
  if (/warm (spaces?|places?|hubs?|banks?)|somewhere warm/.test(t)) return 'warm';
  if (/charity (shops?|stores?)|charity near/.test(t)) return 'charity';
  if (/(packless|reuse crew) (points?|shops?)/.test(t)) return 'point';
  if (/recycl|\btip\b|bottle bank|carrier bag|drop off packaging/.test(t)) return 'recycling';
  return null;
}

/** Who we are, as the map servers now ask apps to say (no contact details, just the website). */
export const MAP_USER_AGENT = 'TheReuseCrew/1.0 (Android app; +https://thereusecrew.com)';

/** One Overpass query for any of [filters] (e.g. `["amenity"="recycling"]`) around a rounded position. */
export function overpassQuery(filters: string[], lat: number, lon: number, radiusM: number): string {
  const la = lat.toFixed(3);
  const lo = lon.toFixed(3);
  const parts = filters.map(f => `node${f}(around:${radiusM},${la},${lo});way${f}(around:${radiusM},${la},${lo});`).join('');
  return `[out:json][timeout:20];(${parts});out center 120;`;
}

/** Weekly area files of UK drop-off places, built from OpenStreetMap by the "Places data" workflow. */
export const PLACES_BASE = 'https://raw.githubusercontent.com/mhfquinn147/packless-move/places-data';

/** The quarter-degree area files that cover a circle: "<floor(lat*4)>_<floor(lon*4)>". */
export function tileKeysFor(lat: number, lon: number, radiusM: number): string[] {
  const dLat = radiusM / 111_000;
  const dLon = radiusM / (111_000 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const keys: string[] = [];
  for (let i = Math.floor((lat - dLat) * 4); i <= Math.floor((lat + dLat) * 4); i++) {
    for (let j = Math.floor((lon - dLon) * 4); j <= Math.floor((lon + dLon) * 4); j++) keys.push(`${i}_${j}`);
  }
  return keys;
}

/** `["amenity"="recycling"]` → ['amenity', 'recycling']; anything fancier (a name search) → null. */
export function simpleFilter(f: string): [string, string] | null {
  const m = /^\["([^"]+)"="([^"]+)"\]$/.exec(f);
  return m ? [m[1]!, m[2]!] : null;
}

/** Keeps the elements that match any filter and lie within the circle. */
export function pickNearby(els: OsmElement[], filters: [string, string][], lat: number, lon: number, radiusM: number): OsmElement[] {
  const miles = radiusM / 1609.34;
  return els.filter(e => {
    const t = e.tags ?? {};
    if (!filters.some(([k, v]) => t[k] === v)) return false;
    const pLat = e.lat ?? e.center?.lat;
    const pLon = e.lon ?? e.center?.lon;
    return typeof pLat === 'number' && typeof pLon === 'number' && milesBetween(lat, lon, pLat, pLon) <= miles;
  });
}

let placesReady: boolean | null = null;
const tileCache = new Map<string, OsmElement[]>();

async function getJson(url: string, ms: number): Promise<{ status: number; body: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    return { status: res.status, body: res.ok ? await res.json() : null };
  } finally {
    clearTimeout(timer);
  }
}

/** Places from the weekly area files, or null when they can't be used (fall back to Overpass). */
async function fromAreaFiles(filters: string[], lat: number, lon: number, radiusM: number): Promise<OsmElement[] | null> {
  const simple = filters.map(simpleFilter);
  if (simple.some(f => f === null)) return null;
  try {
    if (placesReady === null) placesReady = (await getJson(`${PLACES_BASE}/manifest.json`, 8000)).status === 200;
    if (!placesReady) return null;
    const lists = await Promise.all(tileKeysFor(lat, lon, radiusM).map(async key => {
      const hit = tileCache.get(key);
      if (hit) return hit;
      const { status, body } = await getJson(`${PLACES_BASE}/tiles/${key}.json`, 10000);
      if (status === 404) { tileCache.set(key, []); return []; }
      if (status !== 200) throw new Error(`HTTP ${status}`);
      const els = ((body as { elements?: OsmElement[] })?.elements) ?? [];
      tileCache.set(key, els);
      return els;
    }));
    return pickNearby(lists.flat(), simple as [string, string][], lat, lon, radiusM);
  } catch {
    return null;
  }
}

// Answers kept for ten minutes, so going back and forth between kinds doesn't ask the servers again.
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; els: OsmElement[] }>();

/** Asks the OpenStreetMap Overpass service, trying each mirror in turn. The query goes in a POST body with
 *  a named User-Agent: the main server now turns away anonymous GET requests. A busy server can answer
 *  "OK" with no places and a note saying it gave up, so that counts as a failure too. */
export async function overpass(filter: string | string[], lat: number, lon: number, radiusM: number): Promise<OsmElement[]> {
  const q = overpassQuery(Array.isArray(filter) ? filter : [filter], lat, lon, radiusM);
  const hit = cache.get(q);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.els;
  const local = await fromAreaFiles(Array.isArray(filter) ? filter : [filter], lat, lon, radiusM);
  if (local) {
    cache.set(q, { at: Date.now(), els: local });
    return local;
  }
  let lastError: unknown = null;
  for (const m of MIRRORS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(m, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': MAP_USER_AGENT },
        body: `data=${encodeURIComponent(q)}`,
        signal: ctrl.signal,
      });
      // 429 (too many) or 406 (refused): move on to the next server rather than asking this one again.
      if (!res.ok) { lastError = new Error(`HTTP ${res.status}`); continue; }
      const body = (await res.json()) as { elements?: OsmElement[]; remark?: string };
      if (overpassGaveUp(body)) { lastError = new Error(body.remark); continue; }
      const els = body.elements ?? [];
      cache.set(q, { at: Date.now(), els });
      return els;
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error('No answer');
}

/** True when Overpass answered but stopped early (timeout, out of memory), so the empty list means nothing. */
export function overpassGaveUp(body: { elements?: unknown[]; remark?: string } | null): boolean {
  return !!body?.remark && /error|timed out|out of memory|too busy/i.test(body.remark) && (body.elements?.length ?? 0) === 0;
}

export async function findDropOffs(lat: number, lon: number, radiusM = 8000): Promise<DropOff[]> {
  return parseDropOffs({ elements: await overpass('["amenity"="recycling"]', lat, lon, radiusM) }, lat, lon);
}

/** Chains that say they collect soft plastics in store. Their bins are indoors, so the map rarely shows them. */
const SOFT_PLASTIC_SHOPS = ['Tesco', 'Sainsbury', 'Morrisons', 'Waitrose', 'Aldi', 'Lidl', 'Asda', 'Co-op'];
/** A regular expression, so it is always asked of Overpass: the weekly area files don't hold supermarkets. */
export const SUPERMARKET_FILTER = `["shop"="supermarket"]["name"~"${SOFT_PLASTIC_SHOPS.join('|')}",i]`;
/** Small branches often have no bin, so they are left out. */
const SMALL_BRANCH = /\b(express|local|daily|metro|little|petrol|on the move)\b/i;

/** Big supermarkets as soft plastics drop-offs, nearest first. */
export function parseSupermarkets(els: OsmElement[], lat: number, lon: number): DropOff[] {
  const big = els.filter(e => { const n = e.tags?.name ?? ''; return n !== '' && !SMALL_BRANCH.test(n); });
  return parsePlaces(big, lat, lon, 'bags', 'Supermarket').map(d => ({ ...d, askInside: true }));
}

export async function findSoftPlastics(lat: number, lon: number, radiusM = 16000): Promise<DropOff[]> {
  return parseSupermarkets(await overpass(SUPERMARKET_FILTER, lat, lon, radiusM), lat, lon);
}

/** Recycling points plus the nearest few supermarkets. If one search fails, the other still shows. */
export async function findRecyclingNear(lat: number, lon: number): Promise<DropOff[]> {
  const [points, shops] = await Promise.allSettled([findDropOffs(lat, lon), findSoftPlastics(lat, lon, 8000)]);
  if (points.status === 'rejected' && shops.status === 'rejected') throw points.reason;
  return [...(points.status === 'fulfilled' ? points.value : []), ...(shops.status === 'fulfilled' ? shops.value.slice(0, 8) : [])].sort((a, b) => a.miles - b.miles);
}

/** Turns Overpass answers for one kind of place into a sorted list, with duplicates removed. */
export function parsePlaces(els: OsmElement[], lat: number, lon: number, take: Takes, fallback: string): DropOff[] {
  const seen = new Set<string>();
  const out: DropOff[] = [];
  for (const e of els) {
    const t = e.tags ?? {};
    const pLat = e.lat ?? e.center?.lat;
    const pLon = e.lon ?? e.center?.lon;
    if (typeof pLat !== 'number' || typeof pLon !== 'number') continue;
    const name = t.name || t.operator || fallback;
    const key = `${name}|${pLat.toFixed(3)}|${pLon.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: `${e.type}/${e.id}`, name, lat: pLat, lon: pLon, takes: [take], miles: Math.round(milesBetween(lat, lon, pLat, pLon) * 10) / 10, ...(t.opening_hours ? { hours: t.opening_hours } : {}) });
  }
  return out.sort((a, b) => a.miles - b.miles).slice(0, 25);
}

export const parseFoodBanks = (els: OsmElement[], lat: number, lon: number) => parsePlaces(els, lat, lon, 'foodbank', 'Food bank');

async function findEither(filters: [string, string], lat: number, lon: number, radiusM: number): Promise<OsmElement[]> {
  // One request for both, so the servers see half as many.
  return overpass(filters, lat, lon, radiusM);
}

export async function findFoodBanks(lat: number, lon: number, radiusM = 15000): Promise<DropOff[]> {
  return parseFoodBanks(await findEither(['["amenity"="food_bank"]', '["social_facility"="food_bank"]'], lat, lon, radiusM), lat, lon);
}

/**
 * Libraries and community centres: the places that most often open as warm spaces in winter.
 * The map doesn't say which ones are running one, so the screen tells people to check first.
 */
export async function findWarmSpaces(lat: number, lon: number, radiusM = 8000): Promise<DropOff[]> {
  return parsePlaces(await findEither(['["amenity"="library"]', '["amenity"="community_centre"]'], lat, lon, radiusM), lat, lon, 'warm', 'Community centre');
}

/** Charity shops near you, for donating clothes, books and homeware (and Reuse Hubs, as they open). */
export async function findCharityShops(lat: number, lon: number, radiusM = 8000): Promise<DropOff[]> {
  return parsePlaces(await overpass('["shop"="charity"]', lat, lon, radiusM), lat, lon, 'charity', 'Charity shop');
}

/** Charity shops and parcel return points (post offices, parcel lockers), for drop-off runs. */
export async function findErrandPlaces(kinds: Takes[], lat: number, lon: number, radiusM = 16000): Promise<DropOff[]> {
  const jobs: Promise<DropOff[]>[] = [];
  if (kinds.includes('bags')) jobs.push(findSoftPlastics(lat, lon, radiusM));
  if (kinds.includes('charity')) jobs.push(overpass('["shop"="charity"]', lat, lon, radiusM).then(e => parsePlaces(e, lat, lon, 'charity', 'Charity shop')));
  if (kinds.includes('parcels')) {
    jobs.push(overpass(['["amenity"="post_office"]', '["amenity"="parcel_locker"]'], lat, lon, radiusM).then(e => [
      ...parsePlaces(e.filter(x => x.tags?.amenity === 'post_office'), lat, lon, 'parcels', 'Post office'),
      ...parsePlaces(e.filter(x => x.tags?.amenity === 'parcel_locker'), lat, lon, 'parcels', 'Parcel locker'),
    ]));
  }
  const res = await Promise.allSettled(jobs);
  // Charity shops also take clothes and shoes.
  return res.flatMap(r => (r.status === 'fulfilled' ? r.value : [])).map(d => (d.takes.includes('charity') ? { ...d, takes: ['charity', 'clothes'] as Takes[] } : d));
}

/** Reuse Crew Points (partner shops). None are live yet: add each one here when it joins. */
export const PACKLESS_POINTS: { name: string; lat: number; lon: number }[] = [];

export function findPoints(lat: number, lon: number): DropOff[] {
  return PACKLESS_POINTS
    .map(p => ({ id: `point/${p.name}`, name: p.name, lat: p.lat, lon: p.lon, takes: ['point' as Takes], miles: Math.round(milesBetween(lat, lon, p.lat, p.lon) * 10) / 10 }))
    .sort((a, b) => a.miles - b.miles);
}

export async function findNear(kind: NearKind, lat: number, lon: number): Promise<DropOff[]> {
  if (kind === 'foodbank') return findFoodBanks(lat, lon);
  if (kind === 'warm') return findWarmSpaces(lat, lon);
  if (kind === 'charity') return findCharityShops(lat, lon);
  if (kind === 'point') return findPoints(lat, lon);
  return findRecyclingNear(lat, lon);
}
