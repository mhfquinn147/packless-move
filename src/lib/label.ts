// Reads the UK "Recycle / Don't recycle" wording printed on packs. It only repeats what the pack
// says. If there's no label in the photo it says so, rather than guessing what the thing is.

export type LabelVerdict = 'yes' | 'no' | 'bags' | 'mixed' | 'check' | 'none';

export function readLabel(lines: string[]): LabelVerdict {
  const t = lines.join(' ').toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ');
  // Soft plastics: "Recycle with bags at large supermarket. Don't recycle at home."
  if (/bags? at (a |your )?(large|larger|local) /.test(t) || /(don't|dont|do not) recycle at home/.test(t) || /recycle (this )?(at|in) (a |your )?(large |larger |local )?(supermarket|store)/.test(t)) return 'bags';
  if (/check (locally|local)/.test(t)) return 'check';
  const no = (t.match(/(don't|dont|do not) recycle\b|not (yet |currently )?recycled/g) ?? []).length;
  // "Recycled" on its own only says what the pack is made from, so it doesn't count.
  const yes = (t.replace(/(don't|dont|do not) recycle\b/g, '').match(/\brecycle\b(?! now)|widely recycled/g) ?? []).length;
  if (yes > 0 && no > 0) return 'mixed';
  if (no > 0) return 'no';
  return yes > 0 ? 'yes' : 'none';
}

export const LABEL_ANSWER: Record<LabelVerdict, { title: string; steps: string[] }> = {
  yes: { title: 'The label says recycle it.', steps: ['Empty it and give it a quick rinse.', 'Can you use it again first?'] },
  no: { title: "The label says don't recycle it.", steps: ['Can it be used again? If not, normal bin.', 'Next time, look for one that says Recycle.'] },
  bags: { title: 'Soft plastic: take it to a big supermarket.', steps: ['Not your home recycling bin, unless your council collects it.', 'Keep a bag by the back door and take it on the big shop.'] },
  mixed: { title: 'Two answers: split it up.', steps: ['The label gives different answers for different parts.', 'Pull the parts apart, then check the label for each one.'] },
  check: { title: 'The label says check with your council.', steps: ["Your council's website will say yes or no."] },
  none: { title: "Couldn't find a recycling label.", steps: ['Look for "Recycle" or "Don\'t recycle" on the back, hold steady and try again.', 'Or type what it is in the box above.'] },
};
