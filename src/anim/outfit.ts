/**
 * v0.4.9: worn gear shown on the Hero rig (rules: planning/v0.4.9.md, art notes:
 * art-direction/chibi/HERO_BARE_LEATHER2_NOTES.md). Each slot shows its own item; an empty slot shows the bare look.
 * Starter pieces are the rig's default look. Leather items use the `leather2` art and Hide items `hide2`.
 * Only the Hero puppet gets a `Worn`; every other puppet (and the climb rig) passes `undefined` and keeps its base look.
 */
type Slot = 'head' | 'torso' | 'legs' | 'gloves' | 'boots';
export interface Piece { set: string; item: string }
export type Worn = Partial<Record<Slot, Piece>>;

/** equipped item id -> art set (item ids are `<set>_<item>`) */
const ART: Record<string, string> = { starter: 'starter', cloth: 'cloth', linen: 'linen', trail: 'trail', leather: 'leather2', hide: 'hide2' };
const SLOT_OF: Record<string, Slot> = {
  bandana: 'head', cap: 'head', vest: 'torso', tunic: 'torso', pants: 'legs', boots: 'boots', shoes: 'boots', gloves: 'gloves',
};

/**
 * v0.5.28: unique armor has its own atlas frames, and its ids don't follow `<set>_<slot>`: item id -> slot + art set + item
 * (frames are named `<part>_<set>_<item>`, e.g. `head_wisp_cowl`, `vest_ember_carapace_noscarf`, `shin_f_mire_boots`).
 */
const UNIQUE: Record<string, { slot: Slot } & Piece> = {
  ember_carapace: { slot: 'torso', set: 'ember', item: 'carapace' },
  moss_woven_mantle: { slot: 'torso', set: 'moss', item: 'mantle' },
  glowlight_mantle: { slot: 'torso', set: 'moss', item: 'mantle' }, // v0.5.69: was unmapped (bare torso); wears the hooded emerald mantle art (no glow-trim frame in the atlas yet)
  bullhide_girdle: { slot: 'legs', set: 'bullhide', item: 'girdle' },
  mire_hide_boots: { slot: 'boots', set: 'mire', item: 'boots' },
  sunstone_vest: { slot: 'torso', set: 'hide2', item: 'vest' }, // v0.5.44: Pilgrim's Vest wears the hide vest art
  wayfarers_coat: { slot: 'torso', set: 'moss', item: 'mantle' }, // v0.5.101: no coat frame in the atlas yet; the hooded mantle is the nearest long-cloak silhouette
  amber_charm: { slot: 'gloves', set: 'leather2', item: 'gloves' }, // v0.5.44: wrist charm shows the leather glove
  wisp_thread_cowl: { slot: 'head', set: 'wisp', item: 'cowl_v2' }, // v0.5.34: v2 heads (with _blink / _hurt)
  shrine_light_charm: { slot: 'head', set: 'shrine', item: 'charm_v2' },
};

export function outfitWorn(itemIds: (string | undefined)[]): Worn {
  const w: Worn = {};
  for (const id of itemIds) {
    const u = id ? UNIQUE[id] : undefined;
    if (u) { w[u.slot] = { set: u.set, item: u.item }; continue; }
    const i = id?.indexOf('_') ?? -1;
    if (!id || i < 0) continue;
    const set = ART[id.slice(0, i)], item = id.slice(i + 1), slot = SLOT_OF[item];
    if (set && slot) w[slot] = { set, item };
  }
  return w;
}

/**
 * The picture for `part` given the clip's own swap (`head_blink`, `head_hurt`, ...), or `base` unchanged when the
 * default art is right. `has` says which frames exist in the atlas.
 */
export function outfitFrame(part: string, base: string | undefined, worn: Worn | undefined, has: (f: string) => boolean): string | undefined {
  if (!worn) return base;
  const pick = (...frames: (string | undefined)[]) => frames.find((f) => f && has(f)) ?? base;
  const { head, torso, legs, gloves, boots } = worn;
  const stem = (p: Piece | undefined) => (p ? `${part}_${p.set}_${p.item}` : undefined);

  if (part === 'head') {
    if (head?.set === 'starter') return base;
    const face = base?.startsWith('head_') ? base.slice(4) : ''; // head_blink -> _blink
    if (!head) return pick('head_bare' + face, 'head_bare');
    const s = stem(head)!;
    return pick(s + face, s);
  }
  if (part === 'scarf') {
    if (head?.set === 'starter') return base;
    // only the Hide and Leather caps bring their own neck piece
    return pick(head && (head.set === 'hide2' || head.set === 'leather2') ? 'scarf_' + head.set + '_cap' : 'scarf_none');
  }
  if (part === 'scarf_tail') return head?.set === 'starter' ? base : pick('scarf_tail_none');
  if (part === 'vest') {
    if (!torso) return pick(legs ? 'vest_bare_belted' : 'vest_bare_v2');
    return pick(`vest_${torso.set}_${torso.item}_noscarf`);
  }
  if (part === 'upperarm_f' || part === 'upperarm_b') {
    if (!torso) return pick(part + '_bare');
    return pick(`${part}_${torso.set}_vest`);
  }
  if (part === 'forearm_f' || part === 'forearm_b') {
    if (!gloves) return pick(part + '_bare');
    return gloves.set === 'starter' ? base : pick(stem(gloves));
  }
  if (part === 'thigh_f' || part === 'thigh_b') {
    if (!legs) return pick(part + '_bare_v2');
    return legs.set === 'starter' ? base : pick(stem(legs));
  }
  if (part === 'shin_f' || part === 'shin_b') return shin(part, base, legs, boots, pick);
  return base;
}

/** Lower leg: legs x feet table of the spec; pants of one set with boots of another keep the boots' set (v0.4.8 look). */
function shin(part: string, base: string | undefined, legs: Piece | undefined, boots: Piece | undefined, pick: (...f: (string | undefined)[]) => string | undefined): string | undefined {
  const b = boots?.set === 'starter' ? undefined : boots; // a set's boots (not Starter)
  if (!legs) {
    if (!boots) return pick(part + '_bare');
    return pick(`${part}_${boots.set}_${boots.item}_barelegs`);
  }
  const lSet = legs.set !== 'starter' ? legs : undefined;
  if (!boots) return pick(`${part}_${legs.set}_pants_barefoot`);
  if (!b) return lSet ? pick(`${part}_${lSet.set}_pants`) : base; // Starter boots
  if (lSet && lSet.set === b.set) return pick(`${part}_${b.set}_pants_${b.item}`);
  return pick(`${part}_${b.set}_${b.item}`);
}
