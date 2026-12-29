/**
 * v0.5.94 (issue #258): generated gear upgrade recipes. Every upgradeable piece gets its five steps from its internal
 * gear level (`gear.level`); no hand-written rows. Materials are picked once per piece by a hash of the item id, so a
 * recipe never changes across reloads, copies or steps. Pure: reads data/*.json only.
 *
 *  - Pool: common and uncommon materials that drop from regular monsters that spawn in some area, from a monster at or
 *    below gear level + 1 (no quest items, junk, Training Scrolls, boss trophies, rares, or Metal Scrap: no source).
 *  - Shape: Copper + Essence + common A every step; common B from +2; one uncommon from +3 on gear level 4+.
 *  - Quantities follow an effort budget in kills of the best source (gear_upgrades.effort × levelFactor, armor 75%),
 *    using the real drop rate and the low-weighted quantity roll.
 *  - PR #270 review: early gear gets a little more budget (never below the old Lv 1 counts, floor_a / floor_b), a line
 *    that would pass its cap is scaled down as a whole so it still rises every step, and armor's uncommon varies
 *    (hide or bone / tooth / ore for fighters, hide or a shard for spirit and caster pieces).
 */
import { DB, tab } from '../data/db';
import { LOOT } from '../data/assumptions';
import { costScale } from '../data/gearValue';
import { weaponClassOf } from './weaponClass';

export interface StepRow { to_level: number; copper: number; essence: number; effort: number; floor_a: number; floor_b: number; weapon_damage: number; defense: number }
export const STEPS = tab<StepRow>('gear_upgrades').sort((a, b) => a.to_level - b.to_level);

export interface RecipeStep { to: number; copper: number; lines: [string, number][] }
export interface Recipe { itemId: string; level: number; essence: string; commonA: string; commonB?: string; uncommon?: string; steps: RecipeStep[] }

/** Most of one item a single kill can drop (Loot.MAX_STACK_PER_KILL; not imported to keep this module leaf-level). */
const MAX_PER_KILL = 3;
const ARMOR_SHARE = 0.75;
const COMMON_CAP = 50;
const UNCOMMON_MAX = 4;
/** v0.5.96 (#273): least expected drops per kill of the first common (the line the floors land on). */
const MIN_A_RATE = 0.15;
/** Rare spawns that are not regular farming targets. */
const NOT_REGULAR = new Set(['golden_sheep']);
const ESSENCE: Record<string, string> = { nature: 'nature_essence', elemental: 'elemental_essence', spiritual: 'spirit_essence' };

/** Expected quantity of one roll between lo and hi with the r^skew weighting of Loot.rollQty. */
export function expectedQty(lo: number, hi: number): number {
  hi = Math.min(hi, MAX_PER_KILL);
  if (hi <= lo) return lo;
  const n = hi - lo + 1;
  let e = lo;
  for (let k = 1; k < n; k++) e += 1 - Math.pow(k / n, 1 / LOOT.qtySkew);
  return e;
}

interface Source { monster: string; level: number; perKill: number }
let sourcesCache: Record<string, Source[]> | null = null;
/** Every item's drop sources among the regular monsters that spawn somewhere. */
function sources(): Record<string, Source[]> {
  if (sourcesCache) return sourcesCache;
  const spawning = new Set<string>();
  for (const a of Object.values(DB.areas)) for (const m of Object.keys(a.spawns ?? {})) spawning.add(m);
  const out: Record<string, Source[]> = {};
  for (const d of DB.drops) {
    const m = DB.monsters[d.monster_id];
    if (!m || m.is_boss || NOT_REGULAR.has(m.id) || !spawning.has(m.id) || d.unlock_requirement_id) continue;
    (out[d.item_id] ??= []).push({ monster: m.id, level: m.level, perKill: (d.drop_rate / 100) * expectedQty(d.min_qty ?? 1, d.max_qty ?? 1) });
  }
  return (sourcesCache = out);
}

/** Lowest level of a regular monster that drops it (Infinity: no source). */
export const sourceLevel = (id: string): number => Math.min(Infinity, ...(sources()[id] ?? []).map((s) => s.level));
/** Best expected drops per kill among sources at or below `maxLevel` (0 if none). */
export const perKill = (id: string, maxLevel: number): number => Math.max(0, ...(sources()[id] ?? []).filter((s) => s.level <= maxLevel).map((s) => s.perKill));

/** Upgrade materials: commons and uncommons with a regular drop source. */
export function materialPool(): { id: string; tier: 'common' | 'uncommon'; level: number }[] {
  return Object.values(DB.items)
    .filter((it) => it.item_type === 'material' && (it.rarity === 'common' || it.rarity === 'uncommon') && sourceLevel(it.id) < Infinity)
    .map((it) => ({ id: it.id, tier: it.rarity as 'common' | 'uncommon', level: sourceLevel(it.id) }));
}

type Tag = 'soft' | 'hard' | 'plant' | 'arcane';
/** What a material suits; unlisted ids fall back on their subtype. */
const MAT_TAGS: Record<string, Tag[]> = {
  fur: ['soft'], wool: ['soft'], feather: ['soft'], leather_scrap: ['soft'], thick_hide: ['soft'], fiber: ['soft', 'plant'],
  wood: ['plant', 'hard'], stone: ['hard'], bone: ['hard'], sharp_tooth: ['hard'], iron_ore: ['hard'], earth_shard: ['hard', 'arcane'],
  dust: ['arcane'], fire_shard: ['arcane'], lightning_shard: ['arcane'], soul_shard: ['arcane'], rune_stone: ['arcane'],
};
const SUBTYPE_TAGS: Record<string, Tag[]> = { hide: ['soft'], wood: ['plant'], stone: ['hard'], iron: ['hard'], earth: ['hard'], arcane: ['arcane'], soul: ['arcane'], fire: ['arcane'], lightning: ['arcane'] };
const tagsOf = (id: string): Tag[] => MAT_TAGS[id] ?? SUBTYPE_TAGS[DB.items[id]?.subtype_id ?? ''] ?? [];

/** What a piece wants: cloth and hide soft, blades and clubs hard, staffs and wands arcane or plant (hybrids both). */
function wants(itemId: string): Tag[] {
  const g = DB.gear[itemId];
  if (g.slot !== 'weapon') return ['soft'];
  const c = weaponClassOf(itemId);
  if (c === 'wand' || c === 'staff') return ['arcane', 'plant'];
  const t: Tag[] = c === 'club' ? ['hard', 'plant'] : ['hard'];
  return (g.magic_attack ?? 0) > 0 ? [...t, 'arcane'] : t;
}
/** PR #270 review: armor's uncommon is not always Thick Hide. Spirit and caster pieces (Spiritual / Elemental family,
 *  INT or SPI gate) take hide or an arcane shard; the rest hide or something hard (Bone, Sharp Tooth, Iron Ore). */
function wantsUncommon(itemId: string): Tag[] {
  const g = DB.gear[itemId];
  if (g.slot === 'weapon') return wants(itemId);
  const caster = g.family === 'spiritual' || g.family === 'elemental' || g.required_stat === 'INT' || g.required_stat === 'SPI';
  return caster ? ['soft', 'arcane'] : ['soft', 'hard'];
}

/** FNV-1a: a stable 32-bit hash of the item id (and a salt per pick). */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/** Pick by hash: among the materials that suit the piece when there are any, else among all. Candidates are sorted,
 *  so data order never changes a pick. */
function pick(ids: string[], want: Tag[], seed: string): string | undefined {
  const suited = ids.filter((id) => tagsOf(id).some((t) => want.includes(t)));
  const from = [...(suited.length ? suited : ids)].sort();
  return from.length ? from[hash(seed) % from.length] : undefined;
}

export const isArmor = (itemId: string): boolean => DB.gear[itemId]?.slot !== 'weapon';
export const gearLevel = (itemId: string): number => Math.max(1, DB.gear[itemId]?.level ?? 1);
/** Budget multiplier of a gear level: +25% a level, plus an early bonus (+50% at Lv 1) that fades out by Lv 10
 *  (PR #270 review: Lv 1-3 at or above the old hand-written effort, Lv 10 unchanged at x3.25). */
export const levelFactor = (level: number): number => 1 + 0.25 * (level - 1) + 0.5 * Math.max(0, 1 - (level - 1) / 9);
/** Kill budget of one step (to_level 1..5) at a gear level; armor costs 75%. */
export function effort(to: number, level: number, armor: boolean): number {
  const s = STEPS.find((x) => x.to_level === to);
  return s ? s.effort * levelFactor(Math.max(1, level)) * (armor ? ARMOR_SHARE : 1) : 0;
}
/** A line's raw per-step counts, scaled as a whole so the top step lands on the cap (never flattened at the cap). */
function scaledLine(raw: number[], cap: number): number[] {
  const top = Math.max(0, ...raw);
  const k = top > cap ? cap / top : 1;
  return raw.map((n) => n * k);
}
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** The Essence a piece takes: its family's, else Monster Essence (unchanged rule). */
export const essenceOf = (itemId: string): string => ESSENCE[DB.gear[itemId]?.family ?? ''] ?? 'monster_essence';

/** Family Essence drops slower than Monster Essence: scale its count by the per-kill ratio (at most halved). */
function essenceFactor(id: string, level: number): number {
  if (id === 'monster_essence') return 1;
  const near = perKill(id, level + 1) || perKill(id, sourceLevel(id)); // no source yet: the first zone that has one
  const base = perKill('monster_essence', level + 1);
  return base > 0 ? Math.min(1, Math.max(0.5, near / base)) : 1;
}

const cache: Record<string, Recipe> = {};
/** The generated recipe of one gear piece (memoised; stable for the item id). */
export function recipeFor(itemId: string): Recipe {
  if (cache[itemId]) return cache[itemId];
  const level = gearLevel(itemId);
  const armor = isArmor(itemId);
  const want = wants(itemId);
  const pool = materialPool().filter((m) => m.level <= level + 1);
  const commons = pool.filter((m) => m.tier === 'common').map((m) => m.id);
  const rate0 = (id: string) => perKill(id, level + 1);
  // v0.5.96 (#273): the first common carries the floors every step, so a slow pick (under MIN_A_RATE a kill) is re-picked
  // among the faster commons. Only such pieces change; every other pick stays as it was (Hide Boots drew Leather Scrap
  // at 0.145 a kill: ~90 kills to +3, about twice its level's norm).
  const firstA = pick(commons, want, `${itemId}:a`)!;
  const fastA = commons.filter((id) => rate0(id) >= MIN_A_RATE);
  const commonA = rate0(firstA) < MIN_A_RATE && fastA.length ? pick(fastA, want, `${itemId}:a`)! : firstA;
  const commonB = pick(commons.filter((id) => id !== commonA), want, `${itemId}:b`); // undefined only with a one-common pool
  // the uncommon comes from near the gear level (a source within 3 levels below), else the highest one there is;
  // one must drop within the +3 budget, so a 1.5% shard never asks for 60+ kills
  const unc = pool.filter((m) => m.tier === 'uncommon' && perKill(m.id, level + 1) * effort(3, level, armor) >= 1);
  const nearest = (id: string) => Math.max(...(sources()[id] ?? []).map((x) => x.level).filter((l) => l <= level + 1));
  const near = unc.filter((m) => nearest(m.id) >= level - 3).map((m) => m.id);
  const top = Math.max(-Infinity, ...unc.map((m) => nearest(m.id)));
  const uncommon = level >= 4 ? pick(near.length ? near : unc.filter((m) => nearest(m.id) === top).map((m) => m.id), wantsUncommon(itemId), `${itemId}:u`) : undefined;
  const essence = essenceOf(itemId);
  const eFac = essenceFactor(essence, level) * (armor ? ARMOR_SHARE : 1);
  const rate = (id: string) => perKill(id, level + 1);

  // raw counts per step, then each line scaled down as a whole to its cap
  const kills = STEPS.map((s) => effort(s.to_level, level, armor));
  const rawA = scaledLine(kills.map((k) => k * rate(commonA)), COMMON_CAP);
  const rawB = scaledLine(STEPS.map((s, i) => (commonB && s.to_level >= 2 ? 0.5 * kills[i] * rate(commonB) : 0)), COMMON_CAP);
  const rawU = scaledLine(STEPS.map((s, i) => (uncommon && s.to_level >= 3 ? 0.8 * kills[i] * rate(uncommon) : 0)), UNCOMMON_MAX);

  const prev: Record<string, number> = {};
  const keep = (id: string, n: number) => (prev[id] = Math.max(prev[id] ?? 0, n));
  /** Commons rise every step (at least one more than the last), within the cap. */
  const rise = (id: string, n: number) => (prev[id] = Math.min(COMMON_CAP, Math.max(n, (prev[id] ?? 0) + 1)));
  const steps: RecipeStep[] = STEPS.map((s, i) => {
    let a = rise(commonA, Math.max(1, s.floor_a ?? 0, Math.round(rawA[i])));
    let b = commonB && s.to_level >= 2 ? rise(commonB, Math.max(1, s.floor_b ?? 0, Math.round(rawB[i]))) : 0;
    let u = uncommon && s.to_level >= 3 ? keep(uncommon, Math.min(UNCOMMON_MAX, Math.max(1, Math.round(rawU[i])))) : 0;
    if (u) {
      // the uncommon is always the smallest line: lift a short common stack rather than drop below 1
      a = keep(commonA, Math.max(a, u + 1));
      if (b) b = keep(commonB!, Math.max(b, u + 1));
    }
    const lines: [string, number][] = [[commonA, a]];
    if (b) lines.push([commonB!, b]);
    if (u) lines.push([uncommon!, u]);
    lines.push([essence, keep(essence, Math.max(1, Math.round(s.essence * costScale(level) * eFac)))]);
    return { to: s.to_level, copper: round5(s.copper * costScale(level)), lines };
  });
  return (cache[itemId] = { itemId, level, essence, commonA, commonB, uncommon, steps });
}

/** Expected kills to gather one step's materials (the slowest line; Essence excluded, it drops everywhere). */
export function stepKills(r: Recipe, to: number): number {
  const s = r.steps.find((x) => x.to === to);
  if (!s) return 0;
  return Math.max(0, ...s.lines.filter(([id]) => id !== r.essence).map(([id, n]) => n / (perKill(id, r.level + 1) || 1)));
}
