import { LABEL_ANSWER, readLabel } from '../src/lib/label';

describe('reading a recycling label', () => {
  it('repeats what the pack says', () => {
    expect(readLabel(['TRAY', 'Recycle', 'Rinse'])).toBe('yes');
    expect(readLabel(['FILM', 'Don’t Recycle'])).toBe('no');
    expect(readLabel(['BOTTLE Widely Recycled'])).toBe('yes');
    expect(readLabel(['Check Locally'])).toBe('check');
  });
  it('spots soft plastics for the supermarket', () => {
    expect(readLabel(['Recycle with bags', 'at large supermarket', "Don't recycle at home"])).toBe('bags');
    expect(readLabel(['Recycle with Bags at Larger Stores'])).toBe('bags');
  });
  it('says so when the parts differ', () => {
    expect(readLabel(['Sleeve: Recycle', 'Film: Do not recycle'])).toBe('mixed');
  });
  it('never guesses from other words', () => {
    expect(readLabel(['Made from 100% recycled plastic', 'Baked beans in a can'])).toBe('none');
    expect(readLabel([])).toBe('none');
  });
  it('has an answer for each', () => {
    for (const a of Object.values(LABEL_ANSWER)) expect(a.steps.length).toBeGreaterThan(0);
  });
});
