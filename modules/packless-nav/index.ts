// Our own turn-by-turn sat nav (Ferrostar on MapLibre), the same engine WhichDoor uses.
import { requireOptionalNativeModule } from 'expo';

export interface NavRequest {
  lat: number;
  lon: number;
  name: string;
  /** Street address, for the house number in the door countdown. */
  address?: string;
  /** The door to use, when WhichDoor knows it. */
  door?: string;
  /** The door's position (0,0 when unknown). */
  doorLat?: number;
  doorLon?: number;
  /** 'auto' = flat while driving, 3D near the stop; 'flat'; or '3d' all the time. */
  mapMode?: MapMode;
  routingUrl: string;
  /** "van" or "car". */
  vehicle: 'van' | 'car';
  /** Test only: drive the route with a simulated position. */
  simulate?: boolean;
}

/** How the drive ended. */
export type NavResult = 'arrived' | 'exited' | 'no_location' | 'no_route' | 'failed';

interface NativeNav {
  start(req: NavRequest): Promise<NavResult>;
  syncRun(stopsJson: string, routingUrl: string, mapMode: string): void;
  takeCarResults(): string;
  setDriverMode?(on: boolean): void;
  setMusicAutoPause?(on: boolean): void;
  getMusicAutoPause?(): boolean;
  music?(action: string): void;
  playFromSearch?(query: string): boolean;
  takeCarCrash?(): string | null;
  readText(uri: string): Promise<string[]>;
}

export type MapMode = 'auto' | 'flat' | '3d';

/** A stop as the car screen shows it. */
export interface CarStop {
  id: string;
  kind: 'drop' | 'collection' | 'packless';
  name: string;
  address: string;
  lat: number | null;
  lon: number | null;
  parcels: number;
  door: string | null;
  doorLat: number | null;
  doorLon: number | null;
  locker: number | null;
}

/** What the driver ticked off on the car screen. */
export interface CarResult {
  id: string;
  status: 'done' | 'failed';
  at: number;
}

const native = requireOptionalNativeModule<NativeNav>('PacklessNav');

export function navAvailable(): boolean {
  return native !== null;
}

export async function startNavigation(req: NavRequest): Promise<NavResult> {
  if (!native) return 'failed';
  return native.start(req);
}

/** Gives the Android Auto screen today's to-do stops, in run order. */
export function syncCarRun(stops: CarStop[], routingUrl: string, mapMode: MapMode): void {
  try { native?.syncRun(JSON.stringify(stops), routingUrl, mapMode); } catch { /* no car module in this build */ }
}

/** Stops ticked off in the car since last asked (each is returned once). */
/** Tells the car screen whether to show the driver's run (driver mode) or only Near me. */
export function setCarDriverMode(on: boolean): void {
  try { native?.setDriverMode?.(on); } catch { /* no car module in this build */ }
}

/** The last car screen crash (shown once), or null. */
export function takeCarCrash(): string | null {
  try { return native?.takeCarCrash?.() ?? null; } catch { return null; }
}

export function takeCarResults(): CarResult[] {
  if (!native) return [];
  try {
    const parsed: unknown = JSON.parse(native.takeCarResults());
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is CarResult => typeof r === 'object' && r !== null && typeof (r as CarResult).id === 'string' &&
        ((r as CarResult).status === 'done' || (r as CarResult).status === 'failed'),
    );
  } catch { return []; }
}

/** The lines of text in a photo, read on the phone. Empty if this build can't read text. */
export async function readText(uri: string): Promise<string[]> {
  if (!native) return [];
  try { return await native.readText(uri); } catch { return []; }
}

/** Pause music and podcasts as each stop comes up, and carry on when the next drive starts. */
export function setMusicAutoPause(on: boolean): void {
  try { native?.setMusicAutoPause?.(on); } catch { /* not in this build */ }
}

export function getMusicAutoPause(): boolean {
  try { return native?.getMusicAutoPause?.() ?? true; } catch { return true; }
}
