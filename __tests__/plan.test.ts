import { allowance, FREE_STOPS } from '../src/domain/plan';

describe('allowance', () => {
  it('lets free drivers add up to the free limit once plans are live', () => {
    expect(allowance(FREE_STOPS - 1, 'free', true).canAdd).toBe(true);
    expect(allowance(FREE_STOPS, 'free', true).canAdd).toBe(false);
    expect(allowance(12, 'free', true).label).toBe(`12 of ${FREE_STOPS} free stops today`);
  });

  it('never limits anyone before plans are live', () => {
    expect(allowance(99, 'free', false).canAdd).toBe(true);
  });

  it('never limits Pro', () => {
    expect(allowance(500, 'pro', true)).toMatchObject({ canAdd: true, limit: null });
  });
});
