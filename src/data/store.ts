// Small app-wide access to the repository, plus a "something changed" signal so screens refresh.
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Journey, JourneyEvidence, Vehicle } from '@/domain/types';
import { newId } from '@/lib/ids';
import { localRepository } from './localRepository';
import type { Repository } from './repository';

export const repo: Repository = localRepository;

/** The founder's van, created once on first launch. Every detail can be edited. */
/** The van a new driver starts with: diesel or petrol, like most delivery vans. They set it in Profile. */
export const STARTER_VEHICLE_NAME = 'My van';

export function founderVehicle(): Vehicle {
  return {
    id: newId(),
    name: STARTER_VEHICLE_NAME,
    make: 'Van',
    model: '(tap to set)',
    year: null,
    vehicleClass: 'swb_van',
    powertrain: 'combustion',
    batteryKwh: null,
    payloadKg: null,
    cargoM3: null,
    energyPricePence: null,
  };
}

export async function ensureStarterVehicle(): Promise<void> {
  const list = await repo.listVehicles();
  if (list.length > 0) return;
  const v = founderVehicle();
  await repo.saveVehicle(v);
  await repo.setActiveVehicle(v.id);
}

export function emptyEvidence(journeyId: string): JourneyEvidence {
  const blank = { value: null, measured: true };
  return {
    journeyId,
    startOdometer: { ...blank },
    endOdometer: { ...blank },
    startEnergyPct: { ...blank },
    endEnergyPct: { ...blank },
    energyUsed: { ...blank },
    energyCostPence: { ...blank },
    collectionStops: 0,
    productsCollected: 0,
    productsDelivered: 0,
    loadingMinutes: null,
    notes: '',
  };
}

/** Loads data whenever the screen comes into view. */
export function useLoad<T>(load: () => Promise<T>, initial: T): [T, () => void] {
  const [data, setData] = useState<T>(initial);
  const run = useCallback(() => {
    load().then(setData).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(run);
  return [data, run];
}

export interface Overview {
  vehicle: Vehicle | null;
  active: Journey | null;
  today: Journey[];
}

export async function loadOverview(): Promise<Overview> {
  const [vehicles, activeId, journeys] = await Promise.all([repo.listVehicles(), repo.activeVehicleId(), repo.listJourneys()]);
  const vehicle = vehicles.find(v => v.id === activeId) ?? vehicles[0] ?? null;
  const active = journeys.find(j => j.status === 'active') ?? null;
  const day = new Date().toDateString();
  const today = journeys.filter(j => new Date(j.createdAt).toDateString() === day);
  return { vehicle, active, today };
}
