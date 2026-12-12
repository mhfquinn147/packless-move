// Starting and finishing journeys, shared by the quick start and the full planner.
import type { Capacity, Journey, JourneyType } from '@/domain/types';
import { newId } from '@/lib/ids';
import { emptyEvidence, repo } from './store';

export interface StartInput {
  destination: string;
  destLat?: number | null;
  destLon?: number | null;
  origin?: string;
  type?: JourneyType;
  capacity: Capacity;
  odometer: number | null;
  energyPct: number | null;
  plannedMiles?: number | null;
  maxExtraMiles?: number | null;
  maxExtraMinutes?: number | null;
  minExtraEarningsPence?: number | null;
  startNow?: boolean;
}

/** Returns the new journey, or null if another journey is already under way. */
export async function createJourney(input: StartInput): Promise<Journey | null> {
  const startNow = input.startNow ?? true;
  const [vehicles, activeId, journeys] = await Promise.all([repo.listVehicles(), repo.activeVehicleId(), repo.listJourneys()]);
  if (startNow && journeys.some(j => j.status === 'active')) return null;
  const vehicle = vehicles.find(v => v.id === activeId) ?? vehicles[0];
  if (!vehicle) return null;
  const now = new Date().toISOString();
  const j: Journey = {
    id: newId(),
    type: input.type ?? 'existing',
    status: startNow ? 'active' : 'planned',
    vehicleId: vehicle.id,
    origin: input.origin?.trim() || 'Current location',
    destination: input.destination.trim(),
    destLat: input.destLat ?? null,
    destLon: input.destLon ?? null,
    plannedDeparture: startNow ? now : null,
    expectedArrival: null,
    capacity: input.capacity,
    maxExtraMiles: input.maxExtraMiles ?? null,
    maxExtraMinutes: input.maxExtraMinutes ?? null,
    minExtraEarningsPence: input.minExtraEarningsPence ?? null,
    plannedMiles: input.plannedMiles ?? null,
    createdAt: now,
    startedAt: startNow ? now : null,
    endedAt: null,
  };
  await repo.saveJourney(j);
  const e = emptyEvidence(j.id);
  e.startOdometer.value = input.odometer;
  e.startEnergyPct.value = input.energyPct;
  await repo.saveEvidence(e);
  return j;
}

/** The last odometer reading logged, to pre-fill the next start. */
export async function lastOdometer(): Promise<number | null> {
  const journeys = await repo.listJourneys();
  for (const j of journeys) {
    const e = await repo.getEvidence(j.id);
    const v = e?.endOdometer.value ?? null;
    if (v !== null) return v;
  }
  return null;
}
