// Reads simple OpenStreetMap opening hours ("Mo-Fr 09:00-17:30; Sa 09:00-12:00; Su off", "24/7").
// Anything it can't read for sure (bank holidays, seasons, comments) gives "unknown", never a guess.

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export type HoursNow = { state: 'open'; closes: string } | { state: 'closed'; opens: string | null } | { state: 'unknown' };

function minutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  return h <= 24 && mi < 60 ? h * 60 + mi : null;
}

function daySet(spec: string): Set<number> | null {
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const r = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(part.trim());
    if (!r) return null;
    const a = DAYS.indexOf(r[1]!), b = r[2] ? DAYS.indexOf(r[2]) : a;
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return out;
}

/** Each day (0 = Sunday) to its open spans in minutes, or null if the text isn't simple enough. */
export function parseHours(text: string | undefined | null): Map<number, [number, number][]> | null {
  if (!text) return null;
  const t = text.trim();
  if (t === '24/7') return new Map(DAYS.map((_, d) => [d, [[0, 1440]]]));
  const week = new Map<number, [number, number][]>();
  for (const rule of t.split(';').map(r => r.trim()).filter(Boolean)) {
    const m = /^([A-Za-z,\- ]+?)\s+(off|closed|[\d:,\- ]+)$/.exec(rule);
    if (!m) return null;
    const days = daySet(m[1]!.replace(/\s+/g, ''));
    if (!days) return null;
    const spans: [number, number][] = [];
    if (!/^(off|closed)$/.test(m[2]!)) {
      for (const span of m[2]!.split(',')) {
        const [a, b] = span.trim().split('-');
        const from = a ? minutes(a) : null, to = b ? minutes(b) : null;
        if (from === null || to === null || to <= from) return null;
        spans.push([from, to]);
      }
    }
    days.forEach(d => week.set(d, spans));
  }
  return week;
}

const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Open or closed at [when], with when it closes or next opens today. */
export function hoursAt(text: string | undefined | null, when: Date): HoursNow {
  const week = parseHours(text);
  if (!week) return { state: 'unknown' };
  const day = when.getDay(), now = when.getHours() * 60 + when.getMinutes();
  if (!week.has(day)) return { state: 'unknown' };
  const spans = week.get(day)!;
  const open = spans.find(([a, b]) => now >= a && now < b);
  if (open) return { state: 'open', closes: hhmm(open[1]) };
  const later = spans.find(([a]) => a > now);
  return { state: 'closed', opens: later ? hhmm(later[0]) : null };
}

/** A short line for a run list: "Open till 17:30", "Closed, opens 13:00", "Closed today". */
export function hoursLine(text: string | undefined | null, when: Date): string | null {
  const h = hoursAt(text, when);
  if (h.state === 'open') return `Open till ${h.closes}`;
  if (h.state === 'closed') return h.opens ? `Closed, opens ${h.opens}` : 'Closed for the rest of today';
  return null;
}
