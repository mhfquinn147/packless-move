// Pure calculations. Every result says whether it rests on measured or estimated inputs.
import type { Capacity, JourneyEvidence, Vehicle } from './types';

export interface Derived<T> {
  value: T | null;
  measured: boolean;
}

const none = <T>(): Derived<T> => ({ value: null, measured: false });

export const CAPACITY_LABEL: Record<Capacity, string> = {
  empty: 'Empty',
  p75: 'About 75% free',
  p50: 'About 50% free',
  p25: 'About 25% free',
  none: 'No space',
};

/** Miles driven, from the odometer readings. */
export function actualMiles(e: JourneyEvidence): Derived<number> {
  const a = e.startOdometer.value, b = e.endOdometer.value;
  if (a === null || b === null || b < a) return none();
  return { value: round1(b - a), measured: e.startOdometer.measured && e.endOdometer.measured };
}

/** Extra miles over the planned journey. Never negative. */
export function additionalMiles(e: JourneyEvidence, plannedMiles: number | null): Derived<number> {
  const actual = actualMiles(e);
  if (actual.value === null || plannedMiles === null) return none();
  return { value: round1(Math.max(0, actual.value - plannedMiles)), measured: false };
}

/**
 * Energy used. A value read from the vehicle or charger counts as measured.
 * Otherwise, for an electric vehicle, it is estimated from the battery percentage drop.
 */
export function energyUsed(e: JourneyEvidence, v: Vehicle | null): Derived<number> {
  if (e.energyUsed.value !== null) return { value: round1(e.energyUsed.value), measured: e.energyUsed.measured };
  const s = e.startEnergyPct.value, f = e.endEnergyPct.value;
  if (!v || v.powertrain !== 'electric' || v.batteryKwh === null || s === null || f === null || f > s) return none();
  return { value: round1(((s - f) / 100) * v.batteryKwh), measured: false };
}

/** Energy cost in pence: as entered, or estimated from energy used and the vehicle's price per unit. */
export function energyCostPence(e: JourneyEvidence, v: Vehicle | null): Derived<number> {
  if (e.energyCostPence.value !== null) return { value: Math.round(e.energyCostPence.value), measured: e.energyCostPence.measured };
  const used = energyUsed(e, v);
  if (used.value === null || !v || v.energyPricePence === null) return none();
  return { value: Math.round(used.value * v.energyPricePence), measured: false };
}

/** Efficiency in miles per kWh (electric) or miles per litre. */
export function efficiency(e: JourneyEvidence, v: Vehicle | null): Derived<number> {
  const miles = actualMiles(e), used = energyUsed(e, v);
  if (miles.value === null || used.value === null || used.value <= 0) return none();
  return { value: round1(miles.value / used.value), measured: miles.measured && used.measured };
}

/** Energy cost per mile, in pence. */
export function costPerMilePence(e: JourneyEvidence, v: Vehicle | null): Derived<number> {
  const miles = actualMiles(e), cost = energyCostPence(e, v);
  if (miles.value === null || miles.value <= 0 || cost.value === null) return none();
  return { value: round1(cost.value / miles.value), measured: miles.measured && cost.measured };
}

/** Earnings left after the estimated cost of the extra miles. */
export function netEarningsPence(paymentPence: number, extraMiles: number, costPerMile: number | null): number | null {
  if (costPerMile === null) return null;
  return Math.round(paymentPence - extraMiles * costPerMile);
}

export function perUnit(totalPence: number, units: number | null): number | null {
  if (units === null || units <= 0) return null;
  return Math.round(totalPence / units);
}

export function money(pence: number | null): string {
  if (pence === null) return '–';
  const sign = pence < 0 ? '-' : '';
  return `${sign}£${(Math.abs(pence) / 100).toFixed(2)}`;
}

/** Spoken opportunity summary, for use only when the driver has asked for spoken alerts. */
export function spokenSummary(products: number, what: string, extraMiles: number, paymentPence: number): string {
  const pounds = Math.floor(paymentPence / 100), pence = paymentPence % 100;
  const pay = pence ? `${pounds} pounds ${pence}` : `${pounds} pounds`;
  const miles = extraMiles === 1 ? 'One additional mile' : `${round1(extraMiles)} additional miles`;
  return `Compatible collection available. ${products} ${what}. ${miles}. ${pay}.`;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Parses a typed number. Blank or invalid gives null. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/,/g, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
