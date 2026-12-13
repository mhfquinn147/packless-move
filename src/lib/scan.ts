// Turns the text read from a photo (a parcel label, paperwork, a road sign) into something to
// search for. Reading happens on the phone; the photo isn't kept or sent anywhere.
import { normalisePostcode } from './postcode';

const ROAD = /\b(road|rd|street|st|lane|ln|avenue|ave|drive|dr|close|cl|way|court|ct|crescent|cres|place|pl|grove|gardens|gdns|terrace|hill|rise|park|walk|row|square|sq|mews|view|green|parade|industrial estate|business park|unit)\b/i;
const POSTCODE_IN = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i;

export interface ScanResult {
  /** Best guess to search for, or '' if nothing useful was read. */
  guess: string;
  /** Every readable line, so the driver can pick another. */
  lines: string[];
}

export function addressFromLines(raw: string[]): ScanResult {
  const lines = raw.map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l.length >= 2 && l.length <= 80);
  const pcIndex = lines.findIndex(l => POSTCODE_IN.test(l));
  if (pcIndex >= 0) {
    const pc = normalisePostcode(lines[pcIndex] ?? '') ?? '';
    // Walk up from the postcode to the line with the house number or road name (skips name lines above it).
    let start = pcIndex;
    for (let i = pcIndex; i >= Math.max(0, pcIndex - 4); i--) {
      const l = lines[i] ?? '';
      if (/^\d+[A-Za-z]?\b/.test(l) || ROAD.test(l) || /^(flat|unit|apartment)\b/i.test(l)) start = i;
    }
    const street = lines.slice(start, pcIndex).concat(lines[pcIndex]?.replace(POSTCODE_IN, '').trim() ?? '')
      .filter(Boolean).filter(l => /\d|[a-z]{3}/i.test(l));
    const firstStreet = street.find(l => /^\d/.test(l) || ROAD.test(l));
    const guess = [firstStreet ?? '', pc].filter(Boolean).join(', ');
    return { guess, lines };
  }
  // No postcode (a road sign, a shop front): the longest line with real words.
  const words = lines.filter(l => /[a-z]{3}/i.test(l)).sort((a, b) => b.length - a.length);
  return { guess: words[0] ?? '', lines };
}
