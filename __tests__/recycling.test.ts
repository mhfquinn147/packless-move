import { parseDropOffs, takesFromTags, nearKindFromWords, parseFoodBanks, parsePlaces, overpassGaveUp, overpassQuery, MAP_USER_AGENT, tileKeysFor, simpleFilter, pickNearby, parseSupermarkets, SUPERMARKET_FILTER } from '../src/lib/recycling';

describe('takesFromTags', () => {
  it('reads what a point takes', () => {
    expect(takesFromTags({ 'recycling:plastic_bags': 'yes', 'recycling:glass_bottles': 'yes' })).toEqual(['bags', 'glass']);
    expect(takesFromTags({ recycling_type: 'centre', 'recycling:cardboard': 'yes' })).toEqual(['centre', 'cardboard']);
    expect(takesFromTags({ 'recycling:batteries': 'yes' })).toEqual(['batteries']);
    expect(takesFromTags({ 'recycling:green_waste': 'yes' })).toEqual(['garden']);
    expect(takesFromTags({ 'recycling:scrap_metal': 'yes' })).toEqual([]);
  });
});

describe('parseDropOffs', () => {
  it('keeps useful points, nearest first, with a name', () => {
    const body = {
      elements: [
        { type: 'node', id: 1, lat: 53.30, lon: -2.73, tags: { 'recycling:glass': 'yes' } },
        { type: 'way', id: 2, center: { lat: 53.285, lon: -2.73 }, tags: { operator: 'Tesco', 'recycling:plastic_bags': 'yes' } },
        { type: 'node', id: 3, lat: 53.29, lon: -2.73, tags: { 'recycling:batteries': 'yes' } },
      ],
    };
    const list = parseDropOffs(body, 53.28, -2.73);
    expect(list.map(d => d.id)).toEqual(['way/2', 'node/3', 'node/1']);
    expect(list[0]?.name).toBe('Tesco recycling');
    expect(list[1]?.name).toBe('Recycling point');
    expect(list[0]?.miles).toBeCloseTo(0.3, 1);
  });
  it('copes with an empty or odd answer', () => {
    expect(parseDropOffs(null, 0, 0)).toEqual([]);
    expect(parseDropOffs({ elements: [{ type: 'node', id: 9 }] }, 0, 0)).toEqual([]);
  });
});

describe('nearKindFromWords', () => {
  it('spots food banks, lockers and recycling', () => {
    expect(nearKindFromWords('nearest food bank')).toBe('foodbank');
    expect(nearKindFromWords('Foodbanks near me')).toBe('foodbank');
    expect(nearKindFromWords('nearest warm space')).toBe('warm');
    expect(nearKindFromWords('somewhere warm near me')).toBe('warm');
    expect(nearKindFromWords('nearest charity shop')).toBe('charity');
    expect(nearKindFromWords('Charity shops near me')).toBe('charity');
    expect(nearKindFromWords('packless point')).toBe('point');
    expect(nearKindFromWords('nearest packless shop')).toBe('point');
    expect(nearKindFromWords('nearest reuse crew point')).toBe('point');
    expect(nearKindFromWords('recycling centre')).toBe('recycling');
    expect(nearKindFromWords('the tip')).toBe('recycling');
    expect(nearKindFromWords('bottle bank')).toBe('recycling');
    expect(nearKindFromWords('Tesco Helsby')).toBeNull();
    expect(nearKindFromWords('Tipton Road')).toBeNull();
  });
});

describe('parseFoodBanks', () => {
  it('names, sorts and removes duplicates', () => {
    const els = [
      { type: 'node', id: 1, lat: 53.30, lon: -2.70, tags: { name: 'Far Food Bank' } },
      { type: 'node', id: 2, lat: 53.29, lon: -2.73, tags: { operator: 'Town Church' } },
      { type: 'way', id: 3, center: { lat: 53.29, lon: -2.73 }, tags: { operator: 'Town Church' } },
      { type: 'node', id: 4, tags: { name: 'No point' } },
    ];
    const out = parseFoodBanks(els, 53.29, -2.73);
    expect(out.map(f => f.name)).toEqual(['Town Church', 'Far Food Bank']);
    expect(out[0]?.takes).toEqual(['foodbank']);
  });
});

describe('parsePlaces', () => {
  it('lists warm spaces nearest first and names unnamed ones', () => {
    const els = [
      { type: 'node', id: 1, lat: 53.30, lon: -2.73, tags: { amenity: 'library', name: 'Town Library' } },
      { type: 'way', id: 2, center: { lat: 53.291, lon: -2.73 }, tags: { amenity: 'community_centre' } },
    ];
    const out = parsePlaces(els, 53.29, -2.73, 'warm', 'Community centre');
    expect(out.map(p => p.name)).toEqual(['Community centre', 'Town Library']);
    expect(out[0]?.takes).toEqual(['warm']);
  });
});

describe('overpassGaveUp', () => {
  it('treats a timed-out empty answer as a failure, not as "nothing here"', () => {
    expect(overpassGaveUp({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 16 seconds.' })).toBe(true);
    expect(overpassGaveUp({ elements: [] })).toBe(false);
    expect(overpassGaveUp({ elements: [{}], remark: 'runtime error: Query timed out' })).toBe(false);
  });
});

describe('overpassQuery', () => {
  it('asks for several kinds of place in one request', () => {
    const q = overpassQuery(['["amenity"="library"]', '["amenity"="community_centre"]'], 53.3412, -2.7311, 8000);
    expect(q).toContain('node["amenity"="library"](around:8000,53.341,-2.731);');
    expect(q).toContain('way["amenity"="community_centre"](around:8000,53.341,-2.731);');
    expect(q.startsWith('[out:json]')).toBe(true);
  });
  it('names the app without contact details', () => {
    expect(MAP_USER_AGENT).toMatch(/^TheReuseCrew\//);
    expect(MAP_USER_AGENT).not.toMatch(/@/);
  });
});

describe('weekly area files', () => {
  it('names the quarter-degree squares around a point', () => {
    expect(tileKeysFor(53.3412, -2.7311, 1000)).toEqual(['213_-11']);
    const keys = tileKeysFor(53.3412, -2.7311, 16000);
    expect(keys).toContain('213_-11');
    expect(keys).toContain('212_-12');
    expect(keys.length).toBeGreaterThan(1);
  });
  it('only uses simple filters', () => {
    expect(simpleFilter('["amenity"="recycling"]')).toEqual(['amenity', 'recycling']);
    expect(simpleFilter('["name"~"barnardos",i]')).toBeNull();
  });
  it('keeps matching places inside the circle', () => {
    const els = [
      { type: 'node', id: 1, lat: 53.341, lon: -2.731, tags: { amenity: 'recycling' } },
      { type: 'node', id: 2, lat: 53.341, lon: -2.731, tags: { shop: 'charity' } },
      { type: 'node', id: 3, lat: 54.5, lon: -2.731, tags: { amenity: 'recycling' } },
    ];
    expect(pickNearby(els, [['amenity', 'recycling']], 53.34, -2.73, 8000).map(e => e.id)).toEqual([1]);
  });
});

describe('supermarkets for soft plastics', () => {
  const shop = (id: number, name: string, lat: number) => ({ type: 'way', id, center: { lat, lon: -2.77 }, tags: { shop: 'supermarket', name } });
  it('keeps big stores, nearest first, and says to ask inside', () => {
    const list = parseSupermarkets([shop(1, 'Morrisons', 53.32), shop(2, 'Tesco', 53.267), shop(3, 'Tesco Express', 53.28), shop(4, "Sainsbury's Local", 53.28)], 53.28, -2.77);
    expect(list.map(d => d.name)).toEqual(['Tesco', 'Morrisons']);
    expect(list[0]).toMatchObject({ takes: ['bags'], askInside: true });
  });
  it('is never looked up in the area files, which hold no supermarkets', () => {
    expect(simpleFilter(SUPERMARKET_FILTER)).toBeNull();
  });
});
