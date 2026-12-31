import { missingFromNote, nextNoteNumber, noteText, summarise, toCsv, type CollectEntry, type Signature, type Transfer } from '../src/domain/collect';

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
    expect(lines[0]).toBe('Date,Time,Transfer note,Business,Address,What,How much,Reused or recycled,Where it went,Note signed');
    expect(lines[1]).toContain('"Smith, Sons & Co"');
    expect(lines[1]).toContain('Cardboard; Film and bubble wrap');
  });
});

describe('transfer note', () => {
  const ink: Signature = [[[0, 0], [0.1, 0.1], [0.2, 0], [0.3, 0.1], [0.4, 0], [0.5, 0.1], [0.6, 0], [0.7, 0.1]]];
  const full: Transfer = {
    carrier: { name: 'Example Carrier Ltd', address: '1 Test Street', registration: 'cbdu 123456' }, shopAddress: '2 High Street', sic: '47190',
    container: 'bags', shopSigner: 'Sam Shop', shopSignature: ink, carrierSigner: 'Val Van', carrierSignature: ink, signedAt: '2027-01-07T10:05:00.000Z',
  };
  it('is complete only with every part and both signatures', () => {
    expect(missingFromNote({ bags: 3, transfer: full })).toEqual([]);
    expect(missingFromNote({ bags: 0, transfer: { ...full, sic: '47', shopSignature: [] } })).toEqual(["the shop's 5-digit SIC code", 'how many bags or bundles', "the shop's signature"]);
    expect(missingFromNote({ bags: 3, transfer: { ...full, carrier: { ...full.carrier, registration: 'CBDL123456' } } })).toHaveLength(1);
  });
  it('writes the legal parts out', () => {
    const text = noteText(e({ bags: 3, transfer: full, materials: ['cardboard', 'film'] }));
    for (const part of ['PC-2026-0001', '15 01 01', '15 01 02', '3 bags', '47190', 'Sam Shop', 'Val Van', 'regulation 12', '2 High Street', '1 Test Street']) expect(text).toContain(part);
  });
  it('counts real bags when they are known', () => {
    expect(summarise([e({ bags: 9 })]).bags).toBe(9);
    expect(toCsv([e({ bags: 9, transfer: full })])).toContain('9 bags');
  });
});
