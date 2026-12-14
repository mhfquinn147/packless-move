// Reuse Crew Collect: a simple log of packaging collected from businesses,
// so each collection has a transfer note number and a record of where it went.

export type Material = 'cardboard' | 'film' | 'paper' | 'crates';
export type Amount = 'small' | 'medium' | 'large';
export type Outcome = 'reused' | 'recycled';

export const MATERIAL_LABEL: Record<Material, string> = {
  cardboard: 'Cardboard',
  film: 'Film and bubble wrap',
  paper: 'Paper padding',
  crates: 'Crates and jars',
};

export const AMOUNT_LABEL: Record<Amount, string> = {
  small: '1 bag',
  medium: '2 to 4 bags',
  large: '5 bags or more',
};

export const OUTCOME_LABEL: Record<Outcome, string> = {
  reused: 'Reused',
  recycled: 'Recycled',
};

/** Rough bag counts so a month can be summed: small = 1, medium = 3, large = 6. */
export const AMOUNT_BAGS: Record<Amount, number> = { small: 1, medium: 3, large: 6 };

export interface CollectEntry {
  id: string;
  /** ISO time it was logged. */
  at: string;
  /** Transfer note number, e.g. PC-2026-0007. */
  note: string;
  /** The business it came from (Matt's client, typed or taken from the stop). */
  business: string;
  address?: string;
  materials: Material[];
  amount: Amount;
  outcome: Outcome;
  /** Where it went: a recycling site, or a Pass-it-on locker. */
  wentTo: string;
}

/** Next transfer note number for the year of [now], after the ones already used. */
export function nextNoteNumber(existing: string[], now: Date): string {
  const year = now.getFullYear();
  const prefix = `PC-${year}-`;
  const used = existing
    .filter(n => n.startsWith(prefix))
    .map(n => Number(n.slice(prefix.length)))
    .filter(n => Number.isFinite(n));
  const next = (used.length ? Math.max(...used) : 0) + 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}

/** Local month key like 2026-12. */
export function monthKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface MonthSummary {
  collections: number;
  bags: number;
  reusedBags: number;
  recycledBags: number;
  businesses: number;
}

export function summarise(entries: CollectEntry[]): MonthSummary {
  let bags = 0, reusedBags = 0, recycledBags = 0;
  for (const e of entries) {
    const b = AMOUNT_BAGS[e.amount];
    bags += b;
    if (e.outcome === 'reused') reusedBags += b; else recycledBags += b;
  }
  return { collections: entries.length, bags, reusedBags, recycledBags, businesses: new Set(entries.map(e => e.business.trim().toLowerCase())).size };
}

function cell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** The waste log as CSV text, oldest first, ready to share or paste into a spreadsheet. */
export function toCsv(entries: CollectEntry[]): string {
  const head = ['Date', 'Transfer note', 'Business', 'Address', 'What', 'Roughly how much', 'Reused or recycled', 'Where it went'];
  const rows = [...entries].sort((a, b) => a.at.localeCompare(b.at)).map(e => [
    new Date(e.at).toLocaleDateString('en-GB'),
    e.note,
    e.business,
    e.address ?? '',
    e.materials.map(m => MATERIAL_LABEL[m]).join('; '),
    AMOUNT_LABEL[e.amount],
    OUTCOME_LABEL[e.outcome],
    e.wentTo,
  ]);
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\n');
}
