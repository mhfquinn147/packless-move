// Finds a place to drive to. Uses WhichDoor's search (same owner), which also knows the best
// stop point and door. Only the typed search words are sent.
export interface Place {
  name: string;
  address: string;
  lat: number;
  lon: number;
  door: string | null;
}

const SEARCH = 'https://whichdoor.uk/api/voice-search';

interface Raw {
  name?: string;
  address?: string;
  lat?: number;
  lon?: number;
  stop?: { lat?: number; lon?: number };
  door?: { lat?: number; lon?: number; label?: string };
}

export async function searchPlaces(query: string): Promise<Place[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(`${SEARCH}?q=${encodeURIComponent(q)}&mode=delivering`);
  if (!res.ok) throw new Error('Search unavailable');
  const body = (await res.json()) as { results?: Raw[] };
  const out: Place[] = [];
  for (const r of body.results ?? []) {
    const lat = r.stop?.lat ?? r.door?.lat ?? r.lat;
    const lon = r.stop?.lon ?? r.door?.lon ?? r.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    out.push({ name: r.name || q, address: r.address ?? '', lat, lon, door: r.door?.label || null });
  }
  return out.slice(0, 5);
}
