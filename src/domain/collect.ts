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
  /** Counted bags, when known. The rough amount is used otherwise. */
  bags?: number;
  /** The rest of the waste transfer note, once both people have signed. */
  transfer?: Transfer;
}

/** A finger-drawn signature: lines of points, as fractions of the pad's width and height. */
export type Signature = [number, number][][];
/** You, the registered waste carrier. */
export interface Carrier { name: string; address: string; registration: string }
export type Container = 'loose' | 'bags' | 'cage';
export const CONTAINER_LABEL: Record<Container, string> = { loose: 'Loose', bags: 'In bags', cage: 'In a cage or crate' };

export interface Transfer {
  carrier: Carrier;
  shopAddress: string;
  /** The shop's Standard Industrial Classification code, five digits. */
  sic: string;
  container: Container;
  shopSigner: string;
  shopSignature: Signature;
  carrierSigner: string;
  carrierSignature: Signature;
  /** ISO time both had signed. */
  signedAt: string;
}

/** List of Wastes codes for packaging. Crates and jars are mixed, so they take the mixed packaging code. */
export const WASTE_CODE: Record<Material, string> = {
  cardboard: '15 01 01',
  film: '15 01 02',
  paper: '15 01 01',
  crates: '15 01 06',
};

export const HIERARCHY_LINE = 'The business handing over this waste confirms it has applied the waste hierarchy, as regulation 12 of the Waste (England and Wales) Regulations 2011 requires.';

const signed = (s: Signature) => s.reduce((n, line) => n + line.length, 0) >= 8;

/** What still has to be filled in before the note is complete, in plain words. */
export function missingFromNote(n: { bags?: number; transfer: Omit<Transfer, 'signedAt'> }): string[] {
  const t = n.transfer;
  const out: string[] = [];
  if (!t.carrier.name.trim()) out.push('your name or company');
  if (!t.carrier.address.trim()) out.push('your address');
  if (!/^CBDU\d{3,}$/i.test(t.carrier.registration.replace(/\s/g, ''))) out.push('your carrier number (starts CBDU)');
  if (!t.shopAddress.trim()) out.push("the shop's address");
  if (!/^\d{5}$/.test(t.sic.trim())) out.push("the shop's 5-digit SIC code");
  if (!n.bags || n.bags <= 0) out.push('how many bags or bundles');
  if (!t.shopSigner.trim()) out.push("the shop person's name");
  if (!signed(t.shopSignature)) out.push("the shop's signature");
  if (!t.carrierSigner.trim()) out.push('your name');
  if (!signed(t.carrierSignature)) out.push('your signature');
  return out;
}

/** The finished note as text to send to the shop. The drawn signatures stay with the note in the app. */
export function noteText(e: CollectEntry): string {
  const t = e.transfer;
  if (!t) return '';
  const when = new Date(e.at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const waste = e.materials.map(m => `${MATERIAL_LABEL[m]} (code ${WASTE_CODE[m]})`).join(', ');
  return [
    `WASTE TRANSFER NOTE ${e.note}`,
    '',
    `When: ${when}`,
    `Where: ${t.shopAddress}`,
    `Waste: ${waste}`,
    `How much: ${e.bags} ${e.bags === 1 ? 'bag or bundle' : 'bags or bundles'}. ${CONTAINER_LABEL[t.container]}.`,
    `Going to: ${e.wentTo}`,
    '',
    `Handed over by (producer): ${e.business}, ${t.shopAddress}`,
    `SIC code: ${t.sic}`,
    `Signed on screen by: ${t.shopSigner}`,
    '',
    `Taken by (registered waste carrier): ${t.carrier.name}, ${t.carrier.address}`,
    `Carrier number: ${t.carrier.registration.toUpperCase()}`,
    `Signed on screen by: ${t.carrierSigner}`,
    '',
    HIERARCHY_LINE,
    '',
    'Keep this for at least 2 years.',
  ].join('\n');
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
    const b = e.bags ?? AMOUNT_BAGS[e.amount];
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
  const head = ['Date', 'Time', 'Transfer note', 'Business', 'Address', 'What', 'How much', 'Reused or recycled', 'Where it went', 'Note signed'];
  const rows = [...entries].sort((a, b) => a.at.localeCompare(b.at)).map(e => [
    new Date(e.at).toLocaleDateString('en-GB'),
    new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    e.note,
    e.business,
    e.transfer?.shopAddress ?? e.address ?? '',
    e.materials.map(m => MATERIAL_LABEL[m]).join('; '),
    e.bags ? `${e.bags} ${e.bags === 1 ? 'bag' : 'bags'}` : AMOUNT_LABEL[e.amount],
    OUTCOME_LABEL[e.outcome],
    e.wentTo,
    e.transfer ? 'Yes' : 'No',
  ]);
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\n');
}
