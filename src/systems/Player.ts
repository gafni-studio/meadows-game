import { DB, f, tab, xpToNext, ConsumableEffect, UniqueBonus } from '../data/db';
import { attackRateOf } from './weaponClass';
import { ASSUME, PLAYER_ACC, PLAYER_EVA, REGEN } from '../data/assumptions';
import { GearInstance, isGear, makeGear, AffixStat } from './Gear';
import { weaponBonus, defenseBonus, synergyBonus } from './Upgrade';

export type Stat = 'STR' | 'INT' | 'AGI' | 'SPI';
export const STATS: Stat[] = ['STR', 'INT', 'AGI', 'SPI'];
export const EQUIP_SLOTS = ['weapon', 'head', 'torso', 'legs', 'gloves', 'boots'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];

/** Everything that is saved. Plain data only. */
export interface PlayerData {
  version: 1;
  classId: 'warrior';
  level: number;
  xp: number; // progress toward next level
  unspent: number;
  stats: Record<Stat, number>;
  hp: number;
  mp: number;
  coins: number;
  /** v0.5.59: Silver wallet (1 Silver = 1,000 Copper); missing on old saves = 0. */
  silver?: number;
  /** v0.5.76: one-time shop stock already bought, `"<vendor>:<item>"` (e.g. the Book of a Hero at Bramble). Missing on old saves = none. */
  shopOnce?: Record<string, boolean>;
  /** v0.5.73: Hunting Bag contents (up to 10 material stacks); only used while the bag item is carried. */
  huntingBag?: Record<string, number>;
  inventory: Record<string, number>; // stackable item_id → qty (materials, consumables, junk; NOT gear)
  /** Bag layout: stack item_id or gear uid. */
  bagSlots: (string | null)[];
  /** Town storage chest: stackable counts + layout (stack id or gear uid). */
  storage: Record<string, number>;
  storageSlots: (string | null)[];
  /** Unique gear pieces (bag, storage, and equipped). Gear does not stack. */
  gearItems: Record<string, GearInstance>;
  equipment: Partial<Record<EquipSlot, string>>;
  area: string;
  x: number;
  skillRanks: Record<string, number>;
  /** Hotbar slots 1-6: skill id or consumable item id (null = empty). */
  skillBar: (string | null)[];
  questFlags: Record<string, boolean>;
  /** v0.3.1: skills whose next rank the player is farming for (objectives panel, green). */
  farm?: { skill: string; rank: number }[];
  /** B-004 skill questlines: step is 1-based, done grants the skill at rank 1. */
  questLog?: import('./Quests').QuestLog;
  /** Passive tree ranks (nature_prod, elemental_prod, efficiency nodes). */
  passiveRanks?: Record<string, number>;
  /** Fractional essence accrued per production node, 0–1. */
  passiveFrac?: Record<string, number>;
  /** Timestamp (ms) production was last settled. */
  passiveAt?: number;
  /** One in-progress upgrade, paid and ticking (including offline). */
  passiveUpgrade?: import('./Passives').Upgrade;
  /** v0.5.11: the Hunter training slot (v0.5.53: the only one; Meditation is gone). */
  huntUpgrade?: import('./Passives').Upgrade;
  /** v0.5.11: features opened by the console or an old save (quests open them too). */
  passiveUnlock?: import('./Passives').Unlocks;
  /** Offline yield message, toasted once on the next HUD tick. */
  passiveReport?: string;
  /** Test-console bonuses (DEV_CONSOLE). */
  cheats: { atk: number; def: number; maxHp: number; dropMul: number; god: boolean };
  /** True once any console command changed this save. */
  cheated: boolean;
  savedAt?: number;
  /** v0.4.9: the Starter pieces were handed out (new game, or once for an older save). */
  starterGear?: boolean;
  /** v0.5.15: the first-play Welcome notice was dismissed. Saves from before 0.5.15 count as welcomed. */
  welcomed?: boolean;
  /** v0.5.41: quest lines pinned to the HUD tracker (max 3, in order) and the active quests the tracker already considered (so a freed slot is not refilled). Old saves: undefined. */
  pins?: string[];
  pinSeen?: string[];
  /** v0.5.19: an open quest reward card, kept until claimed so a reload brings it back. */
  /** v0.5.54: { monsterId: wall-clock ms of the kill } for slow-respawn bosses / named mobs, so leaving the area or reloading cannot skip the timer. */
  respawns?: Record<string, number>;
  pendingReward?: { line?: string; name: string; flavor: string; rows: string[]; title?: string; final?: boolean } | null;
}

export function newPlayer(): PlayerData {
  const pts = f('player_points_per_level'); // level 1 already has 5 × 1 points to spend
  const p: PlayerData = {
    version: 1, classId: 'warrior', level: 1, xp: 0, unspent: pts,
    stats: { STR: 0, INT: 0, AGI: 0, SPI: 0 }, hp: 1, mp: 1, coins: 0, silver: 0,
    inventory: {}, bagSlots: [], storage: {}, storageSlots: [], gearItems: {}, equipment: {}, area: 'meadow_town', x: 200,
    skillRanks: {}, skillBar: [null, null, null, null, null, null, null],
    // v0.5.29: a new game earns Hunting from Wren's hunt. v0.5.92: a new game is past the Solhaven quest reset (`migrateQuests`)
    questFlags: { hunt_gate: true, solhaven_v0591: true, ridge_v0596: true }, questLog: {}, // v0.5.101: + the ram and hawk rework
    passiveRanks: {}, passiveFrac: {},
    cheats: { atk: 0, def: 0, maxHp: 0, dropMul: 1, god: false },
    cheated: false, welcomed: false,
  };
  const sword = makeGear(ASSUME.starterWeapon, { mode: 'mid', magic: false });
  p.gearItems[sword.uid] = sword;
  p.equipment.weapon = sword.uid;
  giveStarterGear(p);
  p.hp = maxHp(p);
  p.mp = maxMp(p);
  return p;
}

/** v0.4.9: the Starter look. */
export const STARTER_GEAR = ['starter_bandana', 'starter_vest', 'starter_pants', 'starter_boots', 'starter_gloves'];
/** Equip the Starter pieces in whichever armour slots are empty, once per save. */
export function giveStarterGear(p: PlayerData): void {
  if (p.starterGear) return;
  p.starterGear = true;
  for (const id of STARTER_GEAR) {
    const slot = DB.gear[id]?.slot as EquipSlot | undefined;
    if (!slot || p.equipment[slot]) continue;
    const g = makeGear(id, { mode: 'mid', magic: false });
    p.gearItems[g.uid] = g;
    p.equipment[slot] = g.uid;
  }
}

const cls = (p: PlayerData) => p.classId;

export function inst(p: PlayerData, uid?: string | null): GearInstance | undefined {
  return uid ? p.gearItems[uid] : undefined;
}
export function equippedGear(p: PlayerData): GearInstance[] {
  return EQUIP_SLOTS.map((s) => inst(p, p.equipment[s])).filter((g): g is GearInstance => !!g);
}
/** v0.5.12: summed fixed bonus of equipped Unique gear (crit, hp, mp, mpRegen, def, nature, elemental). */
export function uniqueBonus(p: PlayerData, key: UniqueBonus): number {
  let n = 0;
  for (const g of equippedGear(p)) n += DB.gear[g.itemId]?.bonuses?.[key] ?? 0;
  return n;
}
/** v0.5.12: % extra damage for a skill school from Unique gear (basic has none). */
export function schoolDamagePct(p: PlayerData, school: string): number {
  return school === 'nature' || school === 'elemental' ? uniqueBonus(p, school) + synergyBonus(p, school) : 0;
}
export function affixBonus(p: PlayerData, stat: AffixStat): number {
  let n = 0;
  for (const g of equippedGear(p)) for (const a of g.affixes) if (a.stat === stat) n += a.value;
  return n + (stat === 'crit' || stat === 'hp' || stat === 'mp' || stat === 'mpRegen' ? uniqueBonus(p, stat) : 0)
    + (stat === 'hp' || stat === 'mp' || stat === 'mpRegen' ? synergyBonus(p, stat) : 0); // v0.5.13
}
export function statOf(p: PlayerData, s: Stat): number { return p.stats[s] + affixBonus(p, s); }

export function maxHp(p: PlayerData): number {
  return f(`hp_base_${cls(p)}`) + f(`hp_per_level_${cls(p)}`) * (p.level - 1) + statOf(p, 'STR') * f('hp_per_str') + affixBonus(p, 'hp') + (p.cheats?.maxHp ?? 0);
}
export function maxMp(p: PlayerData): number {
  return f(`mp_base_${cls(p)}`) + f(`mp_per_level_${cls(p)}`) * (p.level - 1) + statOf(p, 'INT') * f('mp_per_int') + affixBonus(p, 'mp');
}
export function mpRegenPerSec(p: PlayerData): number {
  // v0.5.73: diminishing SPI returns: 0.2/pt for 1-5, 0.1/pt for 6-10, 0.05/pt beyond.
  const spi = Math.max(0, statOf(p, 'SPI'));
  const spiRegen = Math.min(spi, 5) * f('mp_regen_per_spi') + Math.max(0, Math.min(spi, 10) - 5) * (f('mp_regen_per_spi') / 2) + Math.max(0, spi - 10) * (f('mp_regen_per_spi') / 4);
  return f('mp_regen_base') + spiRegen + affixBonus(p, 'mpRegen');
}
/** Out-of-combat HP regen per second (assumptions.REGEN + magic affixes). */
export function hpRegenPerSec(p: PlayerData): number {
  return maxHp(p) * (REGEN.pctMaxHpPerSec / 100) * (1 + statOf(p, 'SPI') * REGEN.spiBonusPerPoint) + affixBonus(p, 'hpRegen');
}
export function mainStat(p: PlayerData): number {
  return p.classId === 'warrior' ? statOf(p, 'STR') : p.classId === 'mage' ? statOf(p, 'INT') : statOf(p, 'AGI');
}
/** combat_formulas.attack_formula (v0.2.3): floor(weapon × multiplier) + floor(main_stat / 2).
 *  Every 2 points of the class main stat add +1 attack. Hidden from the player UI. */
export function attack(p: PlayerData): number {
  const w = inst(p, p.equipment.weapon);
  const dmg = w ? w.weaponDamage + weaponBonus(w) : ASSUME.unarmedDamage;
  const mult = w ? w.statMultiplier : ASSUME.unarmedMultiplier;
  return Math.floor(dmg * mult) + Math.floor(mainStat(p) / 2) + (p.cheats?.atk ?? 0);
}
/** v0.5.34: Spirit Attack (Soul Drain, Soul Crush, Holy Light): 60% of Weapon Attack plus SPI.
 *  v0.5.90 (issue #251): 1.0 per point of SPI (was floor(SPI / 2) after issue #240, SPI x2 before). */
export function spiritAttack(p: PlayerData): number {
  return Math.floor(attack(p) * 0.6) + statOf(p, 'SPI');
}
/** v0.5.27: Magic Attack (spell damage) is split from Weapon Attack. It comes only from the weapon's own `magic_attack`
 *  (wands and staffs; physical weapons give 0) + floor(INT / 2); bare hands count as unarmed so spells never fall below that. */
export function magicAttack(p: PlayerData): number {
  const w = inst(p, p.equipment.weapon);
  const m = w ? DB.gear[w.itemId]?.magic_attack ?? 0 : 0;
  const base = Math.max(ASSUME.unarmedDamage, m > 0 && w ? (m + weaponBonus(w)) * w.statMultiplier : 0);
  return Math.floor(base) + Math.floor(statOf(p, 'INT') / 2) + (p.cheats?.atk ?? 0);
}
export function defense(p: PlayerData): number {
  let d = p.cheats?.def ?? 0;
  for (const g of equippedGear(p)) d += g.defense + defenseBonus(g);
  return d + uniqueBonus(p, 'def');
}
/** crit = 5% + AGI × 0.4% (as a percent number) + magic affixes. */
export function critChance(p: PlayerData): number {
  return f('crit_base_chance') + statOf(p, 'AGI') * f('crit_per_agi') + affixBonus(p, 'crit');
}
/** attack_interval = 0.83 / (1 + AGI × 0.005) seconds (v0.2.5: 17% faster base). */
export function attackIntervalMs(p: PlayerData): number {
  // v0.5.27: the weapon class sets the swing rate (knife 0.75x ... greatsword 1.35x)
  return (830 * attackRateOf(p.equipment.weapon ? inst(p, p.equipment.weapon)?.itemId : undefined)) / (1 + statOf(p, 'AGI') * 0.005);
}

/** v0.5.33: the bag holds 35 slots (v0.5.59, was 40; an old save over the cap keeps everything, it just cannot pick up more): one per stack plus one per carried (not worn) gear piece. */
export const BAG_CAP = 35;
export function bagUsed(p: PlayerData): number {
  const worn = new Set(Object.values(p.equipment));
  return Object.values(p.inventory).filter((n) => n > 0).length
    + Object.values(p.gearItems).filter((g) => g.container === 'bag' && !worn.has(g.uid)).length;
}
/** Can this pick-up fit? Coins never use a slot; a stack that already exists always takes more. */
export function canCarry(p: PlayerData, id: string, isInst = false): boolean {
  if (id === 'copper_coin' || id === 'silver_coin') return true;
  if (!isInst && !isGear(id) && (p.inventory[id] ?? 0) > 0) return true;
  if (!isInst && hbAccepts(p, id)) return true; // v0.5.73: the Hunting Bag takes materials when the bag is full
  return bagUsed(p) < BAG_CAP;
}

// ───────────── v0.5.73: Hunting Bag (10 extra material slots) ─────────────
export const HB_ID = 'hunting_bag';
export const HB_SLOTS = 10;
export const hasHB = (p: PlayerData): boolean => (p.inventory[HB_ID] ?? 0) > 0;
/** v0.5.73: how many of a stack the Hunter carries: main bag plus Hunting Bag (cost checks and displayed counts). */
export const owned = (p: PlayerData, id: string): number => (p.inventory[id] ?? 0) + (hasHB(p) ? (p.huntingBag?.[id] ?? 0) : 0);
export const hbIds = (p: PlayerData): string[] => Object.keys(p.huntingBag ?? {}).filter((id) => (p.huntingBag![id] ?? 0) > 0);
/** True if the carried Hunting Bag can take (more of) this material. */
export function hbAccepts(p: PlayerData, id: string): boolean {
  if (!hasHB(p) || isGear(id) || DB.items[id]?.item_type !== 'material') return false;
  return (p.huntingBag?.[id] ?? 0) > 0 || hbIds(p).length < HB_SLOTS;
}
/** Move a material stack (or `qty`) between the bag and the Hunting Bag. Returns false when it does not fit. */
export function hbMove(p: PlayerData, id: string, toHB: boolean, qty?: number): boolean {
  p.huntingBag ??= {};
  const src = toHB ? p.inventory : p.huntingBag, dst = toHB ? p.huntingBag : p.inventory;
  const n = Math.min(qty ?? src[id] ?? 0, src[id] ?? 0);
  if (n <= 0) return false;
  if (toHB ? !hbAccepts(p, id) : ((p.inventory[id] ?? 0) <= 0 && bagUsed(p) >= BAG_CAP)) return false;
  dst[id] = (dst[id] ?? 0) + n;
  src[id] -= n;
  if (src[id] <= 0) delete src[id];
  return true;
}
/** Load-time: the bag is a Hunter Path reward, so a save that already finished it (before the item existed) gets one. */
export function ensureHuntingBag(p: PlayerData, earned: boolean): void {
  if (!hasHB(p) && earned) p.inventory[HB_ID] = 1;
  if (!hasHB(p) && hbIds(p).length) { // bag item lost: give the contents back to the main bag
    for (const id of hbIds(p)) p.inventory[id] = (p.inventory[id] ?? 0) + p.huntingBag![id];
    p.huntingBag = {};
  }
  if (p.huntingBag) for (const id of Object.keys(p.huntingBag)) if (!(p.huntingBag[id] > 0) || !DB.items[id]) delete p.huntingBag[id];
}

export function addItem(p: PlayerData, id: string, qty: number, opts?: { magic?: boolean }): void {
  if (!Number.isFinite(qty) || qty <= 0) return; // v0.5.54: a zero / negative / NaN grant never touches the bag
  if (id === 'copper_coin') { p.coins += qty; return; }
  if (id === 'silver_coin') { p.silver = (p.silver ?? 0) + qty; return; }
  if (isGear(id)) {
    for (let i = 0; i < Math.max(1, qty); i++) addGear(p, makeGear(id, { mode: 'random', magic: opts?.magic === true ? true : opts?.magic === false ? false : undefined }));
    return;
  }
  if ((p.inventory[id] ?? 0) <= 0 && hbAccepts(p, id) && ((p.huntingBag?.[id] ?? 0) > 0 || bagUsed(p) >= BAG_CAP)) { // v0.5.73: overflow / existing stack
    p.huntingBag ??= {};
    p.huntingBag[id] = (p.huntingBag[id] ?? 0) + qty;
    return;
  }
  p.inventory[id] = (p.inventory[id] ?? 0) + qty;
}
export function addGear(p: PlayerData, g: GearInstance, container: 'bag' | 'storage' = 'bag'): void {
  p.gearItems ??= {};
  g.container = container;
  p.gearItems[g.uid] = g;
}
export function removeItem(p: PlayerData, id: string, qty = 1): boolean {
  if (isGear(id)) {
    // remove `qty` bag (then storage) instances of this item — used only as a fallback
    const list = Object.values(p.gearItems).filter((g) => g.itemId === id && !Object.values(p.equipment).includes(g.uid));
    if (list.length < qty) return false;
    for (const g of list.slice(0, qty)) removeGear(p, g.uid);
    return true;
  }
  const have = p.inventory[id] ?? 0;
  const inHB = p.huntingBag?.[id] ?? 0; // v0.5.73: spend from the Hunting Bag too
  if (have + inHB < qty) return false;
  if (have < qty) {
    delete p.inventory[id];
    p.huntingBag![id] = inHB - (qty - have);
    if (p.huntingBag![id] <= 0) delete p.huntingBag![id];
    return true;
  }
  if (have === qty) delete p.inventory[id];
  else p.inventory[id] = have - qty;
  return true;
}
export function removeGear(p: PlayerData, uid: string): GearInstance | null {
  const g = p.gearItems[uid];
  if (!g) return null;
  for (const s of EQUIP_SLOTS) if (p.equipment[s] === uid) delete p.equipment[s];
  for (const slots of [p.bagSlots, p.storageSlots]) {
    const i = slots.indexOf(uid);
    if (i >= 0) slots[i] = null;
  }
  delete p.gearItems[uid];
  return g;
}
export function gearCount(p: PlayerData, itemId: string): number {
  return Object.values(p.gearItems).filter((g) => g.itemId === itemId).length;
}

// ───────────── v0.5.84 attribute gates (unlock_requirements) ─────────────
/** A level and/or one attribute a skill or passive needs. Points are the allocated ones, as in gear requirements. */
export interface Gate { level: number; stat: Stat | null; value: number }
interface GateRow { target_type: string; target_id: string; requirement_type: string; requirement_id: string | null; requirement_value: number }
const GATE_ROWS = tab<GateRow>('unlock_requirements');
/** The gate of a skill (`'skill'`) or Hunter passive (`'passive'`), or null when it has none. */
export function gateFor(type: 'skill' | 'passive', id: string): Gate | null {
  const rows = GATE_ROWS.filter((r) => r.target_type === type && r.target_id === id);
  let level = 1, stat: Stat | null = null, value = 0;
  for (const r of rows) {
    if (r.requirement_type === 'level') level = Number(r.requirement_value) || 1;
    if (r.requirement_type === 'stat' && STATS.includes(r.requirement_id as Stat)) { stat = r.requirement_id as Stat; value = Number(r.requirement_value) || 0; }
  }
  return level > 1 || stat ? { level, stat, value } : null;
}
export function gateLevelOk(p: PlayerData, g: Gate | null): boolean { return !g || p.level >= g.level; }
export function gateStatOk(p: PlayerData, g: Gate | null): boolean { return !g || !g.stat || (p.stats[g.stat] ?? 0) >= g.value; }
export function gateMet(p: PlayerData, g: Gate | null): boolean { return gateLevelOk(p, g) && gateStatOk(p, g); }
/** Short reason for an unmet gate ("Needs 15 SPI", "Needs level 10 and 15 INT"), or null when met. */
export function gateReason(p: PlayerData, g: Gate | null): string | null {
  if (!g || gateMet(p, g)) return null;
  const lv = !gateLevelOk(p, g) ? `level ${g.level}` : '', st = !gateStatOk(p, g) ? `${g.value} ${g.stat}` : '';
  return `Needs ${[lv, st].filter(Boolean).join(' and ')}`;
}

/** Gear requirement check (gear.required_stat / required_value; "any" = total points). */
export function canEquip(p: PlayerData, itemId: string): { ok: boolean; reason?: string } {
  const g = DB.gear[itemId];
  if (!g) return { ok: false, reason: 'Not equippable' };
  if (g.required_stat && g.required_value > 0) {
    const have = g.required_stat === 'any' ? STATS.reduce((a, s) => a + p.stats[s], 0) : p.stats[g.required_stat as Stat] ?? 0;
    if (have < g.required_value) return { ok: false, reason: `Needs ${g.required_value} ${g.required_stat}` };
  }
  return { ok: true };
}
/** Equip a gear instance (uid) from the bag or storage. */
export function equip(p: PlayerData, uid: string): string | null {
  const piece = inst(p, uid);
  if (!piece) {
    // leftover API: an item id — equip the first bag instance
    const found = Object.values(p.gearItems).find((g) => g.itemId === uid && g.container === 'bag' && !Object.values(p.equipment).includes(g.uid));
    if (found) return equip(p, found.uid);
    return 'Not in inventory';
  }
  const chk = canEquip(p, piece.itemId);
  if (!chk.ok) return chk.reason ?? 'Cannot equip';
  const slot = DB.gear[piece.itemId]?.slot as EquipSlot | undefined;
  if (!slot) return 'Cannot equip';
  const prev = p.equipment[slot];
  if (prev && prev !== uid) {
    const prevG = inst(p, prev);
    if (prevG) prevG.container = 'bag';
  }
  // pull out of storage into being worn
  for (const slots of [p.bagSlots, p.storageSlots]) {
    const i = slots.indexOf(uid);
    if (i >= 0) slots[i] = null;
  }
  p.equipment[slot] = uid;
  clampVitals(p);
  return null;
}
export function unequip(p: PlayerData, slot: EquipSlot): void {
  const uid = p.equipment[slot];
  if (!uid) return;
  delete p.equipment[slot];
  const g = inst(p, uid);
  if (g) g.container = 'bag';
  clampVitals(p);
}

export function clampVitals(p: PlayerData): void {
  p.hp = Math.min(p.hp, maxHp(p));
  p.mp = Math.min(p.mp, maxMp(p));
}

/** Adds XP; returns number of levels gained. Level-up: +5 points, full HP/MP (game_rules.level_up_rewards). */
export function gainXp(p: PlayerData, amount: number): number {
  p.xp += amount;
  let gained = 0;
  while (p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level++;
    p.unspent += f('player_points_per_level');
    gained++;
  }
  if (gained) { p.hp = maxHp(p); p.mp = maxMp(p); }
  return gained;
}

/** game_rules.death_penalty: lose 5% of XP progress (Lv 1-6); v0.5.70: from Lv 7, 5% of the level's XP threshold. Never below 0, no level loss. Returns XP lost. */
export function applyDeathPenalty(p: PlayerData): number {
  const lost = p.level >= 7 ? Math.min(p.xp, Math.floor(xpToNext(p.level) * 0.05)) : Math.floor(p.xp * 0.05);
  p.xp = Math.max(0, p.xp - lost);
  return lost;
}

export function spendPoint(p: PlayerData, s: Stat): void {
  if (p.unspent <= 0) return;
  p.unspent--;
  p.stats[s]++;
  if (s === 'STR') p.hp += f('hp_per_str');
  if (s === 'INT') p.mp += f('mp_per_int');
}

export function applyConsumable(p: PlayerData, eff: ConsumableEffect): void {
  if (eff.hp) p.hp = Math.min(maxHp(p), p.hp + eff.hp);
  if (eff.mp) p.mp = Math.min(maxMp(p), p.mp + eff.mp);
}

/** Accuracy = 10 + AGI × 1 + level × 0.5 + magic affixes. */
export function accuracy(p: PlayerData): number {
  return PLAYER_ACC.base + statOf(p, 'AGI') * PLAYER_ACC.perAgi + p.level * PLAYER_ACC.perLevel + affixBonus(p, 'acc');
}
/** Evasion = 8 + AGI × 0.8 + level × 0.5. */
export function evasion(p: PlayerData): number {
  return PLAYER_EVA.base + statOf(p, 'AGI') * PLAYER_EVA.perAgi + p.level * PLAYER_EVA.perLevel;
}

// ───────────── bag / storage slots (v0.1.2) ─────────────
export const BAG_SIZE = BAG_CAP; // v0.5.64: the grid is exactly the cap (was 24)
export const STORAGE_SIZE = 30;
export type Container = 'bag' | 'storage';

const counts = (p: PlayerData, c: Container) => (c === 'bag' ? p.inventory : p.storage);
const slotsOf = (p: PlayerData, c: Container) => (c === 'bag' ? p.bagSlots : p.storageSlots);

/** Make the slot layout match stackable counts and unequipped gear instances. */
export function layout(p: PlayerData, c: Container): (string | null)[] {
  const cnt = counts(p, c);
  const size = c === 'bag' ? BAG_SIZE : STORAGE_SIZE;
  const slots = slotsOf(p, c);
  const worn = new Set(Object.values(p.equipment).filter(Boolean) as string[]);
  const seenStack = new Set<string>();
  const seenGear = new Set<string>();
  for (let i = 0; i < slots.length; i++) {
    const ref = slots[i];
    if (!ref) continue;
    const g = p.gearItems[ref];
    if (g) {
      if (worn.has(ref) || g.container !== c || seenGear.has(ref)) slots[i] = null;
      else seenGear.add(ref);
    } else if ((cnt[ref] ?? 0) > 0 && !seenStack.has(ref)) {
      seenStack.add(ref);
    } else slots[i] = null;
  }
  const extraStacks = Object.keys(cnt).filter((id) => cnt[id] > 0 && !seenStack.has(id));
  const extraGear = Object.values(p.gearItems)
    .filter((g) => g.container === c && !worn.has(g.uid) && !seenGear.has(g.uid))
    .map((g) => g.uid);
  const extra = [...extraStacks, ...extraGear];
  const need = Math.max(size, slots.filter(Boolean).length + extra.length);
  while (slots.length < need) slots.push(null);
  // v0.5.69: pull items parked past the grid size into empty slots inside it, so the grid is exactly `size` unless truly over cap
  for (let i = size; i < slots.length; i++) {
    if (!slots[i]) continue;
    const j = slots.indexOf(null);
    if (j >= 0 && j < size) { slots[j] = slots[i]; slots[i] = null; }
  }
  // v0.5.64: drop empty trailing slots past the grid size (legacy over-cap items stay put)
  while (slots.length > size && slots[slots.length - 1] === null) slots.pop();
  for (const id of extra) {
    const i = slots.indexOf(null);
    if (i < 0) slots.push(id); else slots[i] = id;
  }
  return slots;
}

/** Move/swap within a container, or move a stack / gear instance between bag and storage. */
export function moveSlot(p: PlayerData, from: Container, fromIdx: number, to: Container, toIdx: number, qty?: number): boolean {
  const a = layout(p, from), b = layout(p, to);
  const ref = a[fromIdx];
  if (!ref) return false;
  if (ref === HB_ID && from !== to) return false; // v0.5.73: the Hunting Bag never goes to storage (a stored one would be granted again on load)
  const piece = p.gearItems[ref];
  if (piece) {
    if (from === to) {
      const other = a[toIdx];
      const og = other ? p.gearItems[other] : undefined;
      [a[fromIdx], a[toIdx]] = [other ?? null, ref];
      // containers stay the same
      void og;
      return true;
    }
    // moving a unique piece across: swap with target or land on empty
    let dest = toIdx;
    if (dest < 0 || (b[dest] && p.gearItems[b[dest]!])) {
      // swap with another gear, or find empty if dest is a stack we shouldn't overwrite blindly
    }
    if (dest < 0 || dest >= b.length) dest = b.indexOf(null);
    if (from === to) return true;
    const swapTarget = dest >= 0 && b[dest] ? p.gearItems[b[dest]!] : undefined;
    if (to === 'bag' && !swapTarget && bagUsed(p) >= BAG_CAP) return false; // v0.5.64: full bag takes no new slot
    const target = dest >= 0 ? b[dest] : null;
    const tg = target ? p.gearItems[target] : undefined;
    if (tg) {
      // swap two gear pieces
      a[fromIdx] = target;
      b[dest] = ref;
      tg.container = from;
      piece.container = to;
      return true;
    }
    if (target && !tg) {
      // dest is a stack: only legal if we can place the gear in an empty slot and leave the stack
      dest = b.indexOf(null);
      if (dest < 0) return false;
    }
    if (dest < 0) return false;
    a[fromIdx] = null;
    b[dest] = ref;
    piece.container = to;
    return true;
  }
  // stackable
  if (from === to) {
    [a[fromIdx], a[toIdx]] = [a[toIdx] ?? null, ref];
    return true;
  }
  const src = counts(p, from), dst = counts(p, to);
  const n = Math.min(qty ?? src[ref] ?? 0, src[ref] ?? 0);
  if (n <= 0) return false;
  const existing = b.indexOf(ref);
  if (existing < 0) {
    if (to === 'bag' && bagUsed(p) >= BAG_CAP) return false; // v0.5.64
    if (toIdx < 0 || b[toIdx]) toIdx = b.indexOf(null);
    if (toIdx < 0) return false;
    b[toIdx] = ref;
  }
  dst[ref] = (dst[ref] ?? 0) + n;
  src[ref] -= n;
  if (src[ref] <= 0) { delete src[ref]; a[fromIdx] = null; }
  return true;
}

/** Convert a pre-instance save (equipment and inventory held gear as item ids) to instances. */
export function migrateGear(p: PlayerData): void {
  p.gearItems ??= {};
  p.bagSlots ??= [];
  p.storageSlots ??= [];
  p.storage ??= {};
  const worn = p.equipment ?? {};
  for (const s of EQUIP_SLOTS) {
    const val = worn[s];
    if (!val) continue;
    if (p.gearItems[val]) continue;
    if (isGear(val)) {
      const g = makeGear(val, { mode: 'mid', magic: false });
      p.gearItems[g.uid] = g;
      if ((p.inventory[val] ?? 0) > 0) removeItem(p, val, 1);
      p.equipment[s] = g.uid;
    } else delete p.equipment[s];
  }
  for (const id of Object.keys(p.inventory)) {
    if (!isGear(id)) continue;
    const qty = p.inventory[id];
    delete p.inventory[id];
    for (let i = 0; i < qty; i++) addGear(p, makeGear(id, { mode: 'mid', magic: false }), 'bag');
  }
  for (const id of Object.keys(p.storage)) {
    if (!isGear(id)) continue;
    const qty = p.storage[id];
    delete p.storage[id];
    for (let i = 0; i < qty; i++) addGear(p, makeGear(id, { mode: 'mid', magic: false }), 'storage');
  }
  for (const slots of [p.bagSlots, p.storageSlots]) {
    for (let i = 0; i < slots.length; i++) {
      const ref = slots[i];
      if (ref && !p.gearItems[ref] && !p.inventory[ref] && !p.storage[ref]) slots[i] = null;
    }
  }
}
