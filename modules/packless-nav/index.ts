// Our own turn-by-turn sat nav (Ferrostar on MapLibre), the same engine WhichDoor uses.
import { requireOptionalNativeModule } from 'expo';

export interface NavRequest {
  lat: number;
  lon: number;
  name: string;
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
}

const native = requireOptionalNativeModule<NativeNav>('PacklessNav');

export function navAvailable(): boolean {
  return native !== null;
}

export async function startNavigation(req: NavRequest): Promise<NavResult> {
  if (!native) return 'failed';
  return native.start(req);
}
