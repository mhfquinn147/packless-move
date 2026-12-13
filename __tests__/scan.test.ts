import { addressFromLines } from '../src/lib/scan';

describe('addressFromLines', () => {
  it('takes the street and postcode from a label, skipping the name', () => {
    const r = addressFromLines(['DELIVER TO:', 'Mr J Smith', '24 Hillside Road', 'Netherton', 'Frodsham', 'WA66UN', 'Tracking 123456789']);
    expect(r.guess).toBe('24 Hillside Road, WA6 6UN');
  });
  it('copes with the postcode on the town line', () => {
    const r = addressFromLines(['Unit 4 Weaver Park', 'Frodsham WA6 7AA']);
    expect(r.guess).toBe('Unit 4 Weaver Park, WA6 7AA');
  });
  it('falls back to just the postcode', () => {
    expect(addressFromLines(['Ms A Brown', 'CH2 1AB']).guess).toBe('CH2 1AB');
  });
  it('uses the longest line of a road sign', () => {
    expect(addressFromLines(['A56', 'Chester', 'Helsby Industrial Estate']).guess).toBe('Helsby Industrial Estate');
  });
  it('returns nothing for nothing', () => {
    expect(addressFromLines([]).guess).toBe('');
  });
});
