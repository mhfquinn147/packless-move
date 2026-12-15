// Free and Pro plans for drivers. Free: up to FREE_STOPS stops a day, with everything else included.
// Pro: unlimited stops. Paid plans aren't switched on yet (PLANS_LIVE), so nobody is limited today:
// the app only shows the count, so drivers know where they stand before it starts.

export const FREE_STOPS = 30;

/** Turned on once Pro can be bought in the app. Until then the limit is shown but never applied. */
export const PLANS_LIVE = false;

export type Plan = 'free' | 'pro';

export interface StopAllowance {
  used: number;
  limit: number | null;
  /** True when one more stop can be added today. */
  canAdd: boolean;
  /** Short line for the Today screen, or null when there's nothing to say. */
  label: string | null;
}

export function allowance(stopsToday: number, plan: Plan, live = PLANS_LIVE): StopAllowance {
  if (plan === 'pro') return { used: stopsToday, limit: null, canAdd: true, label: 'Pro · unlimited stops' };
  const canAdd = !live || stopsToday < FREE_STOPS;
  const label = live
    ? `${stopsToday} of ${FREE_STOPS} free stops today`
    : `${stopsToday} of ${FREE_STOPS} free stops today · unlimited while we're testing`;
  return { used: stopsToday, limit: FREE_STOPS, canAdd, label };
}
