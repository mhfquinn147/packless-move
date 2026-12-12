// UK postcodes as people type them: any case, with or without the space.

const FULL = /^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/;
const IN_TEXT = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/;
const OUTCODE = /^[A-Z]{1,2}\d[A-Z\d]?$/;

/** "wa66un", "WA6 6UN" or "12 High St, wa6 6un" → "WA6 6UN"; null if there's no full postcode. */
export function normalisePostcode(text: string): string | null {
  const t = text.trim().toUpperCase();
  const m = FULL.exec(t) ?? IN_TEXT.exec(t);
  return m ? `${m[1]} ${m[2]}` : null;
}

/** Just the first half on its own ("WA6") → "WA6"; otherwise null. */
export function outcodeOf(text: string): string | null {
  const t = text.trim().toUpperCase();
  return OUTCODE.test(t) ? t : null;
}
