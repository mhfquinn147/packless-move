import { normalisePostcode, outcodeOf } from '../src/lib/postcode';

describe('normalisePostcode', () => {
  it('adds the missing space and capitals', () => {
    expect(normalisePostcode('wa66un')).toBe('WA6 6UN');
    expect(normalisePostcode('WA6 6UN')).toBe('WA6 6UN');
    expect(normalisePostcode('m11ae')).toBe('M1 1AE');
    expect(normalisePostcode('EC1A1BB')).toBe('EC1A 1BB');
  });
  it('finds a postcode inside an address', () => {
    expect(normalisePostcode('12 Chester Road, wa6 0aa')).toBe('WA6 0AA');
  });
  it('returns null without a full postcode', () => {
    expect(normalisePostcode('Helsby')).toBeNull();
    expect(normalisePostcode('WA6')).toBeNull();
  });
});

describe('outcodeOf', () => {
  it('accepts just the first half', () => {
    expect(outcodeOf('wa6')).toBe('WA6');
    expect(outcodeOf('Helsby')).toBeNull();
  });
});

