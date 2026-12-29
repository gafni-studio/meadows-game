/**
 * Manual balance sim: Lv 10 builds, stat spreads and skills compared against each other, using the Hollow Stag as a
 * fixed yardstick.   Run:  npm run balance
 *
 * Goal: find imbalances BETWEEN builds, spreads and skills. It is not a Stag tuning tool; the Stag only sets the pace.
 * On demand only. Not part of `npm run verify`, not a vitest test (outside tests/, no *.test.ts name), not in CI.
 * Pure math on the real code: Player stats, Skills, Combat, combatFeel and data/*.json are imported; no formula is
 * reimplemented. No Phaser, no scene, no browser, no random sim. Expected values are exact quadratures: the real
 * `computeHit` / `incomingDamage` are called on a fixed grid of the hit-variance roll (and crit / no crit weighted by
 * crit chance), so every run prints the same numbers. Whole matrix runs in a few seconds.
 *
 * Scenario = build x attribute spread x buff combo x rotation. Add rows to the config arrays below to extend.
 * Timing follows WorldScene (issue #212): one shared action recovery (`swingReadyAt`): Power Strike = full attack
 * interval (`trySwing`), bolts 300 ms (`castBolt`), strikes 250 ms (`castStrike`), basics = the 3-hit chain recovery
 * (`chainRecoveryMs`); skill cooldowns = `Sk.cooldownFor` (x `TWO_HAND_CD_MUL`, Light Footed); buffs set no recovery.
 * Potions (issue #216): every fight gets DEWS.hp Meadow Dews + DEWS.mp Clear Dews, real values from `consumableEffect`
 * (data/items.json), shared `ASSUME.potionCooldownMs`, no action cost. HP Dew when the heal fits without waste and HP is
 * at or under half; MP Dew when MP is short of the next wanted skill. A type stops once it runs out.
 * Exposure (issue #216): melee takes every Stag swing, ranged only RANGED_HIT_FRACTION of them (kiting / distance).
 * Warrior = melee, Magician = ranged, Hybrid = by its last action: a bolt puts it at range, anything else (basics,
 * Power Strike, strikes such as Earthbreaker / Root Lash) puts it in melee, so its exposure is its ranged-action share.
 * Issue #240: a mixed build whose weapon is a wand or staff counts as a ranged caster: basics (wand shots) and Root Lash
 * keep it at range too; only Power Strike / Earthbreaker / Searing Slash / Soul Drain / Soul Crush put it in melee.
 * Rage (issue #240) adds its attack % to basics and melee skills only (Power Strike, Earthbreaker, Searing Slash).
 * Simplifications: the Stag trades blows in melee at one swing per STAG_SWING_MS and never leaves reach; incoming
 * damage is the expected value per swing (hit chance x (1 - dodge) x avg hit); no stagger, knockback or gear affixes; buffs are cast at t=0 and last the whole fight (Mana Shield is still a finite layer); Thorn Volley counts all
 * 3 thorns; burns are 35% of the hit over the burn time in 0.5 s ticks, a new burn replaces the old one (applyBurn);
 * Soul Drain heals 15% / restores 6% MP of its hit (siphon); impact delays are ignored.
 * Weapons (issue #220): the weapon is per build (a variant may override it). Default = the current tier (Sunstone Blade
 * for the Warrior, Briar Staff for the Magician, Magic Sword for the Hybrid); every summary and the Warrior-vs-Magician
 * comparison use it. The basic weapons (Wooden Sword / Oak Wand) are an optional section: BASIC_WEAPONS=1 npm run balance.
 * A variant whose weapon it cannot equip (min stat) is an error, not a warning.
 * Knife Warriors (issue #220): section 1g runs KNIFE_SPREADS x KNIFES (Bone Knife, Steel Dagger) next to the Sunstone
 * Warrior on the same spreads. They stay out of the Warrior medians so the build comparison stays about the Sunstone tier.
 * Weapon speed (issue #220, checked against WorldScene): P.attackIntervalMs = 830 ms x attackRateOf(weapon) / (1 + AGI x
 * 0.005) sets the basic chain and Power Strike only; bolts, strikes and buffs have fixed recoveries; two-handers also run
 * every skill cooldown x TWO_HAND_CD_MUL. The run prints this note with the real intervals.
 * Equal exposure (issue #218): every scenario also gets a survival run where all builds take every Stag swing
 * (fraction 1.0, same 50% dodge), with and without Dews, so toughness compares without the ranged discount (section 1f).
 * v0.5.84 passives and gates (issue #226): the real helpers. Pa.meleeAttack (basics + Power Strike / Earthbreaker /
 * Searing Slash), Sk.skillDamagePct (Elementalist, Nature's Blessing, Spirit Flow damage, gear), Sk.cooldownFor (two-hander,
 * Light Footed), Sk.spiritFlow (regen). The sim Hero has the Hunter tree open. A build only gets the skills, buffs and
 * passives whose gates it meets, including the gates of every prerequisite up the tree (`usable`); every passive it
 * qualifies for is trained to RANK_CAP. Scenarios with a gated-out skill or buff are skipped.
 * v0.5.90 (issue #251): Searing Slash (id flame_cleave) is single-target (not in the farm AoE lists); Soul Crush 221% +8.5% a
 * rank, 2.88 s; Spirit Attack = attack x0.6 + SPI. All read from the game (DB, Sk.damageMul, Sk.cooldownFor, P.spiritAttack).
 * Sweep (issue #226): SWEEP=1 npm run balance runs scripts/balance-sweep.ts instead of the report (see there).
 * Farm (issue #242): FARM=1 (with or without SWEEP=1) also clears Pilgrim's Road, Cairn Ridge and Weeping Grotto (#253) with the same
 * builds (scripts/balance-farm.ts); ZONE=<area id> runs one zone. `actions` takes the target monster for it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

// ───────────────────────────── CONFIG: extend these arrays ─────────────────────────────
const LEVEL = Number(process.env.LEVEL ?? 10); // v0.5.100: LEVEL=13 BOSS=elder_cairn npm run balance (Windcrest Ruins)
/** Every skill and passive trained to this rank (issue #226: RANK=5 npm run balance / SWEEP=1 RANK=5 npm run balance). */
const RANK_CAP = Number(process.env.RANK ?? 2);
const BOSS_ID = process.env.BOSS ?? 'hollow_stag';
const HP_CASES = [{ name: 'normal', mul: 1 }, { name: 'half', mul: 0.5 }]; // 0.5 = Quests.STAG_QUEST_HP_MUL
const GRID = 48; // quadrature points over the hit-variance roll
const STAG_SWING_MS = 1500; // sweep wind-up ~650 ms + rest 700-1100 ms (HollowStag.ts)
const DODGE_PCT = 50; // issue #212: share of the Stag's landed hits the Hero dodges (on top of the evasion roll)
const DEWS = { hp: 15, mp: 15, hpBelowPct: 50 }; // issue #216: Dews per fight (Meadow Dew = HP, Clear Dew = MP); HP Dew at or under this % HP
/** issue #216: share of the Stag's swings a ranged build is exposed to (melee = 1). Override: RANGED_HIT_FRACTION=0.5 npm run balance */
const RANGED_HIT_FRACTION = Number(process.env.RANGED_HIT_FRACTION ?? 0.4);
const FRACTION_SWEEP = [0.25, 0.4, 0.6, 1]; // Warrior-vs-Magician survival at other settings
const MAX_FIGHT_S = 600;
const SURVIVE_CAP_S = 300; // survival runs (Stag never dies) stop here: ">300" = still alive at the cap
const OUTLIER_PCT = 20; // flag anything this far (%) from its peers' median
const CSV_PATH = 'balance-out/scenarios.csv'; // gitignored

const WARRIOR_SKILLS = ['power_strike', 'earthbreaker', 'flame_cleave', 'soul_drain', 'soul_crush', 'rage', 'dig_in'];
const MAGE_SKILLS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark', 'root_lash', 'mana_shield', 'spirit_flow'];
const ALL_SKILLS = [...WARRIOR_SKILLS, ...MAGE_SKILLS];
const BOLTS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark']; // castBolt
/** Skills that scale off Magic Attack. v0.5.83: Root Lash too (a strike, not a bolt). */
const MAGIC_SKILLS = [...BOLTS, 'root_lash'];
const SPIRIT_SKILLS = ['soul_drain', 'soul_crush'];
/** issue #226: melee hits read Pa.meleeAttack (+ Spot Weakness / Hunter's Spirit): basics, Power Strike, Earthbreaker, Searing Slash (id flame_cleave). */
const MELEE_SKILLS = ['power_strike', 'earthbreaker', 'flame_cleave'];
/** issue #226 (v0.5.84): always-on path passives (skills) and the Hunter passives the sim models. */
const PATH_PASSIVES = ['elementalist', 'natures_blessing'];
const HUNTER_PASSIVES = ['light_footed', 'spot_weakness', 'hunters_spirit'];
const NEW_PASSIVES = [...HUNTER_PASSIVES, ...PATH_PASSIVES];
const BUFFS = ['rage', 'dig_in', 'mana_shield', 'spirit_flow'];
const BURNS = ['fire_bolt', 'flame_cleave'];

/** Damage skills to spam one at a time (any build may use any of them; basic attack fills when it is not ready). */
const SPAM = ['power_strike', 'earthbreaker', 'flame_cleave', 'soul_drain', 'soul_crush', 'magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark', 'root_lash'];
/** Mixed rotations, highest priority first. */
const MIXES: { name: string; order: string[] }[] = [
  { name: 'mix earthbreaker>power_strike', order: ['earthbreaker', 'power_strike'] },
  { name: 'mix flame_cleave>power_strike', order: ['flame_cleave', 'power_strike'] },
  { name: 'mix flame_cleave>earthbreaker>power_strike', order: ['flame_cleave', 'earthbreaker', 'power_strike'] },
  { name: 'mix flame_cleave>earthbreaker', order: ['flame_cleave', 'earthbreaker'] },
  { name: 'mix soul_crush>soul_drain>power_strike', order: ['soul_crush', 'soul_drain', 'power_strike'] },
  { name: 'mix chain_spark>fire_bolt>magic_bolt', order: ['chain_spark', 'fire_bolt', 'magic_bolt'] },
  { name: 'mix thorn_volley>fire_bolt>magic_bolt', order: ['thorn_volley', 'fire_bolt', 'magic_bolt'] },
  { name: 'mix earthbreaker>fire_bolt>power_strike', order: ['earthbreaker', 'fire_bolt', 'power_strike'] },
  { name: 'mix flame_cleave>chain_spark>magic_bolt', order: ['flame_cleave', 'chain_spark', 'magic_bolt'] },
  { name: 'mix soul_crush>chain_spark>power_strike', order: ['soul_crush', 'chain_spark', 'power_strike'] },
  { name: 'basic only', order: [] },
];
/** Buff combos; a build only runs the combos made of buffs in its `buffs` list. */
const BUFF_COMBOS: string[][] = [
  [], ['rage'], ['dig_in'], ['mana_shield'], ['spirit_flow'],
  ['rage', 'dig_in'], ['rage', 'spirit_flow'], ['rage', 'mana_shield'], ['dig_in', 'mana_shield'], ['mana_shield', 'spirit_flow'], ['dig_in', 'spirit_flow'],
  ['rage', 'dig_in', 'spirit_flow'], ['rage', 'dig_in', 'mana_shield'], ['rage', 'dig_in', 'mana_shield', 'spirit_flow'],
];

type StatKey = 'STR' | 'INT' | 'AGI' | 'SPI';
/** `weapon` overrides the build's weapon for this spread. */
interface Variant { name: string; kind: 'all-in' | 'balanced' | 'defensive'; stats: Partial<Record<StatKey, number>>; weapon?: string }
/**
 * `path` = the skills this build is meant to use; section 3 compares skills only within it.
 * issue #220: `weapon` = the default (current-tier) weapon, `basicWeapon` = the basic-tier weapon of the optional
 * BASIC_WEAPONS section, `armor` = the other five slots (unchanged between the two).
 */
interface Build { name: string; stance: Stance; buffs: string[]; path: string[]; weapon: string; basicWeapon: string; armor: string[]; variants: Variant[] }
/** issue #216: melee = every swing, ranged = RANGED_HIT_FRACTION, mixed = per action (bolt = ranged, else melee). */
type Stance = 'melee' | 'ranged' | 'mixed';
// Stat points at Lv 10 = player_points_per_level x level (30). Each variant must spend them all (checked below).
const BUILDS: Build[] = [
  { name: 'Warrior', stance: 'melee', buffs: ['rage', 'dig_in'], path: WARRIOR_SKILLS,
    weapon: 'sunstone_blade', basicWeapon: 'wooden_sword',
    armor: ['hide_cap', 'sunstone_vest', 'hide_pants', 'hide_gloves', 'hide_boots'],
    variants: [
      { name: 'STR 30', kind: 'all-in', stats: { STR: 30 } },
      { name: 'STR 22 / SPI 8', kind: 'balanced', stats: { STR: 22, SPI: 8 } },
      { name: 'STR 18 / AGI 12', kind: 'defensive', stats: { STR: 18, AGI: 12 } },
      { name: 'STR 15 / AGI 10 / SPI 5', kind: 'defensive', stats: { STR: 15, AGI: 10, SPI: 5 } },
      // issue #218: AGI-heavy spreads; STR stays >= the Sunstone Blade's STR 9
      { name: 'STR 15 / AGI 15', kind: 'defensive', stats: { STR: 15, AGI: 15 } },
      { name: 'STR 12 / AGI 18', kind: 'defensive', stats: { STR: 12, AGI: 18 } },
    ] },
  { name: 'Magician', stance: 'ranged', buffs: ['mana_shield', 'spirit_flow'], path: MAGE_SKILLS,
    weapon: 'briar_staff', basicWeapon: 'oak_wand',
    armor: ['linen_cap', 'linen_vest', 'linen_pants', 'linen_gloves', 'linen_boots'],
    variants: [
      { name: 'INT 30', kind: 'all-in', stats: { INT: 30 } },
      { name: 'INT 20 / SPI 10', kind: 'balanced', stats: { INT: 20, SPI: 10 } },
      { name: 'INT 15 / STR 10 / SPI 5', kind: 'defensive', stats: { INT: 15, STR: 10, SPI: 5 } },
      { name: 'INT 15 / STR 10 / AGI 5', kind: 'defensive', stats: { INT: 15, STR: 10, AGI: 5 } },
    ] },
  { name: 'Hybrid', stance: 'mixed', buffs: ['rage', 'dig_in', 'mana_shield', 'spirit_flow'], path: ALL_SKILLS,
    weapon: 'magic_sword', basicWeapon: 'wooden_sword',
    armor: ['hide_cap', 'sunstone_vest', 'linen_pants', 'hide_gloves', 'linen_boots'],
    variants: [
      { name: 'STR 20 / INT 10', kind: 'all-in', stats: { STR: 20, INT: 10 } },
      { name: 'STR 15 / INT 15', kind: 'balanced', stats: { STR: 15, INT: 15 } },
      { name: 'STR 12 / INT 12 / SPI 6', kind: 'balanced', stats: { STR: 12, INT: 12, SPI: 6 } },
      { name: 'STR 10 / INT 10 / AGI 5 / SPI 5', kind: 'defensive', stats: { STR: 10, INT: 10, AGI: 5, SPI: 5 } },
      { name: 'INT 20 / STR 10', kind: 'all-in', stats: { INT: 20, STR: 10 } },
    ] },
];
/** issue #218: other Warrior blades, replayed in section 1e next to the Sunstone Blade for scale. */
const WARRIOR_REF_WEAPONS = ['greatsword', 'staghorn_blade', 'steel_sword'];
/** issue #220: knife Warriors (section 1g), every knife on every spread; each spread meets the knives' AGI and keeps STR. */
const KNIFES = ['bone_knife', 'steel_dagger'];
const KNIFE_SPREADS: Variant[] = [
  { name: 'STR 20 / AGI 10', kind: 'balanced', stats: { STR: 20, AGI: 10 } },
  { name: 'STR 15 / AGI 15', kind: 'defensive', stats: { STR: 15, AGI: 15 } },
  { name: 'STR 12 / AGI 18', kind: 'defensive', stats: { STR: 12, AGI: 18 } },
];
/** issue #220: the basic-weapon section is optional (BASIC_WEAPONS=1 npm run balance); it never drives a summary. */
const BASIC_WEAPONS = process.env.BASIC_WEAPONS === '1';
// ───────────────────────────────────────────────────────────────────────────────────────
const T0 = Date.now();

// Player.ts -> Save needs localStorage; stub it before the game modules load (dynamic imports below).
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); },
  clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
} as Storage;

const { DB, f, consumableEffect } = await import('../src/data/db');
const P = await import('../src/systems/Player');
const Sk = await import('../src/systems/Skills');
const Pa = await import('../src/systems/Passives');
const C = await import('../src/systems/Combat');
const { makeGear } = await import('../src/systems/Gear');
const { ASSUME, HIT, HIT_MONSTER, MONSTER_FEEL, MONSTER_SCALE, SKILL_SCHOOL, AFFINITY, BOLT } = await import('../src/data/assumptions');
const { isTwoHanded, TWO_HAND_CD_MUL, attackRateOf, weaponClassOf } = await import('../src/systems/weaponClass');
const { nextChainStep, chainRecoveryMs, COMBAT } = await import('../src/systems/combatFeel');
const { holdUntil } = await import('./balance-farm');
type PlayerData = import('../src/systems/Player').PlayerData;
type EquipSlot = import('../src/systems/Player').EquipSlot;

// WorldScene recoveries (swingReadyAt = now + ...): castBolt 300 ms, castStrike 250 ms. Power Strike / basics: below.
const BOLT_RECOVERY_MS = 300;
const STRIKE_RECOVERY_MS = 250;
const POTION_CD_MS = ASSUME.potionCooldownMs;
const DEW = { hp: consumableEffect('meadow_dew').hp ?? 0, mp: consumableEffect('clear_dew').mp ?? 0 }; // 40 HP / 30 MP
if (!DEW.hp || !DEW.mp) throw new Error(`Dew values not parsed from data/items.json: ${JSON.stringify(DEW)}`);
if (!(RANGED_HIT_FRACTION >= 0 && RANGED_HIT_FRACTION <= 1)) throw new Error(`RANGED_HIT_FRACTION must be 0..1, got ${process.env.RANGED_HIT_FRACTION}`);

const stag = DB.monsters[BOSS_ID];
const feel = MONSTER_FEEL[BOSS_ID];
const stagEva = feel.eva * MONSTER_SCALE.evaBaseMul + stag.level * MONSTER_SCALE.evaPerLevel;
const stagAcc = feel.acc + stag.level * MONSTER_SCALE.accPerLevel;

/**
 * Exact expectation of `fn` over the grid. The real functions draw Math.random; we feed them grid points
 * (roll = midpoint i, crit draw forced to "no crit" or "crit") and weight by crit chance.
 */
function quad(fn: () => number, critPct = 0, drawsBeforeCrit = 1): number {
  const orig = Math.random;
  try {
    let total = 0;
    for (const crit of critPct > 0 ? [false, true] : [false]) {
      const w = crit ? critPct / 100 : 1 - critPct / 100;
      let s = 0;
      for (let i = 0; i < GRID; i++) {
        let n = 0;
        Math.random = () => (n++ < drawsBeforeCrit ? (i + 0.5) / GRID : crit ? 0 : 0.999999);
        s += fn();
      }
      total += (w * s) / GRID;
    }
    return total;
  } finally { Math.random = orig; }
}

const weaponOf = (b: Build, v: Variant) => v.weapon ?? b.weapon;
/** actions() cache key: build, spread and weapon (the same spread runs with more than one weapon). */
const keyOf = (b: Build, v: Variant, weapon = weaponOf(b, v)) => `${b.name}|${v.name}|${weapon}`;
/**
 * issue #226: may this player use a skill, buff or passive? Its own gate (level + allocated points) and, for path
 * skills, the gate of every prerequisite up the tree (prev_skill_id). The Hunter passives have no tree prerequisite.
 */
function usable(p: PlayerData, id: string): boolean {
  if (HUNTER_PASSIVES.includes(id)) return P.gateMet(p, Pa.gateOf(id));
  for (let s = Sk.skill(id); s; s = Sk.prevOf(s)) if (!Sk.gateOk(p, s.id)) return false;
  return true;
}
/** Stats, gear, then every skill and passive the player qualifies for at `rank` (the rest stay at 0, as unlearned). */
function equipPlayer(stats: Partial<Record<StatKey, number>>, gear: string[], rank = RANK_CAP): PlayerData {
  const p = P.newPlayer();
  p.level = LEVEL;
  p.equipment = {}; p.gearItems = {};
  for (const k of ['STR', 'INT', 'AGI', 'SPI'] as const) p.stats[k] = stats[k] ?? 0;
  for (const id of gear) {
    const g = makeGear(id, { mode: 'mid', magic: false });
    p.gearItems[g.uid] = g;
    p.equipment[DB.gear[id].slot as EquipSlot] = g.uid;
  }
  p.passiveUnlock = { hunting: true }; // issue #226: the Hunter tree is open, or its passives silently do nothing
  p.skillRanks = {}; p.passiveRanks = {};
  for (const id of [...ALL_SKILLS, ...PATH_PASSIVES]) if (usable(p, id)) p.skillRanks[id] = rank;
  for (const id of HUNTER_PASSIVES) if (usable(p, id)) p.passiveRanks[id] = rank;
  p.hp = P.maxHp(p); p.mp = P.maxMp(p);
  return p;
}
function makePlayer(b: Build, v: Variant, weapon = weaponOf(b, v)): PlayerData {
  return equipPlayer(v.stats, [weapon, ...b.armor]);
}
/** issue #226: a rotation + buff set is allowed only when every skill and buff in it is usable. */
const allowed = (p: PlayerData, order: string[], buffs: string[]) => [...order, ...buffs].every((id) => usable(p, id));
/** Passives (path + Hunter) active on this player. */
const passivesOf = (p: PlayerData) => NEW_PASSIVES.filter((id) => (HUNTER_PASSIVES.includes(id) ? Pa.activeRank(p, id) : Sk.activeRank(p, id)) > 0);

// ── incoming: what the Stag does to the player ──
interface Inc { avg: number; hitPct: number; perSwing: number; shield: number; hits: number; noPotS: number }
function incoming(p: PlayerData, buffs: string[]): Inc {
  // v0.5.75: Rage and Dig In are shares of defense, added together (WorldScene.monsterSwings)
  const defMul = 1 + (buffs.includes('dig_in') ? Sk.digInNumbers(p).defPct : 0) / 100 - (buffs.includes('rage') ? Sk.rageNumbers(p).defPct : 0) / 100;
  const def = C.levelDefense(Math.max(0, P.defense(p) * defMul), stag.level, p.level);
  const avg = quad(() => C.incomingDamage(C.rollMonsterAttack(stag.attack, stag.attack_min, stag.attack_max), def, 0, stag.level, p.level), 0, 1);
  const hitPct = C.hitChance(stagAcc, P.evasion(p), stag.level, p.level, HIT_MONSTER);
  const perSwing = avg * (hitPct / 100) * (1 - DODGE_PCT / 100);
  // v0.5.75: Mana Shield is a finite layer on top of HP (absorbs first)
  const shield = buffs.includes('mana_shield') ? Sk.manaShieldAmount(p) : 0;
  const hits = (P.maxHp(p) + shield) / avg; // landed (undodged) hits the Hero survives
  return { avg, hitPct, perSwing, shield, hits, noPotS: ((P.maxHp(p) + shield) / perSwing) * (STAG_SWING_MS / 1000) };
}

// ── outgoing: expected damage of one action on the Stag ──
type Kind = 'basic' | 'swing' | 'bolt' | 'strike';
/** `rageDmg` = the part of `dmg` that Rage adds (same hit with and without Rage's attack bonus). */
/** issue #242: `n` = projectiles per cast (Thorn Volley 3, `dmg` is all of them); `jumps` = Chain Spark's expected jump hits (falloff). */
interface Act { id: string; kind: Kind; mp: number; cdMs: number; dmg: number; rageDmg: number; burnS: number; mpBack: number; hpBack: number; n: number; jumps: number[] }
const actCache = new Map<string, { acts: Act[]; intervalMs: number }>();
/** issue #226: the cache key also carries every rank (a sweep turns single passives off to measure them). */
const rankSig = (p: PlayerData) => JSON.stringify([p.skillRanks, p.passiveRanks]);
/** issue #242: `target` = the monster the hits land on (default the Stag; the farm benchmark passes each zone mob). */
function actions(p: PlayerData, rage: boolean, flow: boolean, key: string, target = BOSS_ID) {
  const ck = key + (rage ? '+r' : '') + (flow ? '+f' : '') + rankSig(p) + (target === BOSS_ID ? '' : `@${target}`);
  const hit = actCache.get(ck);
  if (hit) return hit;
  const rageAtk = (base: number) => (rage ? Math.round((base * Sk.rageNumbers(p).atkPct) / 100) : 0); // v0.5.75: % of base attack
  const mob = DB.monsters[target], mobFeel = MONSTER_FEEL[target] ?? MONSTER_FEEL.default;
  const mobEva = target === BOSS_ID ? stagEva : mobFeel.eva * MONSTER_SCALE.evaBaseMul + mob.level * MONSTER_SCALE.evaPerLevel;
  const hitP = C.hitChance(P.accuracy(p), mobEva, p.level, mob.level, HIT) / 100;
  const crit = P.critChance(p);
  // v0.5.84 (issue #226): skill hits get Sk.skillDamagePct (gear, path passives, Spirit Flow); basics and Power Strike
  // (trySwing) get none, as in WorldScene.
  const per = (atk: number, mul: number, id: string | undefined, withRage = rage) => {
    const aff = C.affinityOf(target, (id ? SKILL_SCHOOL[id] : undefined) as never);
    const bonus = 1 + (id && id !== 'power_strike' ? Sk.skillDamagePct(p, id, flow) : 0) / 100;
    return hitP * quad(() => {
      // issue #245: quad() forces the crit draw (0 = crit, 0.999999 = no crit) and weights the two by `crit`; a chance
      // strictly between the forced values lets that draw decide (chance 0 never crit, so crits were missing).
      let d = C.computeHit(atk + (withRage ? rageAtk(atk) : 0), mul, mob.defense, 50, 0, p.level, mob.level).dmg;
      if (aff === 'weak') d = C.weakDamage(d);
      if (aff === 'immune') d = 0;
      return Math.round(d * bonus);
    }, crit, 1);
  };
  const melee = Pa.meleeAttack(p); // v0.5.84: + Spot Weakness / Hunter's Spirit
  const basicDmg = per(melee, 1, undefined);
  const acts: Act[] = [{ id: 'basic', kind: 'basic', mp: 0, cdMs: 0, dmg: basicDmg, rageDmg: rage ? basicDmg - per(melee, 1, undefined, false) : 0, burnS: 0, mpBack: 0, hpBack: 0, n: 1, jumps: [] }];
  for (const id of Object.keys(p.skillRanks)) {
    const s = Sk.skill(id);
    if (!s || !s.damage_multiplier || !Sk.isActive(p, id)) continue;
    const atk = SPIRIT_SKILLS.includes(id) ? P.spiritAttack(p) : MAGIC_SKILLS.includes(id) ? P.magicAttack(p) : MELEE_SKILLS.includes(id) ? melee : P.attack(p);
    const n = id === 'thorn_volley' ? 3 : 1;
    const rk = Sk.activeRank(p, id);
    const withRage = rage && MELEE_SKILLS.includes(id); // issue #240: Rage boosts basics + melee skills only, not spells / Spirit skills
    const dmg = per(atk, Sk.damageMul(id, rk), id, withRage) * n;
    const rageDmg = withRage ? dmg - per(atk, Sk.damageMul(id, rk), id, false) * n : 0;
    const kind: Kind = id === 'power_strike' ? 'swing' : BOLTS.includes(id) ? 'bolt' : 'strike';
    acts.push({ id, kind, mp: s.mp_cost, cdMs: Sk.cooldownFor(p, id), // v0.5.84: two-hander and Light Footed
      dmg, rageDmg, burnS: BURNS.includes(id) ? (s.duration_s ?? 3) : 0,
      mpBack: id === 'soul_drain' ? dmg * 0.06 : 0, hpBack: id === 'soul_drain' ? dmg * 0.15 : 0, n,
      // issue #242: Chain Spark jumps only after a landed hit, each BOLT.chainFalloff weaker (WorldScene.chainJump)
      jumps: id === 'chain_spark' ? Array.from({ length: BOLT.chainJumps }, (_, k) => hitP * per(atk, Sk.damageMul(id, rk) * BOLT.chainFalloff ** (k + 1), id, false)) : [] });
  }
  const out = { acts, intervalMs: P.attackIntervalMs(p) };
  actCache.set(ck, out);
  return out;
}

interface Fight {
  ttk: number; deathS: number; hpPots: number; mpPots: number; dmgBy: Record<string, number>; rageBy: Record<string, number>; casts: Record<string, number>;
  /** issue #216: mean exposure over the Stag's swings (1 = melee, RANGED_HIT_FRACTION = ranged) */
  exposure: number;
}
interface FightOpt { stance: Stance; dews?: { hp: number; mp: number }; fraction?: number }
/**
 * Event-driven fight (jumps from event to event: action ready, Stag swing, burn tick, potion ready).
 * `bossHp` = Infinity runs a survival test (stops at death or SURVIVE_CAP_S). The kill runs keep going past a death so
 * every scenario still gets a kill time for comparison; `deathS` says whether the Hero would have lived to see it.
 * Dews are limited (`opt.dews`, default DEWS); `opt.fraction` overrides RANGED_HIT_FRACTION (the sweep).
 */
function fight(p: PlayerData, key: string, buffs: string[], order: string[], bossHp: number, inc: Inc, opt: FightOpt): Fight {
  const { acts, intervalMs } = actions(p, buffs.includes('rage'), buffs.includes('spirit_flow'), key);
  const byId = new Map(acts.map((a) => [a.id, a]));
  const prio = order.map((id) => byId.get(id)).filter((a): a is Act => !!a);
  const basic = byId.get('basic')!;
  const regen = (P.mpRegenPerSec(p) * (buffs.includes('spirit_flow') ? Sk.spiritFlow(Sk.activeRank(p, 'spirit_flow')).regenMul : 1)) / 1000; // per ms
  const maxMp = P.maxMp(p), maxHp = P.maxHp(p);
  const frac = opt.fraction ?? RANGED_HIT_FRACTION;
  const res: Fight = { ttk: Infinity, deathS: Infinity, hpPots: 0, mpPots: 0, dmgBy: {}, rageBy: {}, casts: {}, exposure: NaN };
  let mp = maxMp - buffs.reduce((a, id) => a + (Sk.skill(id)?.mp_cost ?? 0), 0); // buffs at t=0, no recovery (useSkill)
  if (mp < 0) return res;
  let hp = maxHp, shield = inc.shield, left = bossHp;
  let hpDews = (opt.dews ?? DEWS).hp, mpDews = (opt.dews ?? DEWS).mp;
  // Mixed: the Hybrid opens in melee (buffs are cast in reach); each action then sets where it stands.
  // issue #240: a mixed build holding a wand or staff is a ranged caster: it opens at range and its basics (wand shots)
  // and Root Lash (a ranged nature cast) keep it there; only melee skills / Spirit strikes pull it into reach.
  const wc = weaponClassOf(p.equipment.weapon ? P.inst(p, p.equipment.weapon)?.itemId : undefined);
  const caster = opt.stance === 'mixed' && (wc === 'wand' || wc === 'staff');
  let ranged = opt.stance === 'ranged' || caster;
  let swings = 0, exposed = 0;
  let t = 0, nextAct = 0, nextStag = STAG_SWING_MS, potReady = 0, chainStep = -1, lastBasic = -1e9;
  let burn: { id: string; perTick: number; ragePerTick: number; next: number; until: number } | null = null;
  const ready = new Map<string, number>();
  const capMs = (Number.isFinite(bossHp) ? MAX_FIGHT_S : SURVIVE_CAP_S) * 1000;
  const dead = () => Number.isFinite(res.deathS);
  let dealt = 0; // issue #245: for holdUntil's rate (left is Infinity in survival runs)
  const add = (id: string, d: number, rageD: number) => {
    left -= d; dealt += d; res.dmgBy[id] = (res.dmgBy[id] ?? 0) + d;
    if (rageD) res.rageBy[id] = (res.rageBy[id] ?? 0) + rageD;
  };
  // The skill the rotation wants next: the first ready one, else the one that comes off cooldown first.
  const wanted = (): Act | undefined => prio.find((a) => (ready.get(a.id) ?? 0) <= t)
    ?? [...prio].sort((a, b) => (ready.get(a.id) ?? 0) - (ready.get(b.id) ?? 0))[0];
  // HP Dew: the whole heal fits (no waste) and HP is at or under half, so a fight that ends early keeps its Dews.
  const hpLow = () => hpDews > 0 && !dead() && hp <= Math.min(maxHp - DEW.hp, (maxHp * DEWS.hpBelowPct) / 100);
  const mpShort = () => { if (mpDews <= 0) return false; const w = wanted(); return !!w && mp < w.mp && mp < maxMp; };
  while (left > 0 && t < capMs) {
    const tPot = hpLow() || mpShort() ? Math.max(potReady, t) : Infinity;
    const tBurn = burn && burn.next <= burn.until ? burn.next : Infinity;
    const tn = Math.min(nextAct, nextStag, tBurn, tPot);
    mp = Math.min(maxMp, mp + regen * (tn - t));
    t = tn;
    if (t >= nextStag) {
      nextStag += STAG_SWING_MS;
      const ex = ranged ? frac : 1;
      swings++; exposed += ex;
      let d = inc.perSwing * ex;
      const ab = Math.min(shield, d); shield -= ab; d -= ab;
      hp -= d;
      if (hp <= 0 && !dead()) { res.deathS = t / 1000; if (!Number.isFinite(bossHp)) break; }
    }
    if (burn && tBurn <= t) { add(burn.id, burn.perTick, burn.ragePerTick); burn.next += 500; }
    if (potReady <= t) { // potions take no action; HP first
      if (hpLow()) { hp = Math.min(maxHp, hp + DEW.hp); hpDews--; res.hpPots++; potReady = t + POTION_CD_MS; }
      else if (mpShort()) { mp = Math.min(maxMp, mp + DEW.mp); mpDews--; res.mpPots++; potReady = t + POTION_CD_MS; }
    }
    if (nextAct <= t && left > 0) {
      const a = prio.find((x) => (ready.get(x.id) ?? 0) <= t && mp >= x.mp) ?? basic;
      // issue #245: no forced basic filler; wait for the next skill when that beats swinging (holdUntil)
      const hold = a !== basic ? undefined : holdUntil({ t, mp, maxMp, regenMs: regen, skills: prio, readyAt: (id) => ready.get(id) ?? 0,
        basicDmg: basic.dmg, basicRecMs: chainRecoveryMs(nextChainStep(chainStep, t - lastBasic, intervalMs), intervalMs),
        rate: t > 0 ? dealt / t : 0, potAt: () => (mpShort() ? potReady : undefined) });
      if (hold !== undefined) { nextAct = hold; continue; }
      mp -= a.mp;
      add(a.id, a.dmg, a.rageDmg);
      res.casts[a.id] = (res.casts[a.id] ?? 0) + 1;
      if (opt.stance === 'mixed') ranged = a.kind === 'bolt' || (caster && (a.kind === 'basic' || a.id === 'root_lash'));
      if (a.burnS) {
        const ticks = Math.max(1, Math.round(a.burnS / 0.5));
        burn = { id: a.id, perTick: (a.dmg * 0.35) / ticks, ragePerTick: (a.rageDmg * 0.35) / ticks, next: t + 500, until: t + a.burnS * 1000 };
      }
      mp = Math.min(maxMp, mp + a.mpBack);
      if (!dead()) hp = Math.min(maxHp, hp + a.hpBack);
      ready.set(a.id, t + a.cdMs);
      let rec: number;
      if (a.kind === 'basic') { chainStep = nextChainStep(chainStep, t - lastBasic, intervalMs); lastBasic = t; rec = chainRecoveryMs(chainStep, intervalMs); }
      else rec = a.kind === 'swing' ? intervalMs : a.kind === 'bolt' ? BOLT_RECOVERY_MS : STRIKE_RECOVERY_MS;
      nextAct = t + rec;
    }
  }
  if (left <= 0) res.ttk = t / 1000;
  res.exposure = swings ? exposed / swings : opt.stance === 'ranged' ? frac : 1;
  return res;
}

// ── scenario matrix ──
interface Row {
  build: string; spread: string; kind: string; weapon: string; buffs: string[]; rotation: string; order: string[];
  hp: number; mp: number; def: number; hitsSurvived: number; exposure: number; takenPerS: number;
  /** time to die vs an unkillable Stag: with the Dews (Infinity = alive at SURVIVE_CAP_S), and with none */
  surviveS: number; surviveNoPotS: number; surviveHpPots: number; surviveMpPots: number;
  /** issue #218: the same survival runs at equal exposure (every swing, fraction 1.0) */
  surviveEqS: number; surviveEqNoPotS: number;
  ttkNormal: number; ttkHalf: number; deathS: number; hpPots: number; mpPots: number; dmgBy: Record<string, number>; rageBy: Record<string, number>; casts: Record<string, number>;
}
const pts = f('player_points_per_level') * LEVEL;
const rotations = [...SPAM.map((id) => ({ name: `spam ${id}`, order: [id] })), ...MIXES];
const combosOf = (b: Build) => BUFF_COMBOS.filter((c) => c.every((x) => b.buffs.includes(x)));
function scenario(b: Build, v: Variant, weapon: string, p: PlayerData, key: string, buffs: string[], r: { name: string; order: string[] }): Row {
  const inc = incoming(p, buffs);
  const opt: FightOpt = { stance: b.stance };
  const [n, h] = HP_CASES.map((c) => fight(p, key, buffs, r.order, stag.hp * c.mul, inc, opt));
  const s = fight(p, key, buffs, r.order, Infinity, inc, opt);
  const s0 = fight(p, key, buffs, r.order, Infinity, inc, { ...opt, dews: { hp: 0, mp: 0 } });
  const e = fight(p, key, buffs, r.order, Infinity, inc, { ...opt, fraction: 1 });
  const e0 = fight(p, key, buffs, r.order, Infinity, inc, { ...opt, fraction: 1, dews: { hp: 0, mp: 0 } });
  return { build: b.name, spread: v.name, kind: v.kind, weapon, buffs, rotation: r.name, order: r.order, hp: P.maxHp(p), mp: P.maxMp(p), def: P.defense(p),
    hitsSurvived: inc.hits, exposure: n.exposure, takenPerS: (inc.perSwing * n.exposure * 1000) / STAG_SWING_MS,
    surviveS: s.deathS, surviveNoPotS: s0.deathS, surviveHpPots: s.hpPots, surviveMpPots: s.mpPots, surviveEqS: e.deathS, surviveEqNoPotS: e0.deathS,
    ttkNormal: n.ttk, ttkHalf: h.ttk, deathS: n.deathS, hpPots: n.hpPots, mpPots: n.mpPots, dmgBy: n.dmgBy, rageBy: n.rageBy, casts: n.casts };
}
/** Every buff combo x rotation for one spread + weapon. issue #218: a weapon the spread cannot equip is an error. */
function runSpread(b: Build, v: Variant, weapon: string): Row[] {
  const p = makePlayer(b, v, weapon);
  const cw = P.canEquip(p, weapon);
  if (!cw.ok) throw new Error(`${b.name} / ${v.name}: cannot equip ${weapon} (${cw.reason})`);
  for (const id of b.armor) { const c = P.canEquip(p, id); if (!c.ok) console.log(`! ${b.name} / ${v.name}: ${id} ${c.reason}`); }
  const out: Row[] = [];
  for (const buffs of combosOf(b)) for (const r of rotations) if (allowed(p, r.order, buffs)) out.push(scenario(b, v, weapon, p, keyOf(b, v, weapon), buffs, r)); // issue #226: gated-out scenarios skipped
  return out;
}
// ── issue #226: SWEEP=1 runs the build sweep (scripts/balance-sweep.ts) instead of the report ──
// issue #242: FARM=1 adds the farming benchmark (scripts/balance-farm.ts) to the report or the sweep.
const FARM = process.env.FARM === '1';
const farmCtx = { P, Sk, C, DB, actions, DEWS, DEW, DODGE_PCT, RANGED_HIT_FRACTION, BOLT_RECOVERY_MS, STRIKE_RECOVERY_MS };
if (process.env.SWEEP === '1') {
  const { runSweep } = await import('./balance-sweep');
  runSweep({ P, Sk, Pa, DB, LEVEL, RANK: RANK_CAP, pts, stagHp: stag.hp, SURVIVE_CAP_S, MAX_FIGHT_S, DEWS, DODGE_PCT, RANGED_HIT_FRACTION,
    ALL_ATTACKS: SPAM, BUFFS, NEW_PASSIVES, HUNTER_PASSIVES, usable, equipPlayer, passivesOf, incoming, fight, T0,
    farm: FARM ? { ctx: farmCtx, make: (await import('./balance-farm')).makeFarm } : undefined });
  process.exit(0);
}
const rows: Row[] = [];
// v0.5.100: at another LEVEL the Lv 10 spreads are scaled to that level's points (same shares; the rounding goes to the biggest stat)
for (const v of [...BUILDS.flatMap((b) => b.variants), ...KNIFE_SPREADS]) {
  const sum = Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
  if (!sum || sum === pts) continue;
  const ks = Object.keys(v.stats) as StatKey[];
  for (const k of ks) v.stats[k] = Math.floor((v.stats[k] ?? 0) * pts / sum);
  const top = ks.reduce((a, k) => ((v.stats[k] ?? 0) > (v.stats[a] ?? 0) ? k : a), ks[0]);
  v.stats[top] = (v.stats[top] ?? 0) + pts - Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
}
for (const b of BUILDS) {
  for (const v of b.variants) {
    const spent = Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
    if (spent !== pts) throw new Error(`${b.name} / ${v.name} spends ${spent} points, expected ${pts}`);
    rows.push(...runSpread(b, v, weaponOf(b, v)));
  }
}

// ── helpers ──
const num = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const pad = (s: string | number, n: number) => String(s).padEnd(n);
const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const rel = (a: number, z: number) => (Number.isFinite(a) && Number.isFinite(z) && z ? `${a >= z ? '+' : ''}${(((a - z) / z) * 100).toFixed(1)}%` : 'n/a');
const relN = (a: number, z: number) => (Number.isFinite(a) && Number.isFinite(z) && z ? ((a - z) / z) * 100 : NaN);
const bkey = (r: { build: string; spread: string }) => `${r.build} | ${r.spread}`;
const byTtk = (a: Row, b: Row) => (Number.isFinite(a.ttkNormal) ? a.ttkNormal : 1e9) - (Number.isFinite(b.ttkNormal) ? b.ttkNormal : 1e9);
const flags: string[] = [];
const flag = (s: string) => flags.push(s);

console.log(`Balance sim: Lv ${LEVEL} builds compared on the ${stag.name} (HP ${stag.hp}, DEF ${stag.defense}, ATK ${stag.attack_min}-${stag.attack_max}), skills rank ${RANK_CAP}, ${pts} stat points, expected values (no random)`);
console.log(`Scenarios: ${rows.length} (${BUILDS.reduce((a, b) => a + b.variants.length, 0)} spreads x buff combos x ${rotations.length} rotations)`);
const survN = (x: number) => (Number.isFinite(x) ? x : SURVIVE_CAP_S); // "survives" counts as the cap for medians
const survTxt = (x: number) => (Number.isFinite(x) ? num(x, 0) : `>${SURVIVE_CAP_S}`);
const livesTxt = (r: Row) => (r.deathS > r.ttkNormal ? 'yes' : `dies ${num(r.deathS, 0)}s`);
const expTxt = (x: number) => `${num(x * 100, 0)}%`;
/** DPS = Stag HP / kill time (normal HP), so it reads straight against the kill-time columns. */
const dpsOf = (r: Row) => (Number.isFinite(r.ttkNormal) && r.ttkNormal > 0 ? stag.hp / r.ttkNormal : NaN);
/** Dews used in the kill fight, out of the DEWS allowance: "H 3/15 M 0/15". */
const dewTxt = (h: number, m: number) => `H ${h}/${DEWS.hp} M ${m}/${DEWS.mp}`;
console.log('Assumptions:');
console.log(`  Dews      ${DEWS.hp} Meadow Dews (+${DEW.hp} HP) and ${DEWS.mp} Clear Dews (+${DEW.mp} MP) per fight (consumableEffect, data/items.json);`);
console.log(`            shared cooldown ${POTION_CD_MS} ms (ASSUME.potionCooldownMs), no action cost; HP Dew first, when HP <= min(max - ${DEW.hp}, ${DEWS.hpBelowPct}%),`);
console.log(`            MP Dew when MP < the next wanted skill's cost; a type stops when it runs out`);
console.log(`  exposure  RANGED_HIT_FRACTION = ${RANGED_HIT_FRACTION}${process.env.RANGED_HIT_FRACTION ? ' (env)' : ' (default; env RANGED_HIT_FRACTION=0.5 npm run balance)'}: melee takes every Stag swing, ranged ${expTxt(RANGED_HIT_FRACTION)} of them;`);
console.log(`            ${BUILDS.map((b) => `${b.name} ${b.stance}`).join(', ')} (mixed: after a bolt at range, after anything else in melee)`);
console.log(`  weapons   ${BUILDS.map((b) => `${b.name} ${b.weapon}`).join(', ')} (current tier, every summary); knife Warriors in 1g; basic weapons ${BASIC_WEAPONS ? 'in 1e' : 'off (BASIC_WEAPONS=1 npm run balance)'}`);
console.log(`  dodge     ${DODGE_PCT}% of the Stag's landed hits are dodged; Stag swings every ${STAG_SWING_MS} ms (expected damage per swing)`);
console.log(`  recovery  Power Strike = attack interval, bolts ${BOLT_RECOVERY_MS} ms, strikes ${STRIKE_RECOVERY_MS} ms, basics = 3-hit chain (chainRecoveryMs); buffs 0 ms`);
// v0.5.83: the rebalanced numbers at the sim's rank, and which attack stat each damage skill reads
const pctAt = (id: string) => Math.round(Sk.damageMul(id, RANK_CAP) * 100);
console.log(`  skills    rank ${RANK_CAP}: Rage +${Sk.RAGE_ATK_PCT[RANK_CAP - 1]}% melee attack / -${Sk.RAGE_DEF_PCT}% defense; Dig In +${Sk.DIG_DEF_PCT[RANK_CAP - 1]}% defense; Root Lash ${pctAt('root_lash')}% (base ${Math.round((Sk.skill('root_lash')?.damage_multiplier ?? 0) * 100)}%)`);
console.log(`            Magic Attack: ${MAGIC_SKILLS.join(', ')}; Spirit Attack: ${SPIRIT_SKILLS.join(', ')}; Attack: the rest`);
console.log(`  passives  v0.5.84, rank ${RANK_CAP}, Hunter tree open: every passive whose gate (and prerequisites' gates) the spread meets; gated-out skills / buffs skipped (section 1h)`);
console.log(`  cooldowns Sk.cooldownFor: x ${TWO_HAND_CD_MUL} on a two-hander, minus Light Footed; affinity ${JSON.stringify(AFFINITY[BOSS_ID] ?? 'none')}; buffs cast at t=0, last the fight`);
console.log(`  survival  'die s' = time to die vs a Stag that never dies, with the Dews (>${SURVIVE_CAP_S} = still alive at the cap); 'no-dew s' = same with none;`);
console.log(`            'eq' = the same at equal exposure (every build takes every swing, fraction 1.0)`);
console.log(`  outliers  flagged when ${OUTLIER_PCT}% or more from the peer median\n`);

// ── weapon speed: which actions it sets (issue #220, checked against WorldScene) ──
{
  const wb = BUILDS.find((b) => b.name === 'Warrior')!;
  const at = (w: string, agi: number) => P.attackIntervalMs(makePlayer(wb, { name: '', kind: 'all-in', stats: { STR: pts - agi, AGI: agi } }, w));
  const ws = ['steel_dagger', 'sunstone_blade', 'briar_staff', 'greatsword'];
  console.log('=== Weapon speed: what it affects (WorldScene.trySwing / castBolt / castStrike / useSkill) ===');
  console.log(`  attack interval = P.attackIntervalMs = 830 ms x attackRateOf(weapon) / (1 + AGI x 0.005); rates: knife ${attackRateOf('steel_dagger')}, sword ${attackRateOf('sunstone_blade')}, wand/staff ${attackRateOf('briar_staff')}, two-hander ${attackRateOf('greatsword')}`);
  console.log(`  ${ws.map((w) => `${w} (${weaponClassOf(w)}) ${num(at(w, 0), 0)} ms at AGI 0, ${num(at(w, 18), 0)} ms at AGI 18`).join('; ')}`);
  console.log(`  SET by weapon speed:  basic attacks (3-hit chain: links ${COMBAT.chainLinkMs}/830 of the interval, finisher the full interval) and Power Strike (full interval, trySwing)`);
  console.log(`  NOT set by it:        bolts ${BOLT_RECOVERY_MS} ms (Magic Bolt, Fire Bolt, Thorn Volley, Chain Spark), strikes ${STRIKE_RECOVERY_MS} ms (Earthbreaker, Searing Slash, Root Lash, Soul Drain, Soul Crush), buffs 0 ms`);
  console.log(`  two-handers also:     every skill cooldown x${TWO_HAND_CD_MUL} (TWO_HAND_CD_MUL, useSkill), Power Strike included; basics are always the smash clip`);
  console.log(`  So a knife speeds up basics and Power Strike only; skill DPS from strikes and bolts does not change with the weapon class.\n`);
}

// ── 1. builds and spreads, each at its best buffs + rotation ──
const best = new Map<string, Row>();
for (const r of [...rows].sort(byTtk)) if (!best.has(bkey(r))) best.set(bkey(r), r);
const bests = [...best.values()];
const medK = median(bests.map((r) => r.ttkNormal)), bestK = Math.min(...bests.map((r) => r.ttkNormal));
const medS = median(bests.map((r) => survN(r.surviveS)));
console.log('=== 1. Builds and spreads (each at its fastest buffs + rotation; kill = normal-HP Stag; all with the Dews) ===');
console.log(`${pad('build | spread', 42)} ${pad('kill s', 7)} ${pad('dps', 6)} ${pad('vs med', 8)} ${pad('vs best', 8)} ${pad('half s', 7)} ${pad('expo', 5)} ${pad('taken/s', 8)} ${pad('lives?', 9)} ${pad('Dews used', 15)} ${pad('die s', 6)} ${pad('vs med', 8)} ${pad('Dews H/M', 9)} ${pad('no-dew s', 9)} buffs, rotation`);
console.log(`${pad('', 42)} ${pad('', 7)} ${pad('', 6)} ${pad('', 8)} ${pad('', 8)} ${pad('', 7)} ${pad('', 5)} ${pad('', 8)} ${pad('(kill fight)', 25)} ${pad('(survival run)', 24)}`);
for (const r of bests) {
  console.log(`${pad(bkey(r), 42)} ${pad(num(r.ttkNormal), 7)} ${pad(num(dpsOf(r), 0), 6)} ${pad(rel(r.ttkNormal, medK), 8)} ${pad(rel(r.ttkNormal, bestK), 8)} ${pad(num(r.ttkHalf), 7)} ${pad(expTxt(r.exposure), 5)} ${pad(num(r.takenPerS), 8)} ${pad(livesTxt(r), 9)} ${pad(dewTxt(r.hpPots, r.mpPots), 15)} ${pad(survTxt(r.surviveS), 6)} ${pad(rel(survN(r.surviveS), medS), 8)} ${pad(`${r.surviveHpPots}/${r.surviveMpPots}`, 9)} ${pad(survTxt(r.surviveNoPotS), 9)} ${r.buffs.join('+') || 'none'}, ${r.rotation}`);
}
// Spreads are judged against the other spreads of the same build; builds against each other.
for (const b of BUILDS) {
  const own = bests.filter((r) => r.build === b.name);
  const mk = median(own.map((r) => r.ttkNormal)), ms = median(own.map((r) => survN(r.surviveS)));
  for (const r of own) {
    const dk = relN(r.ttkNormal, mk), ds = relN(survN(r.surviveS), ms);
    if (Math.abs(dk) >= OUTLIER_PCT) flag(`spread  ${bkey(r)}: kill time ${rel(r.ttkNormal, mk)} vs the ${b.name} median (${dk < 0 ? 'strong' : 'weak'})`);
    if (Math.abs(ds) >= OUTLIER_PCT) flag(`spread  ${bkey(r)}: survival with Dews ${rel(survN(r.surviveS), ms)} vs the ${b.name} median`);
    if (r.deathS <= r.ttkNormal) flag(`spread  ${bkey(r)}: dies at ${num(r.deathS, 0)} s before its ${num(r.ttkNormal)} s kill, even with ${DEWS.hp}+${DEWS.mp} Dews`);
  }
}
const capped = bests.filter((r) => !Number.isFinite(r.surviveS)).length;
console.log(`With ${DEWS.hp} Meadow Dews, ${capped} / ${bests.length} spreads are still alive at ${SURVIVE_CAP_S} s vs a Stag that never dies. 'expo' = share of the Stag's swings taken (kill fight); 'taken/s' includes it.`);
const perBuild = BUILDS.map((b) => ({ b, k: median(bests.filter((r) => r.build === b.name).map((r) => r.ttkNormal)) }));
const medBuild = median(perBuild.map((x) => x.k));
console.log(`\nPer build (median of its spreads): ${perBuild.map((x) => `${x.b.name} ${num(x.k)} s (${rel(x.k, medBuild)})`).join(', ')}`);
const perBuildS = BUILDS.map((b) => ({ b, s: median(bests.filter((r) => r.build === b.name).map((r) => survN(r.surviveS))) }));
const medBuildS = median(perBuildS.map((x) => x.s));
console.log(`Survival with Dews (median, cap ${SURVIVE_CAP_S}): ${perBuildS.map((x) => `${x.b.name} ${num(x.s, 0)} s (${rel(x.s, medBuildS)})`).join(', ')}`);
for (const x of perBuild) if (Math.abs(relN(x.k, medBuild)) >= OUTLIER_PCT) flag(`build   ${x.b.name}: median kill time ${rel(x.k, medBuild)} vs the median build`);
for (const x of perBuildS) if (Math.abs(relN(x.s, medBuildS)) >= OUTLIER_PCT) flag(`build   ${x.b.name}: median survival with Dews ${rel(x.s, medBuildS)} vs the median build`);

// ── 1b. Warrior vs Magician ──
console.log(`\n=== 1b. Warrior vs Magician (each spread at its fastest buffs + rotation; RANGED_HIT_FRACTION ${RANGED_HIT_FRACTION}) ===`);
console.log(`${pad('build', 10)} ${pad('spreads', 8)} ${pad('kill s', 7)} ${pad('dps', 6)} ${pad('expo', 5)} ${pad('taken/s', 8)} ${pad('die s', 6)} ${pad('no-dew s', 9)} ${pad('lives kill', 11)} ${pad('Dews H/M (kill)', 16)} (medians over spreads; best spread in [ ])`);
const vsRows: Record<string, Row[]> = {};
for (const name of ['Warrior', 'Magician']) {
  const own = bests.filter((r) => r.build === name);
  vsRows[name] = own;
  const lives = own.filter((r) => r.deathS > r.ttkNormal).length;
  const top = [...own].sort(byTtk)[0];
  const mH = median(own.map((r) => r.hpPots)), mM = median(own.map((r) => r.mpPots));
  console.log(`${pad(name, 10)} ${pad(own.length, 8)} ${pad(num(median(own.map((r) => r.ttkNormal))), 7)} ${pad(num(median(own.map((r) => stag.hp / r.ttkNormal)), 0), 6)} ${pad(expTxt(median(own.map((r) => r.exposure))), 5)} ${pad(num(median(own.map((r) => r.takenPerS))), 8)} ${pad(survTxt(median(own.map((r) => survN(r.surviveS)))), 6)} ${pad(survTxt(median(own.map((r) => r.surviveNoPotS))), 9)} ${pad(`${lives}/${own.length}`, 11)} ${pad(`${num(mH, 0)}/${num(mM, 0)}`, 16)} [${top.spread}: ${num(top.ttkNormal)} s, die ${survTxt(top.surviveS)} s, ${livesTxt(top)}, Dews ${top.hpPots}/${top.mpPots}]`);
}
{
  const w = median(vsRows.Warrior.map((r) => r.ttkNormal)), m = median(vsRows.Magician.map((r) => r.ttkNormal));
  const ws = median(vsRows.Warrior.map((r) => survN(r.surviveS))), ms = median(vsRows.Magician.map((r) => survN(r.surviveS)));
  const wt = median(vsRows.Warrior.map((r) => r.takenPerS)), mt = median(vsRows.Magician.map((r) => r.takenPerS));
  console.log(`Warrior kills ${num(m / w, 2)}x as fast, takes ${num(wt / mt, 2)}x the damage per second and survives ${num(ws / ms, 2)}x as long (with Dews) as the Magician.`);
}
// The same best rows replayed at other exposure settings, so the knob's effect is visible without rerunning.
console.log(`Survival with Dews at other RANGED_HIT_FRACTION settings (median 'die s' of the spreads; Warrior is melee, so it does not move):`);
for (const name of ['Warrior', 'Magician', 'Hybrid']) {
  const b = BUILDS.find((x) => x.name === name)!;
  const cells = FRACTION_SWEEP.map((fr) => {
    const ds = bests.filter((r) => r.build === name).map((r) => {
      const v = b.variants.find((x) => x.name === r.spread)!;
      const p = makePlayer(b, v);
      return survN(fight(p, keyOf(b, v), r.buffs, r.order, Infinity, incoming(p, r.buffs), { stance: b.stance, fraction: fr }).deathS);
    });
    return `${fr}: ${survTxt(median(ds) >= SURVIVE_CAP_S ? Infinity : median(ds))} s`;
  });
  console.log(`  ${pad(name, 9)} ${cells.join('   ')}`);
}

// ── 1c. what drives the Warrior ──
{
  const r = bests.filter((x) => x.build === 'Warrior').sort(byTtk)[0];
  const tot = Object.values(r.dmgBy).reduce((x, y) => x + y, 0);
  const rageTot = Object.values(r.rageBy).reduce((x, y) => x + y, 0);
  const p = makePlayer(BUILDS[0], BUILDS[0].variants.find((v) => v.name === r.spread)!);
  console.log(`\n=== 1c. Warrior's best rotation: damage share by source [${bkey(r)}, buffs ${r.buffs.join('+') || 'none'}, ${r.rotation}, kill ${num(r.ttkNormal)} s] ===`);
  console.log(`${pad('source', 16)} ${pad('share', 7)} ${pad('dps', 6)} ${pad('casts', 6)} note`);
  const parts = Object.entries(r.dmgBy).map(([id, d]) => ({ id, base: d - (r.rageBy[id] ?? 0), rage: r.rageBy[id] ?? 0 })).sort((a, z) => z.base - a.base);
  for (const x of parts) {
    const n = r.casts[x.id] ?? 0;
    const note = (BURNS.includes(x.id) ? 'incl. burn ticks; ' : '') + (x.rage ? `Rage adds another ${num((x.rage / tot) * 100, 1)}% on top` : '');
    console.log(`${pad(x.id, 16)} ${pad(num((x.base / tot) * 100, 1) + '%', 7)} ${pad(num(x.base / r.ttkNormal, 0), 6)} ${pad(n, 6)} ${note}`);
  }
  if (r.buffs.includes('rage')) console.log(`${pad('rage (buff)', 16)} ${pad(num((rageTot / tot) * 100, 1) + '%', 7)} ${pad(num(rageTot / r.ttkNormal, 0), 6)} ${pad('-', 6)} +${Sk.rageNumbers(p).atkPct}% of base attack on melee hits; also -${Sk.rageNumbers(p).defPct}% defense`);
  else console.log(`${pad('rage (buff)', 16)} not in this rotation's best buff set`);
  if (r.buffs.includes('dig_in')) console.log(`${pad('dig_in (buff)', 16)} ${pad('0%', 7)} ${pad('0', 6)} ${pad('-', 6)} defensive only: +${Sk.digInNumbers(p).defPct}% defense`);
  console.log(`Shares are of the ${num(tot, 0)} total damage dealt; skill rows exclude Rage's part, the rage row is Rage's part of every hit.`);
}

// ── 1d. rotations side by side: DPS and Dews per build ──
{
  // Each build at its fastest spread + buffs (from section 1); every rotation replayed there, so Warrior rotations read
  // directly against the Magician's best.
  const tops = BUILDS.map((b) => bests.filter((r) => r.build === b.name).sort(byTtk)[0]);
  const mage = tops[BUILDS.findIndex((b) => b.name === 'Magician')];
  const mageDps = dpsOf(mage);
  console.log(`\n=== 1d. Rotations side by side: DPS and Dews used (each build at its best spread + buffs; Magician's best = ${num(mageDps, 0)} dps, ${num(mage.ttkNormal)} s) ===`);
  for (const r0 of tops) {
    console.log(`\n${r0.build}  [${r0.spread}, buffs ${r0.buffs.join('+') || 'none'}]`);
    console.log(`  ${pad('rotation', 45)} ${pad('kill s', 7)} ${pad('dps', 6)} ${pad('vs Mage best', 13)} ${pad('Dews used', 15)} lives?`);
    const same = rows.filter((r) => bkey(r) === bkey(r0) && r.buffs.join() === r0.buffs.join()).sort(byTtk);
    for (const r of same.filter((x) => Number.isFinite(x.ttkNormal))) {
      console.log(`  ${pad(r.rotation, 45)} ${pad(num(r.ttkNormal), 7)} ${pad(num(dpsOf(r), 0), 6)} ${pad(rel(dpsOf(r), mageDps), 13)} ${pad(dewTxt(r.hpPots, r.mpPots), 15)} ${livesTxt(r)}`);
    }
    // Rotations that cannot kill the Stag inside MAX_FIGHT_S on this build: one line instead of a table of dashes.
    const none = same.filter((x) => !Number.isFinite(x.ttkNormal)).map((x) => x.rotation);
    if (none.length) console.log(`  no kill in ${MAX_FIGHT_S} s: ${none.join(', ')}`);
  }
  console.log(`\n'vs Mage best' = DPS relative to the Magician's fastest scenario (+ = more DPS). Dews used = kill fight, out of ${DEWS.hp} HP + ${DEWS.mp} MP.`);
}

// ── 1e. gear tier: each build's current weapon, other Warrior blades, the Greatsword check (issues #218, #220) ──
const tierRows: Row[] = [];
const gearTxt = (w: string) => { const g = DB.gear[w]; return `${g.weapon_damage}${g.magic_attack ? `/m${g.magic_attack}` : ''} x${g.stat_multiplier}${isTwoHanded(w) ? ' 2H' : ''}`; };
/** The fastest buffs + rotation of each spread. */
const fastestPerSpread = (rs: Row[]) => { const m = new Map<string, Row>(); for (const r of [...rs].sort(byTtk)) if (!m.has(r.spread)) m.set(r.spread, r); return [...m.values()]; };
{
  console.log(`\n=== 1e. Gear tier: current weapons and other Warrior blades (same spreads and armor; each spread at its fastest buffs + rotation per weapon) ===`);
  console.log(`${pad('build', 9)} ${pad('weapon', 21)} ${pad('dmg', 12)} ${pad('int ms', 7)} ${pad('kill s', 7)} ${pad('dps', 6)} ${pad('vs current', 11)} ${pad('Dews used', 15)} ${pad('lives?', 9)} ${pad('die s', 6)} ${pad('no-dew s', 9)} ${pad('eq die s', 9)} ${pad('eq no-dew', 10)} ${pad('med kill', 9)} best spread, buffs, rotation ('int ms' = attack interval at that spread; 'med kill' = median over the spreads)`);
  const tops: Record<string, Record<string, Row>> = {};
  const perW: Record<string, Row[]> = {};
  for (const b of BUILDS) {
    const vs = b.variants.filter((v) => !v.weapon);
    const weapons = [b.weapon, ...(b.name === 'Warrior' ? WARRIOR_REF_WEAPONS : []), ...(BASIC_WEAPONS ? [b.basicWeapon] : [])];
    tops[b.name] = {};
    let curDps = NaN;
    for (const w of weapons) {
      let rs: Row[];
      if (w === b.weapon) rs = rows.filter((r) => r.build === b.name && r.weapon === w && vs.some((v) => v.name === r.spread));
      else { rs = vs.flatMap((v) => runSpread(b, v, w)); tierRows.push(...rs); }
      const per = fastestPerSpread(rs);
      perW[`${b.name}|${w}`] = per;
      const top = [...per].sort(byTtk)[0];
      tops[b.name][w] = top;
      if (w === b.weapon) curDps = dpsOf(top);
      const tag = WARRIOR_REF_WEAPONS.includes(w) ? ' (ref)' : w === b.basicWeapon ? ' (basic)' : '';
      const iv = P.attackIntervalMs(makePlayer(b, vs.find((v) => v.name === top.spread)!, w));
      console.log(`${pad(b.name, 9)} ${pad(w + tag, 21)} ${pad(gearTxt(w), 12)} ${pad(num(iv, 0), 7)} ${pad(num(top.ttkNormal), 7)} ${pad(num(dpsOf(top), 0), 6)} ${pad(w === b.weapon ? '-' : rel(dpsOf(top), curDps), 11)} ${pad(dewTxt(top.hpPots, top.mpPots), 15)} ${pad(livesTxt(top), 9)} ${pad(survTxt(top.surviveS), 6)} ${pad(survTxt(top.surviveNoPotS), 9)} ${pad(survTxt(top.surviveEqS), 9)} ${pad(survTxt(top.surviveEqNoPotS), 10)} ${pad(num(median(per.map((r) => r.ttkNormal))), 9)} ${top.spread}, ${top.buffs.join('+') || 'none'}, ${top.rotation}`);
    }
  }
  const W = tops.Warrior, M = tops.Magician;
  const sun = dpsOf(W.sunstone_blade);
  console.log(`\nSunstone Blade (1H) ${num(sun, 0)} dps vs ${WARRIOR_REF_WEAPONS.map((w) => `${w}${isTwoHanded(w) ? ' (2H)' : ''} ${num(dpsOf(W[w]), 0)} (Sunstone ${rel(sun, dpsOf(W[w]))})`).join(', ')}.`);

  // Greatsword check (issue #220): 24 dmg two-hander vs the 23 dmg one-handed Sunstone, same spread, same buffs.
  {
    const gs = 'greatsword', sb = 'sunstone_blade';
    const gsPer = perW[`Warrior|${gs}`], sbPer = perW[`Warrior|${sb}`];
    const sp = (rs: Row[], name: string) => rs.find((r) => r.spread === name)!;
    console.log(`\nGreatsword check: ${gs} (${gearTxt(gs)}, swing x${attackRateOf(gs)}, cooldowns x${TWO_HAND_CD_MUL}) vs ${sb} (${gearTxt(sb)}, swing x${attackRateOf(sb)}), per Warrior spread`);
    console.log(`  ${pad('spread', 26)} ${pad('ATK GS/SB', 10)} ${pad('basic only dps', 15)} ${pad('spam PS dps', 13)} ${pad('best dps', 13)} ${pad('GS vs SB (best)', 16)} Dews used GS / SB`);
    const deltas: number[] = [];
    for (const r of sbPer) {
      const v = BUILDS[0].variants.find((x) => x.name === r.spread)!;
      const g = sp(gsPer, r.spread);
      const rot = (w: string, rot: string) => dpsOf([...rows, ...tierRows].find((x) => x.build === 'Warrior' && x.spread === r.spread && x.weapon === w && x.rotation === rot && x.buffs.join() === r.buffs.join())!);
      const atk = (w: string) => P.attack(makePlayer(BUILDS[0], v, w));
      deltas.push(relN(dpsOf(g), dpsOf(r)));
      console.log(`  ${pad(r.spread, 26)} ${pad(`${atk(gs)}/${atk(sb)}`, 10)} ${pad(`${num(rot(gs, 'basic only'), 0)} / ${num(rot(sb, 'basic only'), 0)}`, 15)} ${pad(`${num(rot(gs, 'spam power_strike'), 0)} / ${num(rot(sb, 'spam power_strike'), 0)}`, 13)} ${pad(`${num(dpsOf(g), 0)} / ${num(dpsOf(r), 0)}`, 13)} ${pad(rel(dpsOf(g), dpsOf(r)), 16)} ${dewTxt(g.hpPots, g.mpPots)} / ${dewTxt(r.hpPots, r.mpPots)}`);
    }
    const md = median(deltas);
    const verdict = md < -5 ? 'UNDERPOWERED' : md < 5 ? 'no better (a two-hander that only matches a one-hander)' : 'fine (ahead of the one-hander)';
    console.log(`  Verdict: the two-handed Greatsword is ${verdict}: median ${md >= 0 ? '+' : ''}${num(md, 1)}% DPS vs the one-handed Sunstone Blade. Its +1 weapon damage cannot pay for x${attackRateOf(gs)} swing time and x${TWO_HAND_CD_MUL} cooldowns.`);
    if (md < 5) flag(`gear    Warrior: two-handed ${gs} (24) is ${md < -5 ? 'underpowered' : 'no better'} next to one-handed ${sb} (23): median ${num(md, 1)}% DPS over the spreads`);
  }
  for (const w of WARRIOR_REF_WEAPONS) if (w !== 'greatsword' && isTwoHanded(w) && sun >= dpsOf(W[w])) flag(`gear    Warrior: one-handed sunstone_blade (${num(sun, 0)} dps) matches or beats two-handed ${w} (${num(dpsOf(W[w]), 0)} dps)`);
  const wT = dpsOf(W.sunstone_blade), mT = dpsOf(M.briar_staff);
  console.log(`\nWarrior lead over the Magician (best spreads, current weapons): Sunstone ${num(wT, 0)} vs Briar Staff ${num(mT, 0)} dps, lead ${num(wT - mT, 0)} dps (${rel(wT, mT)})`);
  if (BASIC_WEAPONS) {
    const wB = dpsOf(W.wooden_sword), mB = dpsOf(M.oak_wand);
    console.log(`  (optional) basic weapons: Warrior + Wooden Sword ${num(wB, 0)} vs Magician + Oak Wand ${num(mB, 0)}: lead ${num(wB - mB, 0)} dps (${rel(wB, mB)}); the Sunstone adds ${num(wT - wB, 0)} dps over the Wooden Sword`);
  }
}

// ── 1f. equal exposure: every build takes every Stag swing (issue #218) ──
{
  console.log(`\n=== 1f. Survival at equal exposure (fraction 1.0 for every build, ${DODGE_PCT}% dodge; current weapons; each spread at its fastest buffs + rotation) ===`);
  console.log(`${pad('build | spread', 42)} ${pad('dps', 5)} ${pad('Dews used', 15)} ${pad('expo', 5)} ${pad('die s', 6)} ${pad('no-dew s', 9)} ${pad('eq die s', 9)} ${pad('eq no-dew', 10)} ${pad('HP', 4)} ${pad('DEF', 4)} toughest buffs at eq (same rotation): die / no-dew`);
  console.log(`${pad('', 42)} ${pad('', 5)} ${pad('(kill fight)', 15)} ${pad('(normal exposure)', 21)} ${pad('(every swing)', 20)}`);
  for (const r of bests) {
    const alt = rows.filter((x) => bkey(x) === bkey(r) && x.rotation === r.rotation)
      .sort((a, z) => survN(z.surviveEqNoPotS) - survN(a.surviveEqNoPotS) || survN(z.surviveEqS) - survN(a.surviveEqS))[0];
    console.log(`${pad(bkey(r), 42)} ${pad(num(dpsOf(r), 0), 5)} ${pad(dewTxt(r.hpPots, r.mpPots), 15)} ${pad(expTxt(r.exposure), 5)} ${pad(survTxt(r.surviveS), 6)} ${pad(survTxt(r.surviveNoPotS), 9)} ${pad(survTxt(r.surviveEqS), 9)} ${pad(survTxt(r.surviveEqNoPotS), 10)} ${pad(r.hp, 4)} ${pad(r.def, 4)} ${alt.buffs.join('+') || 'none'}: ${survTxt(alt.surviveEqS)} / ${survTxt(alt.surviveEqNoPotS)} s`);
  }
  const eq = BUILDS.map((b) => { const own = bests.filter((r) => r.build === b.name);
    return { b, d: median(own.map((r) => survN(r.surviveEqS))), n: median(own.map((r) => survN(r.surviveEqNoPotS))), dps: median(own.map(dpsOf)) }; });
  console.log(`Per build (median of its spreads): ${eq.map((x) => `${x.b.name} eq die ${survTxt(x.d >= SURVIVE_CAP_S ? Infinity : x.d)} s / no-dew ${num(x.n, 0)} s at ${num(x.dps, 0)} dps`).join('; ')}`);
  const w = eq.find((x) => x.b.name === 'Warrior')!, m = eq.find((x) => x.b.name === 'Magician')!;
  console.log(`At equal exposure the Warrior survives ${num(w.n / m.n, 2)}x as long as the Magician without Dews (${num(w.d / m.d, 2)}x with Dews) and deals ${num(w.dps / m.dps, 2)}x the DPS.`);
}

// ── 1g. knife Warriors vs the Sunstone Warrior (issue #220) ──
{
  const wb = BUILDS.find((b) => b.name === 'Warrior')!;
  const sunBest = bests.filter((r) => r.build === 'Warrior').sort(byTtk)[0];
  console.log(`\n=== 1g. Knife Warriors vs the Sunstone Warrior (same armor; each row at its fastest buffs + rotation; Sunstone Warrior best = ${num(dpsOf(sunBest), 0)} dps, ${sunBest.spread}) ===`);
  console.log(`${pad('spread', 17)} ${pad('weapon', 15)} ${pad('dmg', 9)} ${pad('ATK', 4)} ${pad('int ms', 7)} ${pad('kill s', 7)} ${pad('dps', 5)} ${pad('vs SB same', 11)} ${pad('vs SB best', 11)} ${pad('Dews used', 15)} ${pad('lives?', 9)} ${pad('die s', 6)} ${pad('no-dew s', 9)} ${pad('eq die s', 9)} ${pad('eq no-dew', 10)} buffs, rotation`);
  const knifeTops: Row[] = [];
  for (const v of KNIFE_SPREADS) {
    const spent = Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
    if (spent !== pts) throw new Error(`Warrior / ${v.name} (knife) spends ${spent} points, expected ${pts}`);
    let sbRows = rows.filter((r) => r.build === 'Warrior' && r.spread === v.name && r.weapon === wb.weapon);
    if (!sbRows.length) { sbRows = runSpread(wb, v, wb.weapon); tierRows.push(...sbRows); }
    const sb = [...sbRows].sort(byTtk)[0];
    for (const w of [wb.weapon, ...KNIFES]) {
      let top = sb;
      if (w !== wb.weapon) { const rs = runSpread(wb, v, w); tierRows.push(...rs); top = [...rs].sort(byTtk)[0]; knifeTops.push(top); }
      const p = makePlayer(wb, v, w);
      console.log(`${pad(v.name, 17)} ${pad(w, 15)} ${pad(gearTxt(w), 9)} ${pad(P.attack(p), 4)} ${pad(num(P.attackIntervalMs(p), 0), 7)} ${pad(num(top.ttkNormal), 7)} ${pad(num(dpsOf(top), 0), 5)} ${pad(w === wb.weapon ? '-' : rel(dpsOf(top), dpsOf(sb)), 11)} ${pad(rel(dpsOf(top), dpsOf(sunBest)), 11)} ${pad(dewTxt(top.hpPots, top.mpPots), 15)} ${pad(livesTxt(top), 9)} ${pad(survTxt(top.surviveS), 6)} ${pad(survTxt(top.surviveNoPotS), 9)} ${pad(survTxt(top.surviveEqS), 9)} ${pad(survTxt(top.surviveEqNoPotS), 10)} ${top.buffs.join('+') || 'none'}, ${top.rotation}`);
    }
  }
  for (const k of KNIFES) {
    const own = knifeTops.filter((r) => r.weapon === k), top = [...own].sort(byTtk)[0];
    const d = relN(dpsOf(top), dpsOf(sunBest));
    console.log(`${k}: best ${num(dpsOf(top), 0)} dps (${top.spread}) = ${rel(dpsOf(top), dpsOf(sunBest))} vs the best Sunstone Warrior; median eq no-dew ${num(median(own.map((r) => survN(r.surviveEqNoPotS))), 0)} s vs Sunstone ${num(median(bests.filter((r) => r.build === 'Warrior').map((r) => survN(r.surviveEqNoPotS))), 0)} s`);
    if (d >= OUTLIER_PCT) flag(`gear    Warrior: ${k} (${top.spread}) out-damages the Sunstone Blade by ${num(d, 1)}%`);
  }
  console.log(`'vs SB same' = DPS vs the Sunstone Blade on the same spread; 'vs SB best' = vs the fastest Sunstone Warrior spread. Knives use the Warrior's skills; AGI shortens the swing and adds evasion.`);
}

// ── 1h. v0.5.84 passives and gates per spread (issue #226) ──
{
  console.log(`\n=== 1h. v0.5.84 passives and gates (rank ${RANK_CAP}; each spread's fastest scenario replayed with one passive off: DPS it adds) ===`);
  console.log(`${pad('build | spread', 42)} ${pad('dps', 5)} ${pad('passive: dps gain', 60)} gated out (skills / buffs on its path)`);
  for (const r of bests) {
    const b = BUILDS.find((x) => x.name === r.build)!, v = b.variants.find((x) => x.name === r.spread)!;
    const p = makePlayer(b, v);
    const gains = passivesOf(p).map((id) => {
      const off = makePlayer(b, v);
      if (HUNTER_PASSIVES.includes(id)) off.passiveRanks![id] = 0; else off.skillRanks[id] = 0;
      const t = fight(off, keyOf(b, v), r.buffs, r.order, stag.hp, incoming(off, r.buffs), { stance: b.stance }).ttk;
      return `${id} ${rel(dpsOf(r), stag.hp / t)}`;
    });
    const gated = [...b.path, ...b.buffs].filter((id, i, xs) => xs.indexOf(id) === i && !usable(p, id));
    console.log(`${pad(bkey(r), 42)} ${pad(num(dpsOf(r), 0), 5)} ${pad(gains.join(', ') || 'none', 60)} ${gated.join(', ') || '-'}`);
  }
  console.log(`A passive at +0.0% is learned but does nothing in that rotation (e.g. Elementalist with no elemental skill in it).`);
}

// ── 2. +1 point of each attribute ──
console.log('\n=== 2. Value of +1 point (every spread at its best buffs; best rotation re-picked; mean over the build\'s spreads) ===');
console.log(`${pad('build', 10)} ${pad('stat', 7)} ${pad('+HP', 5)} ${pad('+MP', 5)} ${pad('+DEF', 5)} ${pad('kill time', 10)} ${pad('survive (no Dews)', 18)} (negative kill = faster; survival is relative, so exposure cancels out)`);
const statGain: { build: string; st: StatKey; k: number; s: number }[] = [];
for (const b of BUILDS) {
  for (const st of ['STR', 'INT', 'SPI', 'AGI'] as const) {
    const ks: number[] = [], ss: number[] = [], dHp: number[] = [], dMp: number[] = [], dDef: number[] = [];
    for (const v of b.variants) {
      const r0 = best.get(`${b.name} | ${v.name}`)!;
      const p0 = makePlayer(b, v), p1 = makePlayer(b, { ...v, stats: { ...v.stats, [st]: (v.stats[st] ?? 0) + 1 } });
      const kill = (p: PlayerData, k: string) => Math.min(...rotations.filter((r) => allowed(p, r.order, r0.buffs)).map((r) => fight(p, k, r0.buffs, r.order, stag.hp, incoming(p, r0.buffs), { stance: b.stance }).ttk));
      ks.push(relN(kill(p1, `+${st}|${keyOf(b, v)}`), kill(p0, keyOf(b, v))));
      ss.push(relN(incoming(p1, r0.buffs).noPotS, incoming(p0, r0.buffs).noPotS));
      dHp.push(P.maxHp(p1) - P.maxHp(p0)); dMp.push(P.maxMp(p1) - P.maxMp(p0)); dDef.push(P.defense(p1) - P.defense(p0));
    }
    const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
    const k = mean(ks), s = mean(ss);
    statGain.push({ build: b.name, st, k, s });
    console.log(`${pad(b.name, 10)} ${pad('+1 ' + st, 7)} ${pad(num(mean(dHp)), 5)} ${pad(num(mean(dMp)), 5)} ${pad(num(mean(dDef)), 5)} ${pad(`${k >= 0 ? '+' : ''}${num(k, 2)}%`, 10)} ${s >= 0 ? '+' : ''}${num(s, 2)}%`);
    if (Math.abs(k) < 0.2 && Math.abs(s) < 0.2) flag(`stat    ${b.name} +1 ${st}: dead point (kill ${num(k, 2)}%, survive ${num(s, 2)}%)`);
  }
}
// The best damage stat of every build should be worth about the same per point.
const mains = BUILDS.map((b) => statGain.filter((g) => g.build === b.name).sort((a, z) => a.k - z.k)[0]);
const medMain = median(mains.map((g) => -g.k));
console.log(`Best damage stat per build (changes under ~0.5% are within the event sim's step noise): ${mains.map((g) => `${g.build} ${g.st} ${num(g.k, 2)}%`).join(', ')}`);
for (const g of mains) if (Math.abs(relN(-g.k, medMain)) >= OUTLIER_PCT * 2) flag(`stat    ${g.build} +1 ${g.st}: kill gain ${num(-g.k, 2)}% is ${rel(-g.k, medMain)} vs the median best stat (${num(medMain, 2)}%)`);
const defs = statGain.filter((g) => g.st === 'AGI' || g.st === 'STR');
for (const b of BUILDS) {
  const s = defs.filter((g) => g.build === b.name);
  const [str, agi] = [s.find((g) => g.st === 'STR')!, s.find((g) => g.st === 'AGI')!];
  if (agi.s > 0 && str.s > 0 && Math.max(agi.s / str.s, str.s / agi.s) > 3) flag(`stat    ${b.name}: survival per point AGI ${num(agi.s, 2)}% vs STR ${num(str.s, 2)}% (> 3x apart)`);
}

// ── 3. each skill's DPS ──
console.log('\n=== 3. Skills on each build\'s path: spam each one alone (basic fills the gaps), at the build\'s best spread + buffs ===');
console.log(`${pad('build', 10)} ${pad('skill', 13)} ${pad('dmg', 6)} ${pad('MP', 4)} ${pad('cd ms', 6)} ${pad('rec ms', 7)} ${pad('dmg/MP', 7)} ${pad('kill s', 7)} ${pad('vs med', 8)} ${pad('skill dmg %', 12)} pots H/M`);
for (const b of BUILDS) {
  const r0 = bests.filter((r) => r.build === b.name).sort(byTtk)[0];
  const v0 = b.variants.find((v) => v.name === r0.spread)!;
  const p = makePlayer(b, v0);
  const key = keyOf(b, v0);
  const { acts, intervalMs } = actions(p, r0.buffs.includes('rage'), r0.buffs.includes('spirit_flow'), key);
  const spam = rows.filter((r) => bkey(r) === bkey(r0) && r.buffs.join() === r0.buffs.join() && r.rotation.startsWith('spam ') && b.path.includes(r.order[0]));
  const medSp = median(spam.map((r) => r.ttkNormal));
  for (const r of spam.sort(byTtk)) {
    const id = r.order[0], a = acts.find((x) => x.id === id)!;
    const tot = Object.values(r.dmgBy).reduce((x, y) => x + y, 0);
    const rec = a.kind === 'swing' ? intervalMs : a.kind === 'bolt' ? BOLT_RECOVERY_MS : STRIKE_RECOVERY_MS;
    console.log(`${pad(b.name, 10)} ${pad(id, 13)} ${pad(num(a.dmg * (a.burnS ? 1.35 : 1), 0), 6)} ${pad(a.mp, 4)} ${pad(a.cdMs, 6)} ${pad(num(rec, 0), 7)} ${pad(num((a.dmg * (a.burnS ? 1.35 : 1)) / a.mp, 1), 7)} ${pad(num(r.ttkNormal), 7)} ${pad(rel(r.ttkNormal, medSp), 8)} ${pad(num((((r.dmgBy[id] ?? 0) / tot) * 100), 0) + '%', 12)} ${r.hpPots}/${r.mpPots}`);
    const d = relN(r.ttkNormal, medSp);
    if (!Number.isFinite(r.ttkNormal)) flag(`skill   ${b.name} spam ${id}: ${num(a.dmg, 1)} dmg per cast, cannot kill the Stag in ${MAX_FIGHT_S} s on this build`);
    else if (Math.abs(d) >= OUTLIER_PCT) flag(`skill   ${b.name} spam ${id}: kill time ${rel(r.ttkNormal, medSp)} vs the median skill (${d < 0 ? 'strong' : 'weak'})`);
  }
  console.log(`${pad(b.name, 10)} ${pad('basic', 13)} ${pad(num(acts[0].dmg, 0), 6)} ${pad(0, 4)} ${pad(0, 6)} ${pad(num(intervalMs, 0), 7)} (chain links ${num(chainRecoveryMs(0, intervalMs), 0)} ms)   [${bkey(r0)}, buffs ${r0.buffs.join('+') || 'none'}]`);
}
console.log('\nDamage share in each spread\'s fastest rotation (burn ticks count for their skill):');
for (const r of bests) {
  const tot = Object.values(r.dmgBy).reduce((x, y) => x + y, 0);
  const parts = Object.entries(r.dmgBy).sort((a, z) => z[1] - a[1]).map(([id, d]) => `${id} ${num((d / tot) * 100, 0)}% (${num(d / r.ttkNormal, 0)} dps)`);
  console.log(`  ${pad(bkey(r), 42)} ${parts.join(', ')}`);
}

// ── 4. rotation vs single-skill spam ──
console.log('\n=== 4. Rotation vs single-skill spam (each spread at its best buffs) ===');
console.log(`${pad('build | spread', 42)} ${pad('best mix', 45)} ${pad('s', 6)} ${pad('best spam', 22)} ${pad('s', 6)} ${pad('mix vs spam', 12)} ${pad('spam PS s', 10)} basic s`);
const checks: string[] = [];
for (const r0 of bests) {
  const same = rows.filter((r) => bkey(r) === bkey(r0) && r.buffs.join() === r0.buffs.join());
  const mix = same.filter((r) => r.rotation.startsWith('mix ')).sort(byTtk)[0];
  const spam = same.filter((r) => r.rotation.startsWith('spam ')).sort(byTtk)[0];
  if (!mix || !spam) continue; // issue #226: every mix (or spam) gated out on this spread
  const ps = same.find((r) => r.rotation === 'spam power_strike')!, basic = same.find((r) => r.rotation === 'basic only')!;
  console.log(`${pad(bkey(r0), 42)} ${pad(mix.rotation, 45)} ${pad(num(mix.ttkNormal), 6)} ${pad(spam.rotation, 22)} ${pad(num(spam.ttkNormal), 6)} ${pad(rel(mix.ttkNormal, spam.ttkNormal), 12)} ${pad(num(ps.ttkNormal), 10)} ${num(basic.ttkNormal)}`);
  if (r0.build === 'Warrior') {
    const wmix = same.filter((r) => r.rotation.startsWith('mix ') && r.order.every((id) => WARRIOR_SKILLS.includes(id))).sort(byTtk)[0];
    if (wmix) checks.push(`${bkey(r0)}: ${wmix.rotation} ${num(wmix.ttkNormal)} s vs spam power_strike ${num(ps.ttkNormal)} s -> ${wmix.ttkNormal < ps.ttkNormal ? 'mix wins' : 'SPAM WINS'} (${rel(wmix.ttkNormal, ps.ttkNormal)})`);
  }
  if (spam.ttkNormal < mix.ttkNormal) flag(`rotation ${bkey(r0)}: single-skill ${spam.rotation} beats every mix (${rel(spam.ttkNormal, mix.ttkNormal)})`);
}
console.log('\nCheck: best Warrior-skill mix vs spam power_strike (Warrior, best buffs):');
checks.forEach((c) => console.log(`  ${c}`));

// ── 5. outliers ──
console.log(`\n=== 5. Flagged outliers (${flags.length}) ===`);
flags.forEach((s) => console.log(`  ! ${s}`));
if (!flags.length) console.log('  none');

// ── CSV of every scenario ──
const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
const header = 'build,spread,kind,stance,weapon,buffs,rotation,max_hp,max_mp,defense,hits_survived,exposure,taken_per_s,ttk_normal_s,dps,ttk_half_s,death_s,lives_normal,hp_dews,mp_dews,survive_dews_s,survive_hp_dews,survive_mp_dews,survive_nodew_s,survive_eq_dews_s,survive_eq_nodew_s';
const stanceOf = (name: string) => BUILDS.find((b) => b.name === name)!.stance;
const allRows = [...rows, ...tierRows]; // sections 1e (other blades, basic weapons) and 1g (knives) too: see the weapon column
const fin = (x: number) => (Number.isFinite(x) ? num(x, 1) : '');
const csv = [header, ...allRows.map((r) => [q(r.build), q(r.spread), r.kind, stanceOf(r.build), r.weapon, r.buffs.join('+') || 'none', q(r.rotation), r.hp, r.mp, r.def, num(r.hitsSurvived, 2),
  num(r.exposure, 3), num(r.takenPerS, 2), Number.isFinite(r.ttkNormal) ? num(r.ttkNormal, 1) : '', Number.isFinite(dpsOf(r)) ? num(dpsOf(r), 1) : '', Number.isFinite(r.ttkHalf) ? num(r.ttkHalf, 1) : '',
  Number.isFinite(r.deathS) ? num(r.deathS, 1) : '', r.deathS > r.ttkNormal, r.hpPots, r.mpPots,
  Number.isFinite(r.surviveS) ? num(r.surviveS, 1) : '', r.surviveHpPots, r.surviveMpPots, Number.isFinite(r.surviveNoPotS) ? num(r.surviveNoPotS, 1) : '', fin(r.surviveEqS), fin(r.surviveEqNoPotS)].join(','))].join('\n');
mkdirSync('balance-out', { recursive: true });
writeFileSync(CSV_PATH, csv + '\n');
console.log(`\nWrote ${allRows.length} scenarios to ${CSV_PATH} in ${((Date.now() - T0) / 1000).toFixed(1)} s`);
if (FARM) {
  // issue #242: every boss-matrix scenario (main spreads, current-tier weapons) also clears the farm zones
  const { runFarmReport } = await import('./balance-farm');
  const spreads = BUILDS.flatMap((b) => b.variants.map((v) => {
    const weapon = weaponOf(b, v), p = makePlayer(b, v, weapon);
    const scenarios = rows.filter((r) => r.build === b.name && r.spread === v.name).map((r) => ({ rotation: r.rotation, order: r.order, buffs: r.buffs, bossDps: dpsOf(r) }));
    return { build: b.name, spread: v.name, weapon, stance: b.stance, p, key: keyOf(b, v, weapon), scenarios };
  }));
  runFarmReport(farmCtx, spreads, 'balance-out/farm.csv', T0);
}
