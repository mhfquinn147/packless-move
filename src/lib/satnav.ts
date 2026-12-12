// Our own sat nav when it's available; Google Maps or Waze otherwise.
import { navAvailable, startNavigation, type NavResult } from '../../modules/packless-nav';
import type { Journey, Vehicle } from '@/domain/types';
import { openInGoogleMaps } from './navigation';

const ROUTING_URL = process.env.EXPO_PUBLIC_ROUTING_URL ?? '';

/** Our routing server (empty in builds without it). */
export function routingUrl(): string {
  return ROUTING_URL;
}

export function ownSatNavReady(): boolean {
  return navAvailable() && ROUTING_URL !== '';
}

export interface Destination {
  name: string;
  /** Typed address, used when handing off to Google Maps. */
  address?: string;
  lat?: number | null;
  lon?: number | null;
  door?: string | null;
}

/** Drives to a place with our own sat nav when it can, otherwise hands off to Google Maps. */
export async function navigateTo(d: Destination, v: Vehicle | null): Promise<NavResult | 'handed-off'> {
  if (ownSatNavReady() && typeof d.lat === 'number' && typeof d.lon === 'number') {
    return startNavigation({
      lat: d.lat,
      lon: d.lon,
      name: d.name,
      address: d.address ?? '',
      door: d.door ?? '',
      routingUrl: ROUTING_URL,
      vehicle: v?.vehicleClass === 'car' ? 'car' : 'van',
    });
  }
  await openInGoogleMaps(d.address || d.name);
  return 'handed-off';
}

export function navigate(j: Journey, v: Vehicle | null): Promise<NavResult | 'handed-off'> {
  return navigateTo({ name: j.destination, lat: j.destLat, lon: j.destLon }, v);
}
