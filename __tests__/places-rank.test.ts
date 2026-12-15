import { namePattern, rankNear, type Place } from '../src/lib/places';

const p = (name: string, miles: number): Place => ({ name, address: '', lat: 0, lon: 0, door: null, miles });

describe('rankNear', () => {
  it('puts the nearest first and drops far-away ones when something near was found', () => {
    const out = rankNear([p('London', 170), p('Runcorn town', 1.2), p('Widnes', 3.4)]);
    expect(out.map(x => x.name)).toEqual(['Runcorn town', 'Widnes']);
  });

  it('keeps far results when nothing is near', () => {
    expect(rankNear([p('London', 170), p('Leeds', 70)]).map(x => x.name)).toEqual(['Leeds', 'London']);
  });

  it('keeps the exact postcode address on top', () => {
    expect(rankNear([p('12 High St', 5), p('Shop', 1)], 1).map(x => x.name)).toEqual(['12 High St', 'Shop']);
  });
});

describe('namePattern', () => {
  it('ignores apostrophes and short words', () => {
    expect(namePattern("Barnardo's")).toBe("b['’]?a['’]?r['’]?n['’]?a['’]?r['’]?d['’]?o['’]?s");
    expect(namePattern('of')).toBeNull();
  });
});
