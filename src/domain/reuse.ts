// The Reuse Index: a running count of things you used again instead of buying or binning, like a
// share price that only you move. Money kept only counts items you've given your own price to.

export type ReuseItem = 'box' | 'jar' | 'zipbag' | 'bubble' | 'bag' | 'tub' | 'bottle' | 'clothes';

export const REUSE_ITEMS: { item: ReuseItem; label: string; emoji: string }[] = [
  { item: 'box', label: 'Box', emoji: '📦' },
  { item: 'jar', label: 'Jar', emoji: '🫙' },
  { item: 'zipbag', label: 'Zip bag', emoji: '🧀' },
  { item: 'bubble', label: 'Bubble wrap', emoji: '🫧' },
  { item: 'bag', label: 'Carrier bag', emoji: '🛍️' },
  { item: 'tub', label: 'Tub', emoji: '🥡' },
  { item: 'bottle', label: 'Refill bottle', emoji: '🧴' },
  { item: 'clothes', label: 'Clothes or toys', emoji: '👕' },
];

export interface ReuseEntry { id: string; item: ReuseItem; at: string; pence: number | null }

const DAY = 86_400_000;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** The index each day for the last [days] days, ending today: the running total of everything logged. */
export function indexSeries(entries: ReuseEntry[], days: number, now: Date): number[] {
  const first = startOfDay(new Date(startOfDay(now).getTime() - (days - 1) * DAY));
  let running = entries.filter(e => new Date(e.at) < first).length;
  const perDay = new Map<string, number>();
  for (const e of entries) {
    const d = new Date(e.at);
    if (d >= first) perDay.set(dayKey(d), (perDay.get(dayKey(d)) ?? 0) + 1);
  }
  const out: number[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    running += perDay.get(dayKey(d)) ?? 0;
    out.push(running);
  }
  return out;
}

export interface ReuseTotals { all: number; week: number; month: number; penceKept: number; streak: number }

/** Totals for the hero: all time, last 7 days, last 30 days, money kept, and days in a row with a reuse. */
export function reuseTotals(entries: ReuseEntry[], now: Date): ReuseTotals {
  const t = now.getTime();
  const within = (ms: number) => entries.filter(e => t - Date.parse(e.at) < ms).length;
  const days = new Set(entries.map(e => dayKey(new Date(e.at))));
  let streak = 0;
  for (let d = startOfDay(now); days.has(dayKey(d)); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)) streak++;
  return {
    all: entries.length,
    week: within(7 * DAY),
    month: within(30 * DAY),
    penceKept: entries.reduce((p, e) => p + (e.pence ?? 0), 0),
    streak,
  };
}

export const pounds = (pence: number) => `£${(pence / 100).toFixed(2)}`;
