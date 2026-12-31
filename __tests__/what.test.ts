import { findThing, THINGS } from '../src/content/what';

describe('findThing', () => {
  it('finds things by what people type', () => {
    expect(findThing('pizza box')?.id).toBe('cardboard');
    expect(findThing('What about my cheese bag?')?.id).toBe('zipbag');
    expect(findThing('Sellotape')?.id).toBe('tape');
    expect(findThing('old batteries')?.id).toBe('batteries');
    expect(findThing('kitchen roll')?.id).toBe('paper');
    expect(findThing('cat food pouches')?.id).toBe('pouch');
    expect(findThing('christmas crackers')?.id).toBe('cracker');
    expect(findThing('wrapping paper')?.id).toBe('wrap');
    expect(findThing('broccoli stalks')?.id).toBe('broccoli');
    expect(findThing('turkey carcass')?.id).toBe('carcass');
    expect(findThing('my old phone')?.id).toBe('phone');
    expect(findThing('phone charger')?.id).toBe('electricals');
    expect(findThing('toaster')?.id).toBe('electricals');
  });

  it('prefers the longer, more exact match', () => {
    expect(findThing('bubble wrap')?.id).toBe('bags');
    expect(findThing('glass bottle')?.id).toBe('jar');
  });

  it('returns null when it does not know', () => {
    expect(findThing('sofa')).toBeNull();
    expect(findThing('')).toBeNull();
  });

  it('gives every thing an answer and at least one step', () => {
    for (const t of THINGS) {
      expect(t.answer.length).toBeGreaterThan(0);
      expect(t.steps.length).toBeGreaterThan(0);
    }
  });
});
