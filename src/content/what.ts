// "What do I do with this?" answers. Kept in step with the website's /what page.
import type { NearKind, Takes } from '@/lib/recycling';

export interface Thing {
  id: string;
  emoji: string;
  label: string;
  answer: string;
  steps: string[];
  /** Words people might type or say for it, lower case. */
  words: string[];
  nearest?: NearKind;
  /** Shows only places that take this when someone asks for the nearest. */
  take?: Takes;
  /** One plain line on why it matters. */
  why?: string;
  warn?: boolean;
}

export const THINGS: Thing[] = [
  { id: 'wrap', emoji: '🎁', label: 'Wrapping paper', answer: 'Scrunch it. Stays scrunched? Recycle it.', steps: ['Springs back open? It has plastic in it: normal bin.', 'Glitter or foil paper: normal bin.', 'Peel off the tape and bows. Save good bows and gift bags for next year.'], words: ['wrapping paper', 'gift wrap', 'christmas paper', 'gift bag', 'bows'] },
  { id: 'cracker', emoji: '🎄', label: 'Christmas crackers', answer: 'Card tube: recycle. Snap and plastic toy: normal bin.', steps: ['Keep any toy someone will actually use.', 'Tissue hats can go in a home compost bin.', 'Next year, look for crackers with no plastic inside.'], words: ['cracker', 'crackers', 'christmas cracker', 'paper hat', 'party hat'] },
  { id: 'cards', emoji: '💌', label: 'Christmas cards', answer: 'Recycling bin, unless they’re glittery.', steps: ['Tear off glitter, foil or badges first: those bits go in the normal bin.', 'Cut the fronts into gift tags for next year.'], words: ['christmas card', 'christmas cards', 'greeting card', 'birthday card', 'card with glitter'] },
  { id: 'tree', emoji: '🌲', label: 'Christmas tree', answer: 'Real tree: council collection or the tip. Fake tree: keep using it.', steps: ['Take off every decoration, tinsel and the stand.', 'Many councils collect real trees in January for chipping. Check yours.', 'A fake tree is greenest the more years it’s used.'], words: ['christmas tree', 'real tree', 'fake tree', 'artificial tree', 'tinsel'] },
  { id: 'broccoli', emoji: '🥦', label: 'Broccoli stalk', answer: 'Eat it. It’s the sweetest bit.', steps: ['Trim the woody end and peel off the tough skin.', 'Shave into thin ribbons, add a pinch of sea salt and a drop of oil: a crunchy snack.', 'Or slice into stir-fries, or grate into slaw. The leaves roast like kale.'], words: ['broccoli', 'broccoli stalk', 'broccoli stem', 'cauliflower stalk', 'cauliflower leaves', 'stalk', 'stalks'], why: 'You paid for the stalk too.' },
  { id: 'peelings', emoji: '🥕', label: 'Veg peelings', answer: 'Freeze them for stock.', steps: ['Keep a bag in the freezer for onion skins, carrot and celery ends, leek tops.', 'When it’s full, cover with water and simmer for about an hour, then strain.', 'Leave out cabbage and sprouts: they make stock bitter.', 'What’s left after: food caddy or compost.'], words: ['peelings', 'peel', 'veg peelings', 'carrot tops', 'onion skins', 'celery leaves', 'leek tops'] },
  { id: 'potatopeel', emoji: '🥔', label: 'Potato peel', answer: 'Bake them into crisps.', steps: ['Toss clean peel in a little oil and salt.', 'Bake in a hot oven until crisp, about 15 minutes.', 'Skip any green bits of peel.'], words: ['potato peel', 'potato skins', 'potato peelings'] },
  { id: 'herbs', emoji: '🌿', label: 'Herb stems', answer: 'Blitz them into a sauce.', steps: ['Parsley, coriander and basil stems are full of flavour.', 'Blitz with oil, garlic, lemon and salt: a quick green sauce or pesto.', 'Or tie them up and drop them in a stock.'], words: ['herb stems', 'herbs', 'coriander stems', 'parsley stalks', 'basil stalks'] },
  { id: 'bread', emoji: '🍞', label: 'Bread ends', answer: 'Crumbs, croutons or pudding.', steps: ['Blitz stale ends into breadcrumbs and freeze them.', 'Cube, toss in oil and bake for croutons.', 'Or bread and butter pudding.'], words: ['bread', 'stale bread', 'bread ends', 'crusts', 'panettone'], why: 'Growing, baking and driving it to the shop is wasted if it goes in the bin.' },
  { id: 'carcass', emoji: '🍗', label: 'Chicken or turkey carcass', answer: 'Make stock.', steps: ['Cover with cold water, add your frozen veg peelings, simmer for 2 to 3 hours.', 'Strain, cool it quickly, then fridge or freeze it.', 'Pick off the last meat for soup, a pie or sandwiches.'], words: ['carcass', 'chicken carcass', 'turkey carcass', 'bones', 'roast chicken', 'turkey'] },
  { id: 'cheese', emoji: '🧀', label: 'Cheese rind', answer: 'Add it to soup.', steps: ['Hard cheese rinds (no wax) melt flavour into soups, stews and risotto.', 'Fish it out before serving.', 'Freeze rinds until you need them.'], words: ['cheese rind', 'parmesan rind', 'rind'] },
  { id: 'sprouts', emoji: '🥬', label: 'Leftover veg', answer: 'Bubble and squeak.', steps: ['Mash leftover potatoes and greens together.', 'Fry in a hot pan until crisp on both sides.', 'Leftovers: cool quickly, keep in the fridge and eat within two days.'], words: ['sprouts', 'leftover veg', 'leftover vegetables', 'leftover potatoes', 'bubble and squeak', 'leftovers'] },
  { id: 'parcel', emoji: '📬', label: 'Parcel packaging', answer: "Don't bin the box. Use it again.", steps: ["Cut the tape, don't tear the box.", 'Cover or peel off the old label and barcode before you send it again.', 'Keep mailing bags, padded envelopes and air pillows for your next parcel.', "Don't post in crisp or food packets. They smell and look like rubbish to the buyer.", 'Add a reuse label and say in your listing: "I post in clean, reused packaging."', 'Too much? Pass it on at a Reuse Crew Point. Worn out? Recycling bin.'], words: ['parcel', 'box', 'boxes', 'mailer', 'mailing bag', 'padded envelope', 'air pillow', 'packaging', 'delivery'], nearest: 'point', why: 'A box used twice is one less box that has to be made.' },
  { id: 'tape', emoji: '🩹', label: 'Sellotape', answer: 'Plastic tape: normal bin. Paper tape: recycle it.', steps: ['Peel big strips of plastic tape off boxes before recycling.', 'Paper tape can stay on the box.', 'Slice tape to open parcels so the box can be used again.'], words: ['sellotape', 'tape', 'parcel tape', 'packing tape', 'sticky tape', 'paper tape'] },
  { id: 'zipbag', emoji: '🧀', label: 'Zip food bags', answer: 'Wash and reuse them.', steps: ['Hot soapy water, turn inside out, dry over a mug.', 'Use for snacks, freezer portions, screws or posting small items.', 'Never reuse a bag that held raw meat or fish.'], words: ['cheese bag', 'cheese packet', 'zip bag', 'ziplock', 'resealable', 'food bag'] },
  { id: 'bottle', emoji: '🧴', label: 'Plastic bottle', answer: 'Recycling bin.', steps: ['Empty it, squash it, lid back on.', 'Even better: a refill bottle you use every day.'], words: ['plastic bottle', 'bottle', 'water bottle', 'pop bottle', 'milk bottle'], why: 'Not needing the next bottle beats recycling this one.' },
  { id: 'pouch', emoji: '🐱', label: 'Pet food pouches', answer: 'Rinse it. Supermarket soft plastic bin, not your home bin.', steps: ['Squeeze out the last bits and give it a quick rinse.', 'Save them in a bag with crisp packets and bread bags.', 'Drop the bag off at a supermarket soft plastics bin when you shop.'], words: ['pet food pouch', 'pet food pouches', 'cat food pouch', 'cat food', 'dog food pouch', 'pouch', 'pouches', 'pet food'], nearest: 'recycling', why: 'Only about 7% of this kind of plastic was collected for recycling in the UK in 2024, and some of that is burned. So buying less of it helps most.', take: 'bags' },
  { id: 'can', emoji: '🥫', label: 'Can', answer: 'Recycling bin.', steps: ['Rinse it, squash it.'], words: ['can', 'tin', 'cans', 'tins', 'drinks can'], why: 'Recycling a drinks can takes about 95% less energy than making a new one.' },
  { id: 'crisps', emoji: '🍟', label: 'Crisp packet', answer: 'Save it for the supermarket soft plastics bin.', steps: ['Shake out the crumbs. No need to wash it.', 'Keep a bag by the bin for crisp packets, sweet wrappers, bread bags and pet food pouches.', 'Drop the bag off at a supermarket soft plastics bin when you shop.', "Some councils now collect soft plastics from home. Check yours.", 'No drop-off near you? Normal bin, not your recycling.'], words: ['crisp', 'crisps', 'crisp packet', 'wrapper', 'sweet wrapper', 'soft plastic', 'film'], nearest: 'recycling', why: 'Only about 7% of this kind of plastic was collected for recycling in the UK in 2024, and some of that is burned. So buying less of it helps most.', take: 'bags' },
  { id: 'cardboard', emoji: '📦', label: 'Cardboard', answer: 'Recycling bin.', steps: ['Flatten it, keep it dry.', 'Greasy bits go in the normal bin.'], words: ['cardboard', 'card', 'cereal box', 'pizza box', 'egg box'], nearest: 'point', why: 'Dry and clean matters: wet or greasy card can spoil the rest.' },
  { id: 'jar', emoji: '🫙', label: 'Glass jar', answer: 'Glass recycling or a bottle bank.', steps: ['Rinse it.', 'Or keep it for leftovers and storage.'], words: ['jar', 'glass', 'glass jar', 'wine bottle', 'glass bottle'], nearest: 'recycling', why: 'Glass can be recycled again and again without wearing out. Using the jar again is better still.', take: 'glass' },
  { id: 'food', emoji: '🍌', label: 'Food scraps', answer: 'Food caddy.', steps: ['No caddy? Ask your council for one.', 'Fruit and veg peelings can go in a home compost bin.'], words: ['food', 'scraps', 'food waste', 'tea bag', 'coffee grounds', 'mouldy food'], why: 'In a food caddy it can be turned into energy and fertiliser.' },
  { id: 'batteries', emoji: '🔋', label: 'Batteries', answer: 'Never in a bin. They can start fires.', steps: ['Most shops that sell batteries have a battery box.'], words: ['battery', 'batteries', 'vape', 'power bank'], warn: true, why: 'Crushed batteries start a lot of fires at recycling plants, and that puts people in danger.' },
  { id: 'clothes', emoji: '👕', label: 'Clothes and toys', answer: 'Pass them on.', steps: ['Take them to a charity shop, or a Reuse Crew Point.'], words: ['clothes', 'toys', 'shoes', 'uniform', 'coat'], nearest: 'charity', why: 'The greenest coat is one that’s already been made.' },
  { id: 'carton', emoji: '🧃', label: 'Juice carton', answer: 'Recycling bin in most areas.', steps: ['Rinse it. Some areas use a carton bank instead.'], words: ['carton', 'juice carton', 'milk carton', 'tetra'] },
  { id: 'bags', emoji: '🫧', label: 'Bubble wrap and bags', answer: 'Reuse them.', steps: ["Leave clean ones at a Reuse Crew Point for someone who's posting a parcel."], words: ['bubble wrap', 'carrier bag', 'plastic bag', 'bags', 'bag'], nearest: 'point' },
  { id: 'pots', emoji: '🪴', label: 'Plant pots', answer: 'Pass them on.', steps: ['Garden centres, allotments and schools often take clean pots.', "Black pots often can't be recycled at home. Check yours."], words: ['plant pot', 'plant pots', 'pots', 'seed tray'], nearest: 'point' },
  { id: 'boxes', emoji: '🚚', label: 'Moving boxes', answer: 'Pass them on, whole.', steps: ['Flatten them and keep them dry.', 'Someone moving house or posting parcels will use them again.', 'Leave good ones at a Reuse Crew Point. Wet or torn ones go in cardboard recycling.'], words: ['moving boxes', 'moving box', 'big boxes', 'removal boxes', 'moving house'], nearest: 'point', why: 'A box used twice is one less box that has to be made.' },
  { id: 'cup', emoji: '☕', label: 'Takeaway coffee cup', answer: 'Bring your own next time.', steps: ['Coffee shops will often fill your own cup, and some give a reward for it.', "Paper cups have a plastic lining, so they usually can't go in your home recycling.", 'Some coffee shops collect used paper cups for recycling. Ask at the counter.'], words: ['coffee cup', 'takeaway cup', 'paper cup', 'disposable cup', 'cup lid', 'coffee lid'], why: 'You use it for minutes. Your own cup lasts for years.' },
  { id: 'paper', emoji: '📄', label: 'Kitchen roll and tissues', answer: 'Normal bin, or home compost if clean.', steps: ["Used paper towels and tissues can't be recycled.", 'Clean ones with just water on can go in a home compost bin.'], words: ['kitchen roll', 'paper towel', 'tissue', 'tissues', 'napkin', 'serviette'] },
];

/** The best match for what someone typed or said, or null. Longer matching words win. */
export function findThing(text: string): Thing | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  let best: { thing: Thing; len: number } | null = null;
  for (const thing of THINGS) {
    for (const w of thing.words) {
      if (t.includes(` ${w} `) || t.includes(` ${w}s `)) {
        if (!best || w.length > best.len) best = { thing, len: w.length };
      }
    }
  }
  return best?.thing ?? null;
}
