// Core records for PACKLESS Move. Phase 1 keeps these on the phone only.

export type VehicleClass = 'car' | 'small_van' | 'swb_van' | 'lwb_van' | 'luton' | 'larger_commercial';
export type Powertrain = 'electric' | 'combustion' | 'hybrid';

export interface Vehicle {
  id: string;
  name: string;
  make: string;
  model: string;
  year: number | null;
  vehicleClass: VehicleClass;
  powertrain: Powertrain;
  /** Usable battery size for electric vehicles, kWh. */
  batteryKwh: number | null;
  /** Payload in kg, where known. */
  payloadKg: number | null;
  /** Cargo volume in cubic metres, where known. */
  cargoM3: number | null;
  /** Price paid per kWh (electric) or per litre (combustion), in pence. Used for estimates only. */
  energyPricePence: number | null;
}

export type JourneyType = 'existing' | 'return' | 'recurring' | 'dedicated';
export type JourneyStatus = 'planned' | 'active' | 'completed';

/** Quick capacity choices. An estimate only: never a substitute for load checks. */
export type Capacity = 'empty' | 'p75' | 'p50' | 'p25' | 'none';

export interface Journey {
  id: string;
  type: JourneyType;
  status: JourneyStatus;
  vehicleId: string;
  origin: string;
  destination: string;
  /** Where the destination is, when it was found by search (for our own sat nav). */
  destLat?: number | null;
  destLon?: number | null;
  plannedDeparture: string | null; // ISO
  expectedArrival: string | null; // ISO
  capacity: Capacity;
  maxExtraMiles: number | null;
  maxExtraMinutes: number | null;
  minExtraEarningsPence: number | null;
  plannedMiles: number | null;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
}

/** A value and whether it was measured (read off the vehicle) or estimated. */
export interface Reading {
  value: number | null;
  measured: boolean;
}

export interface JourneyEvidence {
  journeyId: string;
  startOdometer: Reading;
  endOdometer: Reading;
  startEnergyPct: Reading; // battery % or fuel %
  endEnergyPct: Reading;
  energyUsed: Reading; // kWh or litres, from the vehicle or charger
  energyCostPence: Reading;
  collectionStops: number;
  productsCollected: number;
  productsDelivered: number;
  loadingMinutes: number | null;
  notes: string;
}

export interface EvidenceEdit {
  id: string;
  journeyId: string;
  field: string;
  oldValue: string;
  newValue: string;
  reason: string;
  at: string;
}

export interface SavedRoute {
  id: string;
  name: string;
  origin: string;
  destination: string;
  plannedMiles: number | null;
}

/** A collection opportunity. Phase 1 only ever shows clearly marked demonstration ones. */
export interface Opportunity {
  id: string;
  isDemo: true;
  summary: string;
  products: number;
  pickups: number;
  handovers: number;
  extraMiles: number;
  extraMinutes: number;
  paymentPence: number;
  weightKg: number;
  handling: string;
  collectBy: string;
  handoverBy: string;
}

/** One stop on today's run: the driver's own drops and collections, and later PACKLESS ones. */
export type StopKind = 'drop' | 'collection' | 'packless';
export type StopStatus = 'todo' | 'done' | 'failed';

export interface Stop {
  id: string;
  /** Local date the stop belongs to, YYYY-MM-DD. */
  day: string;
  kind: StopKind;
  name: string;
  address: string;
  lat: number | null;
  lon: number | null;
  door: string | null;
  /** Where the door itself is, when WhichDoor knows it (the stop point can be a few metres away). */
  doorLat?: number | null;
  doorLon?: number | null;
  /** PACKLESS locker number, when the drop or collection is at a locker point. */
  locker?: number | null;
  parcels: number;
  note: string;
  status: StopStatus;
  order: number;
  doneAt: string | null;
  createdAt: string;
}
