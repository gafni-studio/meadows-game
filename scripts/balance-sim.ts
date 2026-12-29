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
 * (`chainRecoveryMs`); skill cooldowns = `Sk.cooldownOf` x `TWO_HAND_CD_MUL`; buffs set no recovery.
 * Potions: unlimited 15 HP / 15 MP (designer test values), shared `ASSUME.potionCooldownMs`, they take no action.
 * Simplifications: the Stag trades blows in melee at one swing per STAG_SWING_MS and never leaves reach; incoming
 * damage is the expected value per swing (hit chance x (1 - dodge) x avg hit); no stagger, knockback, passives or gear
 * affixes; buffs are cast at t=0 and last the whole fight (Mana Shield is still a finite layer); Thorn Volley counts all
 * 3 thorns; burns are 35% of the hit over the burn time in 0.5 s ticks, a new burn replaces the old one (applyBurn);
 * Soul Drain heals 15% / restores 6% MP of its hit (siphon); impact delays are ignored.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

// ───────────────────────────── CONFIG: extend these arrays ─────────────────────────────
const LEVEL = 10;
const RANK_CAP = 2; // every skill trained to this rank
const BOSS_ID = 'hollow_stag';
const HP_CASES = [{ name: 'normal', mul: 1 }, { name: 'half', mul: 0.5 }]; // 0.5 = Quests.STAG_QUEST_HP_MUL
const GRID = 48; // quadrature points over the hit-variance roll
const STAG_SWING_MS = 1500; // sweep wind-up ~650 ms + rest 700-1100 ms (HollowStag.ts)
const DODGE_PCT = 50; // issue #212: share of the Stag's landed hits the Hero dodges (on top of the evasion roll)
const POTION = { hp: 15, mp: 15, hpBelowPct: 50 }; // issue #212 test values (real small potions: 40 HP / 30 MP); unlimited supply
const MAX_FIGHT_S = 600;
const SURVIVE_CAP_S = 300; // survival runs (Stag never dies) stop here: ">300" = the potions out-heal the Stag
const OUTLIER_PCT = 20; // flag anything this far (%) from its peers' median
const CSV_PATH = 'balance-out/scenarios.csv'; // gitignored

const WARRIOR_SKILLS = ['power_strike', 'earthbreaker', 'flame_cleave', 'soul_drain', 'soul_crush', 'rage', 'dig_in'];
const MAGE_SKILLS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark', 'root_lash', 'mana_shield', 'spirit_flow'];
const ALL_SKILLS = [...WARRIOR_SKILLS, ...MAGE_SKILLS];
const MAGIC_SKILLS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark'];
const SPIRIT_SKILLS = ['soul_drain', 'soul_crush'];
const BOLTS = MAGIC_SKILLS; // castBolt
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
interface Variant { name: string; kind: 'all-in' | 'balanced' | 'defensive'; stats: Partial<Record<StatKey, number>> }
/** `path` = the skills this build is meant to use; section 3 compares skills only within it. */
interface Build { name: string; buffs: string[]; path: string[]; gear: string[]; variants: Variant[] }
// Stat points at Lv 10 = player_points_per_level x level (30). Each variant must spend them all (checked below).
const BUILDS: Build[] = [
  { name: 'Warrior', buffs: ['rage', 'dig_in'], path: WARRIOR_SKILLS,
    gear: ['sunstone_blade', 'hide_cap', 'sunstone_vest', 'hide_pants', 'hide_gloves', 'hide_boots'],
    variants: [
      { name: 'STR 30', kind: 'all-in', stats: { STR: 30 } },
      { name: 'STR 22 / SPI 8', kind: 'balanced', stats: { STR: 22, SPI: 8 } },
      { name: 'STR 18 / AGI 12', kind: 'defensive', stats: { STR: 18, AGI: 12 } },
      { name: 'STR 15 / AGI 10 / SPI 5', kind: 'defensive', stats: { STR: 15, AGI: 10, SPI: 5 } },
    ] },
  { name: 'Magician', buffs: ['mana_shield', 'spirit_flow'], path: MAGE_SKILLS,
    gear: ['briar_staff', 'linen_cap', 'linen_vest', 'linen_pants', 'linen_gloves', 'linen_boots'],
    variants: [
      { name: 'INT 30', kind: 'all-in', stats: { INT: 30 } },
      { name: 'INT 20 / SPI 10', kind: 'balanced', stats: { INT: 20, SPI: 10 } },
      { name: 'INT 15 / STR 10 / SPI 5', kind: 'defensive', stats: { INT: 15, STR: 10, SPI: 5 } },
      { name: 'INT 15 / STR 10 / AGI 5', kind: 'defensive', stats: { INT: 15, STR: 10, AGI: 5 } },
    ] },
  { name: 'Hybrid', buffs: ['rage', 'dig_in', 'mana_shield', 'spirit_flow'], path: ALL_SKILLS,
    gear: ['magic_sword', 'hide_cap', 'sunstone_vest', 'linen_pants', 'hide_gloves', 'linen_boots'],
    variants: [
      { name: 'STR 20 / INT 10', kind: 'all-in', stats: { STR: 20, INT: 10 } },
      { name: 'STR 15 / INT 15', kind: 'balanced', stats: { STR: 15, INT: 15 } },
      { name: 'STR 12 / INT 12 / SPI 6', kind: 'balanced', stats: { STR: 12, INT: 12, SPI: 6 } },
      { name: 'STR 10 / INT 10 / AGI 5 / SPI 5', kind: 'defensive', stats: { STR: 10, INT: 10, AGI: 5, SPI: 5 } },
      { name: 'INT 20 / STR 10', kind: 'all-in', stats: { INT: 20, STR: 10 } },
    ] },
];
// ───────────────────────────────────────────────────────────────────────────────────────
const T0 = Date.now();

// Player.ts -> Save needs localStorage; stub it before the game modules load (dynamic imports below).
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); },
  clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
} as Storage;

const { DB, f } = await import('../src/data/db');
const P = await import('../src/systems/Player');
const Sk = await import('../src/systems/Skills');
const C = await import('../src/systems/Combat');
const { makeGear } = await import('../src/systems/Gear');
const { ASSUME, HIT, HIT_MONSTER, MONSTER_FEEL, MONSTER_SCALE, SKILL_SCHOOL, AFFINITY } = await import('../src/data/assumptions');
const { isTwoHanded, TWO_HAND_CD_MUL } = await import('../src/systems/weaponClass');
const { nextChainStep, chainRecoveryMs } = await import('../src/systems/combatFeel');
type PlayerData = import('../src/systems/Player').PlayerData;
type EquipSlot = import('../src/systems/Player').EquipSlot;

// WorldScene recoveries (swingReadyAt = now + ...): castBolt 300 ms, castStrike 250 ms. Power Strike / basics: below.
const BOLT_RECOVERY_MS = 300;
const STRIKE_RECOVERY_MS = 250;
const POTION_CD_MS = ASSUME.potionCooldownMs;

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

function makePlayer(b: Build, v: Variant): PlayerData {
  const p = P.newPlayer();
  p.level = LEVEL;
  p.equipment = {}; p.gearItems = {};
  for (const k of ['STR', 'INT', 'AGI', 'SPI'] as const) p.stats[k] = v.stats[k] ?? 0;
  for (const id of b.gear) {
    const g = makeGear(id, { mode: 'mid', magic: false });
    p.gearItems[g.uid] = g;
    p.equipment[DB.gear[id].slot as EquipSlot] = g.uid;
  }
  for (const id of ALL_SKILLS) p.skillRanks[id] = RANK_CAP; // any build may be asked to use any skill
  p.hp = P.maxHp(p); p.mp = P.maxMp(p);
  return p;
}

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
interface Act { id: string; kind: Kind; mp: number; cdMs: number; dmg: number; burnS: number; mpBack: number; hpBack: number }
const actCache = new Map<string, { acts: Act[]; intervalMs: number }>();
function actions(p: PlayerData, rage: boolean, key: string) {
  const ck = key + (rage ? '+r' : '');
  const hit = actCache.get(ck);
  if (hit) return hit;
  const rageAtk = (base: number) => (rage ? Math.round((base * Sk.rageNumbers(p).atkPct) / 100) : 0); // v0.5.75: % of base attack
  const hitP = C.hitChance(P.accuracy(p), stagEva, p.level, stag.level, HIT) / 100;
  const crit = P.critChance(p);
  const cdMul = isTwoHanded(p.equipment.weapon ? p.gearItems[p.equipment.weapon].itemId : undefined) ? TWO_HAND_CD_MUL : 1;
  const per = (atk: number, mul: number, school: string | undefined) => {
    const aff = C.affinityOf(BOSS_ID, school as never);
    const bonus = 1 + P.schoolDamagePct(p, school ?? 'basic') / 100;
    return hitP * quad(() => {
      let d = C.computeHit(atk + rageAtk(atk), mul, stag.defense, 0, 0, p.level, stag.level).dmg; // crit weighted by quad()
      if (aff === 'weak') d = C.weakDamage(d);
      if (aff === 'immune') d = 0;
      return Math.round(d * bonus);
    }, crit, 1);
  };
  const acts: Act[] = [{ id: 'basic', kind: 'basic', mp: 0, cdMs: 0, dmg: per(P.attack(p), 1, undefined), burnS: 0, mpBack: 0, hpBack: 0 }];
  for (const id of Object.keys(p.skillRanks)) {
    const s = Sk.skill(id);
    if (!s || !s.damage_multiplier) continue;
    const atk = SPIRIT_SKILLS.includes(id) ? P.spiritAttack(p) : MAGIC_SKILLS.includes(id) ? P.magicAttack(p) : P.attack(p);
    const dmg = per(atk, Sk.damageMul(id, RANK_CAP), SKILL_SCHOOL[id]) * (id === 'thorn_volley' ? 3 : 1);
    const kind: Kind = id === 'power_strike' ? 'swing' : BOLTS.includes(id) ? 'bolt' : 'strike';
    acts.push({ id, kind, mp: s.mp_cost, cdMs: Sk.cooldownOf(id) * cdMul, dmg, burnS: BURNS.includes(id) ? (s.duration_s ?? 3) : 0,
      mpBack: id === 'soul_drain' ? dmg * 0.06 : 0, hpBack: id === 'soul_drain' ? dmg * 0.15 : 0 });
  }
  const out = { acts, intervalMs: P.attackIntervalMs(p) };
  actCache.set(ck, out);
  return out;
}

interface Fight { ttk: number; deathS: number; hpPots: number; mpPots: number; dmgBy: Record<string, number>; casts: Record<string, number> }
/**
 * Event-driven fight (jumps from event to event: action ready, Stag swing, burn tick, potion ready).
 * `bossHp` = Infinity runs a survival test (stops at death or SURVIVE_CAP_S). The kill runs keep going past a death so
 * every scenario still gets a kill time for comparison; `deathS` says whether the Hero would have lived to see it.
 */
function fight(p: PlayerData, key: string, buffs: string[], order: string[], bossHp: number, inc: Inc): Fight {
  const { acts, intervalMs } = actions(p, buffs.includes('rage'), key);
  const byId = new Map(acts.map((a) => [a.id, a]));
  const prio = order.map((id) => byId.get(id)).filter((a): a is Act => !!a);
  const basic = byId.get('basic')!;
  const regen = (P.mpRegenPerSec(p) * (buffs.includes('spirit_flow') ? Sk.spiritFlow(RANK_CAP).regenMul : 1)) / 1000; // per ms
  const maxMp = P.maxMp(p), maxHp = P.maxHp(p);
  const res: Fight = { ttk: Infinity, deathS: Infinity, hpPots: 0, mpPots: 0, dmgBy: {}, casts: {} };
  let mp = maxMp - buffs.reduce((a, id) => a + (Sk.skill(id)?.mp_cost ?? 0), 0); // buffs at t=0, no recovery (useSkill)
  if (mp < 0) return res;
  let hp = maxHp, shield = inc.shield, left = bossHp;
  let t = 0, nextAct = 0, nextStag = STAG_SWING_MS, potReady = 0, chainStep = -1, lastBasic = -1e9;
  let burn: { id: string; perTick: number; next: number; until: number } | null = null;
  const ready = new Map<string, number>();
  const capMs = (Number.isFinite(bossHp) ? MAX_FIGHT_S : SURVIVE_CAP_S) * 1000;
  const dead = () => Number.isFinite(res.deathS);
  const add = (id: string, d: number) => { left -= d; res.dmgBy[id] = (res.dmgBy[id] ?? 0) + d; };
  // The skill the rotation wants next: the first ready one, else the one that comes off cooldown first.
  const wanted = (): Act | undefined => prio.find((a) => (ready.get(a.id) ?? 0) <= t)
    ?? [...prio].sort((a, b) => (ready.get(a.id) ?? 0) - (ready.get(b.id) ?? 0))[0];
  const hpLow = () => !dead() && hp < (maxHp * POTION.hpBelowPct) / 100;
  const mpShort = () => { const w = wanted(); return !!w && mp < w.mp && mp < maxMp; };
  while (left > 0 && t < capMs) {
    const tPot = hpLow() || mpShort() ? Math.max(potReady, t) : Infinity;
    const tBurn = burn && burn.next <= burn.until ? burn.next : Infinity;
    const tn = Math.min(nextAct, nextStag, tBurn, tPot);
    mp = Math.min(maxMp, mp + regen * (tn - t));
    t = tn;
    if (t >= nextStag) {
      nextStag += STAG_SWING_MS;
      let d = inc.perSwing;
      const ab = Math.min(shield, d); shield -= ab; d -= ab;
      hp -= d;
      if (hp <= 0 && !dead()) { res.deathS = t / 1000; if (!Number.isFinite(bossHp)) break; }
    }
    if (burn && tBurn <= t) { add(burn.id, burn.perTick); burn.next += 500; }
    if (potReady <= t) { // potions take no action; HP first
      if (hpLow()) { hp = Math.min(maxHp, hp + POTION.hp); res.hpPots++; potReady = t + POTION_CD_MS; }
      else if (mpShort()) { mp = Math.min(maxMp, mp + POTION.mp); res.mpPots++; potReady = t + POTION_CD_MS; }
    }
    if (nextAct <= t && left > 0) {
      const a = prio.find((x) => (ready.get(x.id) ?? 0) <= t && mp >= x.mp) ?? basic;
      mp -= a.mp;
      add(a.id, a.dmg);
      res.casts[a.id] = (res.casts[a.id] ?? 0) + 1;
      if (a.burnS) { const ticks = Math.max(1, Math.round(a.burnS / 0.5)); burn = { id: a.id, perTick: (a.dmg * 0.35) / ticks, next: t + 500, until: t + a.burnS * 1000 }; }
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
  return res;
}

// ── scenario matrix ──
interface Row {
  build: string; spread: string; kind: string; buffs: string[]; rotation: string; order: string[];
  hp: number; mp: number; def: number; hitsSurvived: number; takenPerS: number; surviveNoPotS: number; surviveS: number;
  ttkNormal: number; ttkHalf: number; deathS: number; hpPots: number; mpPots: number; dmgBy: Record<string, number>;
}
const pts = f('player_points_per_level') * LEVEL;
const rotations = [...SPAM.map((id) => ({ name: `spam ${id}`, order: [id] })), ...MIXES];
const combosOf = (b: Build) => BUFF_COMBOS.filter((c) => c.every((x) => b.buffs.includes(x)));
function scenario(b: Build, v: Variant, p: PlayerData, key: string, buffs: string[], r: { name: string; order: string[] }): Row {
  const inc = incoming(p, buffs);
  const [n, h] = HP_CASES.map((c) => fight(p, key, buffs, r.order, stag.hp * c.mul, inc));
  const s = fight(p, key, buffs, r.order, Infinity, inc);
  return { build: b.name, spread: v.name, kind: v.kind, buffs, rotation: r.name, order: r.order, hp: P.maxHp(p), mp: P.maxMp(p), def: P.defense(p),
    hitsSurvived: inc.hits, takenPerS: (inc.perSwing * 1000) / STAG_SWING_MS, surviveNoPotS: inc.noPotS, surviveS: Number.isFinite(s.deathS) ? s.deathS : Infinity,
    ttkNormal: n.ttk, ttkHalf: h.ttk, deathS: n.deathS, hpPots: n.hpPots, mpPots: n.mpPots, dmgBy: n.dmgBy };
}
const rows: Row[] = [];
for (const b of BUILDS) {
  for (const v of b.variants) {
    const spent = Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
    if (spent !== pts) throw new Error(`${b.name} / ${v.name} spends ${spent} points, expected ${pts}`);
    const p = makePlayer(b, v);
    for (const id of b.gear) { const c = P.canEquip(p, id); if (!c.ok) console.log(`! ${b.name} / ${v.name}: ${id} ${c.reason}`); }
    for (const buffs of combosOf(b)) for (const r of rotations) rows.push(scenario(b, v, p, `${b.name}|${v.name}`, buffs, r));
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
console.log('Assumptions:');
console.log(`  potions   ${POTION.hp} HP / ${POTION.mp} MP each, unlimited, shared cooldown ${POTION_CD_MS} ms (ASSUME.potionCooldownMs), no action cost;`);
console.log(`            HP potion below ${POTION.hpBelowPct}% HP (first), MP potion when MP < the next wanted skill's cost`);
console.log(`  dodge     ${DODGE_PCT}% of the Stag's landed hits are dodged; Stag swings every ${STAG_SWING_MS} ms (expected damage per swing)`);
console.log(`  recovery  Power Strike = attack interval, bolts ${BOLT_RECOVERY_MS} ms, strikes ${STRIKE_RECOVERY_MS} ms, basics = 3-hit chain (chainRecoveryMs); buffs 0 ms`);
console.log(`  cooldowns Sk.cooldownOf x ${TWO_HAND_CD_MUL} on a two-hander; affinity ${JSON.stringify(AFFINITY[BOSS_ID] ?? 'none')}; buffs cast at t=0, last the fight`);
console.log(`  outliers  flagged when ${OUTLIER_PCT}% or more from the peer median\n`);

// ── 1. builds and spreads, each at its best buffs + rotation ──
const best = new Map<string, Row>();
for (const r of [...rows].sort(byTtk)) if (!best.has(bkey(r))) best.set(bkey(r), r);
const bests = [...best.values()];
const medK = median(bests.map((r) => r.ttkNormal)), bestK = Math.min(...bests.map((r) => r.ttkNormal));
const medS = median(bests.map((r) => r.surviveNoPotS));
console.log('=== 1. Builds and spreads (each at its fastest buffs + rotation; kill = normal-HP Stag) ===');
console.log(`${pad('build | spread', 42)} ${pad('kill s', 7)} ${pad('vs med', 8)} ${pad('vs best', 8)} ${pad('half s', 7)} ${pad('taken/s', 8)} ${pad('no-pot s', 9)} ${pad('vs med', 8)} ${pad('lives?', 7)} ${pad('pots H/M', 9)} buffs, rotation`);
for (const r of bests) {
  console.log(`${pad(bkey(r), 42)} ${pad(num(r.ttkNormal), 7)} ${pad(rel(r.ttkNormal, medK), 8)} ${pad(rel(r.ttkNormal, bestK), 8)} ${pad(num(r.ttkHalf), 7)} ${pad(num(r.takenPerS), 8)} ${pad(num(r.surviveNoPotS, 0), 9)} ${pad(rel(r.surviveNoPotS, medS), 8)} ${pad(r.deathS > r.ttkNormal ? 'yes' : `dies ${num(r.deathS, 0)}s`, 7)} ${pad(`${r.hpPots}/${r.mpPots}`, 9)} ${r.buffs.join('+') || 'none'}, ${r.rotation}`);
}
// Spreads are judged against the other spreads of the same build; builds against each other.
for (const b of BUILDS) {
  const own = bests.filter((r) => r.build === b.name);
  const mk = median(own.map((r) => r.ttkNormal)), ms = median(own.map((r) => r.surviveNoPotS));
  for (const r of own) {
    const dk = relN(r.ttkNormal, mk), ds = relN(r.surviveNoPotS, ms);
    if (Math.abs(dk) >= OUTLIER_PCT) flag(`spread  ${bkey(r)}: kill time ${rel(r.ttkNormal, mk)} vs the ${b.name} median (${dk < 0 ? 'strong' : 'weak'})`);
    if (Math.abs(ds) >= OUTLIER_PCT) flag(`spread  ${bkey(r)}: survival without potions ${rel(r.surviveNoPotS, ms)} vs the ${b.name} median`);
  }
}
const capped = bests.filter((r) => !Number.isFinite(r.surviveS)).length;
console.log(`With unlimited ${POTION.hp} HP potions, ${capped} / ${bests.length} spreads out-heal the Stag (> ${SURVIVE_CAP_S} s); survival is compared on 'no-pot s' (time to die with no potions) and 'taken/s' (expected HP lost per second).`)
const perBuild = BUILDS.map((b) => ({ b, k: median(bests.filter((r) => r.build === b.name).map((r) => r.ttkNormal)) }));
const medBuild = median(perBuild.map((x) => x.k));
console.log(`\nPer build (median of its spreads): ${perBuild.map((x) => `${x.b.name} ${num(x.k)} s (${rel(x.k, medBuild)})`).join(', ')}`);
const perBuildS = BUILDS.map((b) => ({ b, s: median(bests.filter((r) => r.build === b.name).map((r) => r.surviveNoPotS)) }));
const medBuildS = median(perBuildS.map((x) => x.s));
console.log(`Survival without potions (median): ${perBuildS.map((x) => `${x.b.name} ${num(x.s, 0)} s (${rel(x.s, medBuildS)})`).join(', ')}`);
for (const x of perBuild) if (Math.abs(relN(x.k, medBuild)) >= OUTLIER_PCT) flag(`build   ${x.b.name}: median kill time ${rel(x.k, medBuild)} vs the median build`);
for (const x of perBuildS) if (Math.abs(relN(x.s, medBuildS)) >= OUTLIER_PCT) flag(`build   ${x.b.name}: median survival without potions ${rel(x.s, medBuildS)} vs the median build`);

// ── 2. +1 point of each attribute ──
console.log('\n=== 2. Value of +1 point (every spread at its best buffs; best rotation re-picked; mean over the build\'s spreads) ===');
console.log(`${pad('build', 10)} ${pad('stat', 7)} ${pad('+HP', 5)} ${pad('+MP', 5)} ${pad('+DEF', 5)} ${pad('kill time', 10)} ${pad('survive (no pots)', 18)} (negative kill = faster)`);
const statGain: { build: string; st: StatKey; k: number; s: number }[] = [];
for (const b of BUILDS) {
  for (const st of ['STR', 'INT', 'SPI', 'AGI'] as const) {
    const ks: number[] = [], ss: number[] = [], dHp: number[] = [], dMp: number[] = [], dDef: number[] = [];
    for (const v of b.variants) {
      const r0 = best.get(`${b.name} | ${v.name}`)!;
      const p0 = makePlayer(b, v), p1 = makePlayer(b, { ...v, stats: { ...v.stats, [st]: (v.stats[st] ?? 0) + 1 } });
      const kill = (p: PlayerData, k: string) => Math.min(...rotations.map((r) => fight(p, k, r0.buffs, r.order, stag.hp, incoming(p, r0.buffs)).ttk));
      ks.push(relN(kill(p1, `+${st}|${b.name}|${v.name}`), kill(p0, `${b.name}|${v.name}`)));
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
  const p = makePlayer(b, b.variants.find((v) => v.name === r0.spread)!);
  const key = `${b.name}|${r0.spread}`;
  const { acts, intervalMs } = actions(p, r0.buffs.includes('rage'), key);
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
  const ps = same.find((r) => r.rotation === 'spam power_strike')!, basic = same.find((r) => r.rotation === 'basic only')!;
  console.log(`${pad(bkey(r0), 42)} ${pad(mix.rotation, 45)} ${pad(num(mix.ttkNormal), 6)} ${pad(spam.rotation, 22)} ${pad(num(spam.ttkNormal), 6)} ${pad(rel(mix.ttkNormal, spam.ttkNormal), 12)} ${pad(num(ps.ttkNormal), 10)} ${num(basic.ttkNormal)}`);
  if (r0.build === 'Warrior') {
    const wmix = same.filter((r) => r.rotation.startsWith('mix ') && r.order.every((id) => WARRIOR_SKILLS.includes(id))).sort(byTtk)[0];
    checks.push(`${bkey(r0)}: ${wmix.rotation} ${num(wmix.ttkNormal)} s vs spam power_strike ${num(ps.ttkNormal)} s -> ${wmix.ttkNormal < ps.ttkNormal ? 'mix wins' : 'SPAM WINS'} (${rel(wmix.ttkNormal, ps.ttkNormal)})`);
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
const header = 'build,spread,kind,buffs,rotation,max_hp,max_mp,defense,hits_survived,survive_nopot_s,survive_pot_s,ttk_normal_s,ttk_half_s,death_s,lives_normal,hp_pots,mp_pots';
const csv = [header, ...rows.map((r) => [q(r.build), q(r.spread), r.kind, r.buffs.join('+') || 'none', q(r.rotation), r.hp, r.mp, r.def, num(r.hitsSurvived, 2), num(r.surviveNoPotS, 1),
  Number.isFinite(r.surviveS) ? num(r.surviveS, 1) : '', Number.isFinite(r.ttkNormal) ? num(r.ttkNormal, 1) : '', Number.isFinite(r.ttkHalf) ? num(r.ttkHalf, 1) : '',
  Number.isFinite(r.deathS) ? num(r.deathS, 1) : '', r.deathS > r.ttkNormal, r.hpPots, r.mpPots].join(','))].join('\n');
mkdirSync('balance-out', { recursive: true });
writeFileSync(CSV_PATH, csv + '\n');
console.log(`\nWrote ${rows.length} scenarios to ${CSV_PATH} in ${((Date.now() - T0) / 1000).toFixed(1)} s`);
