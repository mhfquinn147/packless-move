jest.mock('../src/data/store', () => ({ repo: {} }));
import { districtOf } from '../src/lib/crewIndex';

describe('districtOf', () => {
  it('keeps only the postcode district', () => {
    expect(districtOf('WA7 1LR')).toBe('WA7');
    expect(districtOf('wa7')).toBe('WA7');
    expect(districtOf('Runcorn')).toBeNull();
  });
});
