// "Save money by reusing" tips. Kept in step with the website's /save-money page.
export interface SaveTip { id: string; emoji: string; title: string; lines: string[]; near?: boolean }

export const SAVE_TIPS: SaveTip[] = [
  { id: 'sell-online', emoji: '📦', title: "Selling online? Don't buy boxes.", lines: ['Reuse parcel boxes, mailers and paper from what you get delivered.', 'Reuse Crew Points will keep spare packaging free to take (starting soon).'] },
  { id: 'cheese-bag', emoji: '🧀', title: 'Sold something small? Your cheese bag can post it.', lines: ['Wash a zip bag with hot soapy water and dry it fully.', 'Put the item inside to keep it dry, then pop it in a reused envelope or small box.', 'Posting it in the bag on its own? Tape over the zip, stick a paper address label on all round, and cover the old print.', 'Check the size and weight before you post.', 'Never reuse a bag that held raw meat or fish.'] },
  { id: 'moving-house', emoji: '🚚', title: 'Moving house? Get your boxes free.', lines: ['Ask us. We collect boxes from shops and offices and pass them on.'] },
  { id: 'open-parcels', emoji: '✂️', title: 'Open parcels carefully.', lines: ["Slice the tape, don't rip the flaps, and a box can go round again and again.", "Paper tape over the old seam and it's ready."] },
  { id: 'jars', emoji: '🫙', title: 'Jars, tubs and tins.', lines: ['Use them for leftovers, lunches, freezer portions and storage instead of buying containers.'] },
  { id: 'kids', emoji: '👕', title: 'Kids grow fast.', lines: ['Swap uniforms, shoes and toys with friends and at local swap days.'] },
  { id: 'warm', emoji: '🧣', title: 'Keep warm for less.', lines: ['Close curtains at dusk, put a lid on pans, and roll an old towel into a draught excluder.', 'Many libraries and community centres open as free warm spaces in winter. Check with them or your council for times.'] },
  { id: 'hand', emoji: '🤝', title: 'Need a hand?', lines: ['Food banks and warm spaces near you.'], near: true },
];

export const BILL_LINKS: { label: string; href: string }[] = [
  { label: 'Energy and bills help from the government', href: 'https://www.gov.uk/browse/benefits/heating' },
  { label: 'Free, impartial money guidance (MoneyHelper)', href: 'https://www.moneyhelper.org.uk' },
  { label: 'Citizens Advice, energy', href: 'https://www.citizensadvice.org.uk/consumer/energy/' },
];
