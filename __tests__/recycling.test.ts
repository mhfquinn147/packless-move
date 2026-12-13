import { parseDropOffs, takesFromTags } from '../src/lib/recycling';

describe('takesFromTags', () => {
  it('reads what a point takes', () => {
    expect(takesFromTags({ 'recycling:plastic_bags': 'yes', 'recycling:glass_bottles': 'yes' })).toEqual(['bags', 'glass']);
    expect(takesFromTags({ recycling_type: 'centre', 'recycling:cardboard': 'yes' })).toEqual(['centre', 'cardboard']);
    expect(takesFromTags({ 'recycling:batteries': 'yes' })).toEqual([]);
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
    expect(list.map(d => d.id)).toEqual(['way/2', 'node/1']);
    expect(list[0]?.name).toBe('Tesco recycling');
    expect(list[1]?.name).toBe('Recycling point');
    expect(list[0]?.miles).toBeCloseTo(0.3, 1);
  });
  it('copes with an empty or odd answer', () => {
    expect(parseDropOffs(null, 0, 0)).toEqual([]);
    expect(parseDropOffs({ elements: [{ type: 'node', id: 9 }] }, 0, 0)).toEqual([]);
  });
});
