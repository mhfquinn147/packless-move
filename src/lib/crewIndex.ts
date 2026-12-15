// The Crew Index: everyone's reuse added up on thereusecrew.com. Optional and off until you turn it
// on. Only your postcode district (like WA7), the item and the day are sent; nothing about you.
import type { ReuseItem } from '@/domain/reuse';
import { repo } from '@/data/store';
import { normalisePostcode, outcodeOf } from './postcode';

export const CREW_INDEX_ADD = 'https://thereusecrew.com/api/public/crew-index-add';

/** "WA7 1LR", "wa7" → "WA7"; null if it isn't a UK postcode or district. */
export function districtOf(text: string): string | null {
  const full = normalisePostcode(text);
  if (full) return full.split(' ')[0] ?? null;
  return outcodeOf(text);
}

export async function crewIndexArea(): Promise<string | null> {
  return repo.getSetting('crewIndexArea');
}

export async function setCrewIndexArea(area: string | null): Promise<void> {
  await repo.setSetting('crewIndexArea', area ?? '');
  if (!area) await repo.setSetting('crewIndexPending', '{}');
}

/** Adds one tap and sends everything not yet sent. Keeps it for next time if there's no signal. */
export async function shareReuse(item: ReuseItem): Promise<void> {
  const area = await crewIndexArea();
  if (!area) return;
  let pending: Record<string, number> = {};
  try { pending = JSON.parse((await repo.getSetting('crewIndexPending')) || '{}') as Record<string, number>; } catch { pending = {}; }
  pending[item] = Math.min(50, (pending[item] ?? 0) + 1);
  await repo.setSetting('crewIndexPending', JSON.stringify(pending));
  try {
    const res = await fetch(CREW_INDEX_ADD, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ area, items: pending }) });
    if (res.ok) await repo.setSetting('crewIndexPending', '{}');
  } catch {
    // No signal or the site isn't live yet: try again on the next tap.
  }
}
