/**
 * v0.4.7/v0.4.8: worn gear shown on the Hero rig. Each Leather item has a swap frame per part, named
 * `<part>_leather_<item>`; the lower leg has a combined `shin_*_leather_pants_boots` frame for pants + boots.
 * Only Leather and Hide have art, so any other item (or none) leaves the base look.
 */
const PARTS: Record<string, string> = {
  head: 'cap', vest: 'vest', thigh_f: 'pants', thigh_b: 'pants',
  forearm_f: 'gloves', forearm_b: 'gloves',
};
const slotOf = (part: string): string | undefined => (part.startsWith('shin_') ? 'legs' : PARTS[part]);

/** v0.4.8: worn item name (`cap`, `vest`, ...) -> its set (`leather`, `hide`), from equipped item ids. */
export type Worn = Map<string, string>;
const SETS = ['leather', 'hide'];
export function outfitWorn(itemIds: (string | undefined)[]): Worn {
  const m: Worn = new Map();
  for (const id of itemIds) {
    const set = SETS.find((x) => id?.startsWith(x + '_'));
    if (id && set) m.set(id.slice(set.length + 1), set);
  }
  return m;
}

/**
 * The picture for `part` given the clip's own swap (`head_blink`, `head_hurt`, ...), or `base` unchanged
 * when no worn item has art for it. `has` says which frames exist in the atlas.
 */
export function outfitFrame(part: string, base: string | undefined, worn: Worn, has: (f: string) => boolean): string | undefined {
  if (!worn.size || !slotOf(part)) return base;
  let set: string | undefined, item: string | undefined;
  if (part.startsWith('shin_')) {
    const p = worn.get('pants'), b = worn.get('boots');
    // pants + boots of one set share a frame; mixed sets show the boots' set (boots-only look)
    if (p && b) [set, item] = p === b ? [b, 'pants_boots'] : [b, 'boots'];
    else if (b) [set, item] = [b, 'boots'];
    else if (p) [set, item] = [p, 'pants'];
  } else {
    item = PARTS[part];
    set = worn.get(item);
  }
  if (!item || !set) return base;
  const stem = `${part}_${set}_${item}`;
  // the cap keeps its blink and hurt faces: head_blink -> head_leather_cap_blink
  const suffix = part === 'head' && base?.startsWith('head_') ? base.slice(4) : '';
  const frame = stem + suffix;
  return has(frame) ? frame : has(stem) ? stem : base;
}
