// Our own sat nav when it's available; Google Maps or Waze otherwise.
import { navAvailable, startNavigation, type NavResult } from '../../modules/packless-nav';
import type { Journey, Vehicle } from '@/domain/types';
import { openInGoogleMaps } from './navigation';

const ROUTING_URL = process.env.EXPO_PUBLIC_ROUTING_URL ?? '';

export function ownSatNavReady(): boolean {
  return navAvailable() && ROUTING_URL !== '';
}

export async function navigate(j: Journey, v: Vehicle | null): Promise<NavResult | 'handed-off'> {
  if (ownSatNavReady() && typeof j.destLat === 'number' && typeof j.destLon === 'number') {
    return startNavigation({
      lat: j.destLat,
      lon: j.destLon,
      name: j.destination,
      routingUrl: ROUTING_URL,
      vehicle: v?.vehicleClass === 'car' ? 'car' : 'van',
    });
  }
  await openInGoogleMaps(j.destination);
  return 'handed-off';
}
