import { hoursAt, hoursLine, parseHours } from '../src/domain/hours';

// Tuesday 15 December 2026
const tue = (h: number, m = 0) => new Date(2026, 11, 15, h, m);

describe('opening hours', () => {
  const shop = 'Mo-Fr 09:00-17:30; Sa 09:00-12:00; Su off';

  it('knows when a place is open and when it closes', () => {
    expect(hoursAt(shop, tue(10))).toEqual({ state: 'open', closes: '17:30' });
    expect(hoursLine(shop, tue(10))).toBe('Open till 17:30');
  });

  it('knows when it is closed and when it opens', () => {
    expect(hoursLine(shop, tue(8))).toBe('Closed, opens 09:00');
    expect(hoursLine(shop, tue(18))).toBe('Closed for the rest of today');
    expect(hoursLine(shop, new Date(2026, 11, 13, 10))).toBe('Closed for the rest of today');
  });

  it('handles a lunch break and 24/7', () => {
    expect(hoursLine('Mo-Fr 09:00-12:30,13:30-17:00', tue(13))).toBe('Closed, opens 13:30');
    expect(hoursLine('24/7', tue(3))).toBe('Open till 00:00');
  });

  it('says nothing rather than guess', () => {
    expect(parseHours('Mo-Fr 09:00-17:00; PH off')).toBeNull();
    expect(hoursLine('sunrise-sunset', tue(10))).toBeNull();
    expect(hoursLine(undefined, tue(10))).toBeNull();
    expect(hoursLine('Sa 09:00-12:00', tue(10))).toBeNull();
  });
});
