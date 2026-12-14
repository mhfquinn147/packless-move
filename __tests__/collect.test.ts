import { nextNoteNumber, summarise, toCsv, type CollectEntry } from '../src/domain/collect';

const e = (over: Partial<CollectEntry>): CollectEntry => ({
  id: 'x', at: '2026-12-14T10:00:00.000Z', note: 'PC-2026-0001', business: 'Corner Café',
  materials: ['cardboard'], amount: 'small', outcome: 'recycled', wentTo: 'Town recycling centre', ...over,
});

describe('nextNoteNumber', () => {
  it('starts at 0001 and counts up within the year', () => {
    expect(nextNoteNumber([], new Date('2026-12-14'))).toBe('PC-2026-0001');
    expect(nextNoteNumber(['PC-2026-0001', 'PC-2026-0007'], new Date('2026-12-14'))).toBe('PC-2026-0008');
  });
  it('restarts in a new year', () => {
    expect(nextNoteNumber(['PC-2026-0042'], new Date('2027-01-02'))).toBe('PC-2027-0001');
  });
});

describe('summarise', () => {
  it('adds up bags and businesses', () => {
    const s = summarise([e({}), e({ amount: 'large', outcome: 'reused', business: 'Bakery' }), e({ business: 'corner café ' })]);
    expect(s).toEqual({ collections: 3, bags: 8, reusedBags: 6, recycledBags: 2, businesses: 2 });
  });
});

describe('toCsv', () => {
  it('writes a header and quotes commas', () => {
    const csv = toCsv([e({ business: 'Smith, Sons & Co', materials: ['cardboard', 'film'] })]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Date,Transfer note,Business,Address,What,Roughly how much,Reused or recycled,Where it went');
    expect(lines[1]).toContain('"Smith, Sons & Co"');
    expect(lines[1]).toContain('Cardboard; Film and bubble wrap');
  });
});
