/**
 * Manual balance sim: Lv 10 builds vs the Hollow Stag, full scenario matrix.   Run:  npm run balance
 *
 * On demand only. Not part of `npm run verify`, not a vitest test (outside tests/, no *.test.ts name), not in CI.
 * Pure math on the real code: Player stats, Skills, Combat and data/*.json are imported; no formula is reimplemented.
 * No Phaser, no scene, no browser, no random sim. Expected values are exact quadratures: the real `computeHit` /
 * `incomingDamage` are called on a fixed grid of the hit-variance roll (and crit / no crit weighted by crit chance),
 * so every run prints the same numbers. Whole matrix runs in a couple of seconds.
 *
 * Scenario = build x attribute spread x buff combo x rotation. Add rows to the config arrays below to extend.
 * Simplifications: the Stag trades blows in melee at one swing per STAG_SWING_MS and never leaves reach; no stagger,
 * knockback, dodging, potions, passives or gear affixes; buffs last the whole fight; Thorn Volley counts all 3 thorns;
 * burns add 35% of the hit once per cast. Rotations are priority lists: first skill that is off cooldown and affordable,
 * else a free basic attack.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

// ───────────────────────────── CONFIG: extend these arrays ─────────────────────────────
const LEVEL = 10;
const RANK_CAP = 2; // every skill trained to this rank
const BOSS_ID = 'hollow_stag';
const HP_CASES = [{ name: 'normal', mul: 1 }, { name: 'half', mul: 0.5 }]; // 0.5 = Quests.STAG_QUEST_HP_MUL
const GRID = 48; // quadrature points over the hit-variance roll
const STAG_SWING_MS = 1500; // sweep wind-up ~650 ms + rest 700-1100 ms (HollowStag.ts)
const MAX_FIGHT_S = 600;
const CSV_PATH = 'balance-out/scenarios.csv'; // gitignored
const TOP_N = 10;

const WARRIOR_SKILLS = ['power_strike', 'earthbreaker', 'flame_cleave', 'soul_drain', 'soul_crush', 'rage', 'dig_in'];
const MAGE_SKILLS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark', 'root_lash', 'mana_shield', 'spirit_flow'];
const ALL_SKILLS = [...WARRIOR_SKILLS, ...MAGE_SKILLS];
const MAGIC_SKILLS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark'];
const SPIRIT_SKILLS = ['soul_drain', 'soul_crush'];

/** Damage skills to spam one at a time (any build may use any of them; basic attack fills when MP runs out). */
const SPAM = ['power_strike', 'earthbreaker', 'flame_cleave', 'soul_drain', 'soul_crush', 'magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark', 'root_lash'];
/** Mixed rotations, highest priority first. */
const MIXES: { name: string; order: string[] }[] = [
  { name: 'mix earthbreaker>power_strike', order: ['earthbreaker', 'power_strike'] },
  { name: 'mix flame_cleave>power_strike', order: ['flame_cleave', 'power_strike'] },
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
interface Build { name: string; buffs: string[]; gear: string[]; variants: Variant[] }
// Stat points at Lv 10 = player_points_per_level x level (30). Each variant must spend them all (checked below).
const BUILDS: Build[] = [
  { name: 'Warrior', buffs: ['rage', 'dig_in'],
    gear: ['sunstone_blade', 'hide_cap', 'sunstone_vest', 'hide_pants', 'hide_gloves', 'hide_boots'],
    variants: [
      { name: 'STR 30', kind: 'all-in', stats: { STR: 30 } },
      { name: 'STR 22 / SPI 8', kind: 'balanced', stats: { STR: 22, SPI: 8 } },
      { name: 'STR 18 / AGI 12', kind: 'defensive', stats: { STR: 18, AGI: 12 } },
      { name: 'STR 15 / AGI 10 / SPI 5', kind: 'defensive', stats: { STR: 15, AGI: 10, SPI: 5 } },
    ] },
  { name: 'Magician', buffs: ['mana_shield', 'spirit_flow'],
    gear: ['briar_staff', 'linen_cap', 'linen_vest', 'linen_pants', 'linen_gloves', 'linen_boots'],
    variants: [
      { name: 'INT 30', kind: 'all-in', stats: { INT: 30 } },
      { name: 'INT 20 / SPI 10', kind: 'balanced', stats: { INT: 20, SPI: 10 } },
      { name: 'INT 15 / STR 10 / SPI 5', kind: 'defensive', stats: { INT: 15, STR: 10, SPI: 5 } },
      { name: 'INT 15 / STR 10 / AGI 5', kind: 'defensive', stats: { INT: 15, STR: 10, AGI: 5 } },
    ] },
  { name: 'Hybrid', buffs: ['rage', 'dig_in', 'mana_shield', 'spirit_flow'],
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
const { HIT, HIT_MONSTER, MONSTER_FEEL, MONSTER_SCALE, SKILL_SCHOOL, SWING_LOCK_MS, AFFINITY } = await import('../src/data/assumptions');
const { isTwoHanded, TWO_HAND_CD_MUL } = await import('../src/systems/weaponClass');
type PlayerData = import('../src/systems/Player').PlayerData;
type EquipSlot = import('../src/systems/Player').EquipSlot;

const stag = DB.monsters[BOSS_ID];
const feel = MONSTER_FEEL[BOSS_ID];
const stagEva = feel.eva * MONSTER_SCALE.evaBaseMul + stag.level * MONSTER_SCALE.evaPerLevel;
const stagAcc = feel.acc + stag.level * MONSTER_SCALE.accPerLevel;

/**
 * Exact expectation of `calls` over the grid. The real functions draw Math.random; we feed them grid points
 * (roll = midpoint i, crit draw forced to "no crit" or "crit") and weight by crit chance. `perCall` randoms per sample.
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

type Extra = { mpAffix?: number; hpAffix?: number };
function makePlayer(b: Build, v: Variant, extra: Extra = {}): PlayerData {
  const p = P.newPlayer();
  p.level = LEVEL;
  p.equipment = {}; p.gearItems = {};
  for (const k of ['STR', 'INT', 'AGI', 'SPI'] as const) p.stats[k] = v.stats[k] ?? 0;
  for (const id of b.gear) {
    const g = makeGear(id, { mode: 'mid', magic: false });
    p.gearItems[g.uid] = g;
    p.equipment[DB.gear[id].slot as EquipSlot] = g.uid;
  }
  const w = p.gearItems[p.equipment.weapon!];
  if (extra.mpAffix) w.affixes.push({ stat: 'mp', value: extra.mpAffix } as never);
  if (extra.hpAffix) w.affixes.push({ stat: 'hp', value: extra.hpAffix } as never);
  for (const id of ALL_SKILLS) p.skillRanks[id] = RANK_CAP; // any build may be asked to use any skill
  p.hp = P.maxHp(p); p.mp = P.maxMp(p);
  return p;
}

// ── incoming: what the Stag does to the player ──
function incoming(p: PlayerData, buffs: string[]) {
  // v0.5.75: Rage and Dig In are shares of defense, added together (WorldScene.monsterSwings)
  const defMul = 1 + (buffs.includes('dig_in') ? Sk.digInNumbers(p).defPct : 0) / 100 - (buffs.includes('rage') ? Sk.rageNumbers(p).defPct : 0) / 100;
  const def = C.levelDefense(Math.max(0, P.defense(p) * defMul), stag.level, p.level);
  const avg = quad(() => C.incomingDamage(C.rollMonsterAttack(stag.attack, stag.attack_min, stag.attack_max), def, 0, stag.level, p.level), 0, 1);
  const hitPct = C.hitChance(stagAcc, P.evasion(p), stag.level, p.level, HIT_MONSTER);
  // v0.5.75: Mana Shield is a finite layer on top of HP (buff lasts the fight, shield absorbs first)
  const shield = buffs.includes('mana_shield') ? Sk.manaShieldAmount(p) : 0;
  const hits = (P.maxHp(p) + shield) / avg; // landed hits the Hero survives
  return { avg, hitPct, hits, secs: (hits / (hitPct / 100)) * (STAG_SWING_MS / 1000) };
}

// ── outgoing: expected damage of one cast on the Stag ──
interface Act { id: string; mp: number; cdMs: number; dmg: number; gapMs: number; mpBack: number }
const actCache = new Map<string, Act[]>();
function actions(p: PlayerData, rage: boolean, key: string): Act[] {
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
  const out: Act[] = [{ id: 'basic', mp: 0, cdMs: 0, gapMs: P.attackIntervalMs(p), dmg: per(P.attack(p), 1, undefined), mpBack: 0 }];
  for (const id of Object.keys(p.skillRanks)) {
    const s = Sk.skill(id);
    if (!s || !s.damage_multiplier) continue;
    const school = SKILL_SCHOOL[id];
    const atk = SPIRIT_SKILLS.includes(id) ? P.spiritAttack(p) : MAGIC_SKILLS.includes(id) ? P.magicAttack(p) : P.attack(p);
    let dmg = per(atk, Sk.damageMul(id, RANK_CAP), school) * (id === 'thorn_volley' ? 3 : 1);
    if (id === 'fire_bolt' || id === 'flame_cleave') dmg *= 1.35; // burn: 35% of the hit, spread over the DoT
    out.push({ id, mp: s.mp_cost, cdMs: Sk.cooldownOf(id) * cdMul, gapMs: SWING_LOCK_MS, dmg, mpBack: id === 'soul_drain' ? dmg * 0.06 : 0 });
  }
  actCache.set(ck, out);
  return out;
}

/** Event-driven priority rotation (jumps from cast to cast, no fixed step). Returns seconds to kill, or Infinity. */
function killTime(p: PlayerData, key: string, buffs: string[], order: string[], hp: number): number {
  const acts = actions(p, buffs.includes('rage'), key);
  const byId = new Map(acts.map((a) => [a.id, a]));
  const prio = order.map((id) => byId.get(id)).filter((a): a is Act => !!a);
  const basic = byId.get('basic')!;
  const regenMul = buffs.includes('spirit_flow') ? Sk.spiritFlow(RANK_CAP).regenMul : 1;
  const regen = (P.mpRegenPerSec(p) * regenMul) / 1000; // per ms
  const maxMp = P.maxMp(p);
  const buffMp = buffs.reduce((a, id) => a + (Sk.skill(id)?.mp_cost ?? 0), 0);
  let mp = maxMp - buffMp;
  if (mp < 0) return Infinity;
  let t = buffs.length * SWING_LOCK_MS, left = hp;
  const ready = new Map<string, number>();
  while (left > 0 && t < MAX_FIGHT_S * 1000) {
    const pick = prio.find((a) => (ready.get(a.id) ?? 0) <= t && mp >= a.mp) ?? basic;
    mp -= pick.mp; left -= pick.dmg;
    ready.set(pick.id, t + pick.cdMs);
    t += pick.gapMs;
    mp = Math.min(maxMp, mp + regen * pick.gapMs + pick.mpBack);
  }
  return left > 0 ? Infinity : t / 1000;
}

// ── scenario matrix ──
interface Row {
  build: string; spread: string; kind: string; buffs: string; rotation: string;
  hp: number; mp: number; def: number; hitsSurvived: number; surviveS: number; ttkNormal: number; ttkHalf: number;
}
const pts = f('player_points_per_level') * LEVEL;
const rotations = [...SPAM.map((id) => ({ name: `spam ${id}`, order: [id] })), ...MIXES];
const rows: Row[] = [];
const players = new Map<Variant, PlayerData>();
for (const b of BUILDS) {
  for (const v of b.variants) {
    const spent = Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
    if (spent !== pts) throw new Error(`${b.name} / ${v.name} spends ${spent} points, expected ${pts}`);
    const p = makePlayer(b, v);
    players.set(v, p);
    for (const id of b.gear) { const c = P.canEquip(p, id); if (!c.ok) console.log(`! ${b.name} / ${v.name}: ${id} ${c.reason}`); }
    for (const buffs of BUFF_COMBOS.filter((c) => c.every((x) => b.buffs.includes(x)))) {
      const inc = incoming(p, buffs);
      for (const r of rotations) {
        const [ttkNormal, ttkHalf] = HP_CASES.map((h) => killTime(p, `${b.name}|${v.name}`, buffs, r.order, stag.hp * h.mul));
        rows.push({ build: b.name, spread: v.name, kind: v.kind, buffs: buffs.join('+') || 'none', rotation: r.name,
          hp: P.maxHp(p), mp: P.maxMp(p), def: P.defense(p), hitsSurvived: inc.hits, surviveS: inc.secs, ttkNormal, ttkHalf });
      }
    }
  }
}

// ── report ──
const num = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : `>${MAX_FIGHT_S}`);
const pad = (s: string | number, n: number) => String(s).padEnd(n);
console.log(`Balance sim: Lv ${LEVEL} vs ${stag.name} (HP ${stag.hp}, DEF ${stag.defense}, ATK ${stag.attack_min}-${stag.attack_max}), skills rank ${RANK_CAP}, ${pts} stat points, expected values (no random)`);
const sc = (r: Row) => `${r.build} | ${r.spread} | buffs ${r.buffs}`;
const survivalRows = [...new Map(rows.map((r) => [sc(r), r])).values()]; // survival does not depend on the rotation
console.log(`Scenarios: ${rows.length} (${survivalRows.length} build x spread x buff combos x ${rotations.length} rotations)\n`);

function top(title: string, list: Row[], key: (r: Row) => number, fmt: (r: Row) => string, label: (r: Row) => string, hiWins: boolean) {
  const sorted = [...list].sort((a, b) => (hiWins ? key(b) - key(a) : key(a) - key(b)) || label(a).localeCompare(label(b)));
  console.log(`--- ${title} ---`);
  console.log(`Top ${TOP_N}:`); sorted.slice(0, TOP_N).forEach((r, i) => console.log(`  ${pad(i + 1, 3)} ${pad(label(r), 78)} ${fmt(r)}`));
  console.log(`Bottom ${TOP_N}:`); sorted.slice(-TOP_N).reverse().forEach((r, i) => console.log(`  ${pad(i + 1, 3)} ${pad(label(r), 78)} ${fmt(r)}`));
  console.log('');
}
top('Hits survived (landed Stag hits before death)', survivalRows, (r) => r.hitsSurvived, (r) => `${num(r.hitsSurvived)} hits, ${num(r.surviveS, 0)} s`, sc, true);
for (const [i, h] of HP_CASES.entries()) {
  const k = (r: Row) => (i === 0 ? r.ttkNormal : r.ttkHalf);
  top(`Time to kill, ${h.name} HP Stag (fastest = top)`, rows, (r) => (Number.isFinite(k(r)) ? k(r) : 1e9), (r) => `${num(k(r))} s  (survive ${num(r.surviveS, 0)} s)`, (r) => `${sc(r)} | ${r.rotation}`, false);
}
const wins = (k: (r: Row) => number) => rows.filter((r) => k(r) < r.surviveS).length;
console.log(`Scenarios that kill the Stag before dying: normal HP ${wins((r) => r.ttkNormal)} / ${rows.length}, quest half-HP ${wins((r) => r.ttkHalf)} / ${rows.length}`);

// ── attribute value: +1 point of each stat, per build's first variant, best rotation and all buffs the build can use ──
const bestKill = (p: PlayerData, buffs: string[], mul: number) => Math.min(...rotations.map((r) => killTime(p, `v|${Math.random()}`, buffs, r.order, stag.hp * mul)));
console.log('\n=== Attribute value: +1 point (first spread of each build, all its buffs, best rotation) ===');
console.log(`${pad('build', 10)} ${pad('stat', 7)} ${pad('+HP', 4)} ${pad('+MP', 4)} ${pad('+DEF', 5)} ${pad('survive', 20)} kill normal / half  (negative = faster)`);
const mpVsHp: string[] = [];
const pc = (a: number, z: number) => (Number.isFinite(a) && Number.isFinite(z) ? `${a >= z ? '+' : ''}${num(((a - z) / z) * 100, 1)}%` : 'n/a');
for (const b of BUILDS) {
  const v = b.variants[0];
  const buffs = BUFF_COMBOS.filter((c) => c.every((x) => b.buffs.includes(x))).at(-1)!;
  const measure = (p: PlayerData) => ({ surv: incoming(p, buffs).secs, k: HP_CASES.map((h) => bestKill(p, buffs, h.mul)), hp: P.maxHp(p), mp: P.maxMp(p), def: P.defense(p) });
  const base = measure(makePlayer(b, v));
  for (const st of ['STR', 'INT', 'SPI', 'AGI'] as const) {
    const m = measure(makePlayer(b, { ...v, stats: { ...v.stats, [st]: (v.stats[st] ?? 0) + 1 } }));
    console.log(`${pad(b.name, 10)} ${pad('+1 ' + st, 7)} ${pad(m.hp - base.hp, 4)} ${pad(m.mp - base.mp, 4)} ${pad(m.def - base.def, 5)} ${pad(`${pc(m.surv, base.surv)} (${num(m.surv - base.surv, 1)}s)`, 20)} ${pc(m.k[0], base.k[0])} / ${pc(m.k[1], base.k[1])}`);
  }
  // Isolate the pools: +2 HP (what 1 STR gives) vs +5 MP (what 1 INT gives), no attack change.
  const hpOnly = measure(makePlayer(b, v, { hpAffix: f('hp_per_str') }));
  const mpOnly = measure(makePlayer(b, v, { mpAffix: f('mp_per_int') }));
  mpVsHp.push(`${pad(b.name, 10)} +${f('hp_per_str')} max HP = +${((f('hp_per_str') / base.hp) * 100).toFixed(1)}% HP pool, survive ${pc(hpOnly.surv, base.surv)}   |   +${f('mp_per_int')} max MP = +${((f('mp_per_int') / base.mp) * 100).toFixed(1)}% MP pool, survive ${pc(mpOnly.surv, base.surv)} (Mana Shield layer), kill time ${pc(mpOnly.k[0], base.k[0])} (normal) / ${pc(mpOnly.k[1], base.k[1])} (half)`);
}
console.log('\n=== INT +5 MP vs STR +2 HP (pool effect only, attack bonus excluded) ===');
mpVsHp.forEach((l) => console.log(l));
const w0 = makePlayer(BUILDS[0], BUILDS[0].variants[0]);
const ratio = (f('mp_per_int') / P.maxMp(w0)) / (f('hp_per_str') / P.maxHp(w0));
console.log(`\nFLAG: raw numbers, 1 INT adds ${f('mp_per_int')} MP vs 1 STR ${f('hp_per_str')} HP. As a share of its own pool, a point of INT grows MP ${num(ratio, 1)}x faster than a point of STR grows HP (Warrior all-STR baseline).`);
console.log(ratio > 3 ? '>> INT +5 MP LOOKS OUT OF LINE: the MP pool grows much faster per point than the HP pool; check the kill-time % above for what the extra MP buys.'
  : '>> INT +5 MP looks in line with STR +2 HP as a share of pool.');
console.log(`\nNotes: Stag swing ${STAG_SWING_MS} ms, melee only; affinity: ${JSON.stringify(AFFINITY[BOSS_ID] ?? 'none')}; buffs last the whole fight; basic attack is the free fallback.`);

// ── CSV of every scenario ──
const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
const header = 'build,spread,kind,buffs,rotation,max_hp,max_mp,defense,hits_survived,survive_s,ttk_normal_s,ttk_half_s,wins_normal,wins_half';
const csv = [header, ...rows.map((r) => [q(r.build), q(r.spread), r.kind, r.buffs, q(r.rotation), r.hp, r.mp, r.def, num(r.hitsSurvived, 2), num(r.surviveS, 1),
  Number.isFinite(r.ttkNormal) ? num(r.ttkNormal, 1) : '', Number.isFinite(r.ttkHalf) ? num(r.ttkHalf, 1) : '', r.ttkNormal < r.surviveS, r.ttkHalf < r.surviveS].join(','))].join('\n');
mkdirSync('balance-out', { recursive: true });
writeFileSync(CSV_PATH, csv + '\n');
console.log(`\nWrote ${rows.length} scenarios to ${CSV_PATH} in ${((Date.now() - T0) / 1000).toFixed(1)} s`);
