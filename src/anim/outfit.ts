/**
 * v0.4.7: worn gear shown on the Hero rig. Each Leather item has a swap frame per part, named
 * `<part>_leather_<item>`; the lower leg has a combined `shin_*_leather_pants_boots` frame for pants + boots.
 * Only Leather has art, so any other item (or none) leaves the base look.
 */
const PARTS: Record<string, string> = {
  head: 'cap', vest: 'vest', thigh_f: 'pants', thigh_b: 'pants',
  forearm_f: 'gloves', forearm_b: 'gloves',
};
const slotOf = (part: string): string | undefined => (part.startsWith('shin_') ? 'legs' : PARTS[part]);

/** Worn Leather item names (`cap`, `vest`, `pants`, `boots`, `gloves`) from equipped item ids. */
export function leatherWorn(itemIds: (string | undefined)[]): Set<string> {
  const s = new Set<string>();
  for (const id of itemIds) if (id?.startsWith('leather_')) s.add(id.slice(8));
  return s;
}

/**
 * The picture for `part` given the clip's own swap (`head_blink`, `head_hurt`, ...), or `base` unchanged
 * when no worn item has art for it. `has` says which frames exist in the atlas.
 */
export function outfitFrame(part: string, base: string | undefined, worn: Set<string>, has: (f: string) => boolean): string | undefined {
  if (!worn.size || !slotOf(part)) return base;
  let item: string | undefined;
  if (part.startsWith('shin_')) item = worn.has('pants') && worn.has('boots') ? 'pants_boots' : worn.has('pants') ? 'pants' : worn.has('boots') ? 'boots' : undefined;
  else item = worn.has(PARTS[part]) ? PARTS[part] : undefined;
  if (!item) return base;
  const stem = `${part}_leather_${item}`;
  // the cap keeps its blink and hurt faces: head_blink -> head_leather_cap_blink
  const suffix = part === 'head' && base?.startsWith('head_') ? base.slice(4) : '';
  const frame = stem + suffix;
  return has(frame) ? frame : has(stem) ? stem : base;
}
