import { indexSeries, reuseTotals, type ReuseEntry } from '../src/domain/reuse';

const now = new Date(2026, 11, 15, 12);
const e = (daysAgo: number, pence: number | null = null): ReuseEntry => ({ id: String(Math.random()), item: 'box', at: new Date(2026, 11, 15 - daysAgo, 10).toISOString(), pence });

describe('Reuse Index', () => {
  it('climbs day by day like a share price', () => {
    expect(indexSeries([e(40), e(2), e(2), e(0)], 4, now)).toEqual([1, 3, 3, 4]);
  });

  it('adds up the week, the month and money kept from your own prices only', () => {
    const tot = reuseTotals([e(0, 100), e(1), e(10, 50), e(40)], now);
    expect(tot).toMatchObject({ all: 4, week: 2, month: 3, penceKept: 150 });
  });

  it('counts a streak of days in a row ending today', () => {
    expect(reuseTotals([e(0), e(1), e(2), e(4)], now).streak).toBe(3);
    expect(reuseTotals([e(1)], now).streak).toBe(0);
  });
});
