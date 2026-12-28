/**
 * Manual balance sim: Lv 10 builds vs the Hollow Stag.   Run:  npm run balance
 *
 * On demand only. Not part of `npm run verify`, not a vitest test (it lives outside tests/ and has no *.test.ts name), not in CI.
 * It imports the real game code (Player stats, Skills, Combat) and the real data/*.json; no formula is reimplemented here.
 * Expected values come from seeded Monte-Carlo runs of the real `computeHit` / `incomingDamage`, so the output is repeatable.
 *
 * Simplifications (edit the config or the notes printed at the end): the Stag trades blows in melee at one swing per
 * STAG_SWING_MS and never leaves the Hero's reach; Stag stagger / knockback / Hero dodging are ignored; no potions, no
 * passives, no gear affixes; Thorn Volley counts all 3 thorns as hits; burns add 35% of the hit once per cast.
 */

// ───────────────────────────── CONFIG: tweak and rerun ─────────────────────────────
const LEVEL = 10;
const RANK_CAP = 2; // every skill trained to this rank
const BOSS_ID = 'hollow_stag';
const HP_CASES = [{ name: 'normal HP', mul: 1 }, { name: 'quest half-HP', mul: 0.5 }]; // 0.5 = Quests.STAG_QUEST_HP_MUL
const SAMPLES = 3000; // seeded samples per expected value
const STAG_SWING_MS = 1500; // sweep wind-up ~650 ms + rest 700-1100 ms (HollowStag.ts); charge/stomp average out near x1.0
const MAX_FIGHT_S = 600;

const WARRIOR_SKILLS = ['power_strike', 'earthbreaker', 'flame_cleave', 'soul_drain', 'soul_crush', 'rage', 'dig_in'];
const MAGE_SKILLS = ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark', 'root_lash', 'mana_shield', 'spirit_flow'];

interface Variant { name: string; stats: Partial<Record<'STR' | 'INT' | 'AGI' | 'SPI', number>> }
interface Build { name: string; skills: string[]; gear: string[]; variants: Variant[] }
// Stat points at Lv 10 = player_points_per_level x level (30). Each variant must spend them all (checked below).
const BUILDS: Build[] = [
  { name: 'Warrior (STR)', skills: WARRIOR_SKILLS,
    gear: ['sunstone_blade', 'hide_cap', 'sunstone_vest', 'hide_pants', 'hide_gloves', 'hide_boots'],
    variants: [
      { name: 'all STR', stats: { STR: 30 } },
      { name: 'STR 22 / SPI 8', stats: { STR: 22, SPI: 8 } },
      { name: 'STR 18 / AGI 12', stats: { STR: 18, AGI: 12 } },
    ] },
  { name: 'Magician (INT/SPI)', skills: MAGE_SKILLS,
    gear: ['briar_staff', 'linen_cap', 'linen_vest', 'linen_pants', 'linen_gloves', 'linen_boots'],
    variants: [
      { name: 'all INT', stats: { INT: 30 } },
      { name: 'INT 20 / SPI 10', stats: { INT: 20, SPI: 10 } },
      { name: 'INT 15 / STR 10 / SPI 5', stats: { INT: 15, STR: 10, SPI: 5 } },
    ] },
  { name: 'Hybrid (STR+INT)', skills: [...WARRIOR_SKILLS, ...MAGE_SKILLS],
    gear: ['magic_sword', 'hide_cap', 'sunstone_vest', 'linen_pants', 'hide_gloves', 'linen_boots'],
    variants: [
      { name: 'STR 15 / INT 15', stats: { STR: 15, INT: 15 } },
      { name: 'STR 12 / INT 12 / SPI 6', stats: { STR: 12, INT: 12, SPI: 6 } },
      { name: 'STR 20 / INT 10', stats: { STR: 20, INT: 10 } },
    ] },
];
// ───────────────────────────────────────────────────────────────────────────────────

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

const stag = DB.monsters[BOSS_ID];
const feel = MONSTER_FEEL[BOSS_ID];
const stagEva = feel.eva * MONSTER_SCALE.evaBaseMul + stag.level * MONSTER_SCALE.evaPerLevel;
const stagAcc = feel.acc + stag.level * MONSTER_SCALE.accPerLevel;

/** Run fn with a seeded Math.random so the real (random) combat functions give repeatable averages. */
function seeded<T>(seed: number, fn: () => T): T {
  const orig = Math.random;
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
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
    p.equipment[DB.gear[id].slot as P.EquipSlot] = g.uid;
  }
  const w = p.gearItems[p.equipment.weapon!];
  if (extra.mpAffix) w.affixes.push({ stat: 'mp', value: extra.mpAffix } as never);
  if (extra.hpAffix) w.affixes.push({ stat: 'hp', value: extra.hpAffix } as never);
  for (const id of [...new Set(b.skills)]) p.skillRanks[id] = RANK_CAP;
  p.hp = P.maxHp(p); p.mp = P.maxMp(p);
  return p;
}

// ── incoming: what the Stag does to the player ──
function incoming(p: PlayerData, buffs: string[]) {
  const rageDef = buffs.includes('rage') ? Sk.rageFlat(RANK_CAP).def : 0;
  const dig = buffs.includes('dig_in');
  const shield = buffs.includes('mana_shield') ? Sk.manaShieldPct(p) : 0;
  const def = C.levelDefense(Math.max(0, P.defense(p) * (dig ? 1.5 : 1) - rageDef), stag.level, p.level);
  const avg = seeded(11, () => {
    let s = 0;
    for (let i = 0; i < SAMPLES; i++) {
      let d = C.incomingDamage(C.rollMonsterAttack(stag.attack, stag.attack_min, stag.attack_max), def, 0, stag.level, p.level);
      if (shield && d > 0) d = Math.max(1, d - Math.floor((d * shield) / 100)); // same as WorldScene.monsterSwings
      s += d;
    }
    return s / SAMPLES;
  });
  const hitPct = C.hitChance(stagAcc, P.evasion(p), stag.level, p.level, HIT_MONSTER);
  const hits = P.maxHp(p) / avg;
  return { def, avg, hitPct, hits, secs: (hits / (hitPct / 100)) * (STAG_SWING_MS / 1000) };
}

// ── outgoing: expected damage of one cast on the Stag ──
interface Act { id: string; mp: number; cdMs: number; dmg: number; gapMs: number; heal: number; mpBack: number }
function actions(p: PlayerData, buffs: string[]): Act[] {
  const rageAtk = buffs.includes('rage') ? Sk.rageFlat(RANK_CAP).atk : 0;
  const hitP = C.hitChance(P.accuracy(p), stagEva, p.level, stag.level, HIT) / 100;
  const crit = P.critChance(p);
  const cdMul = isTwoHanded(p.equipment.weapon ? p.gearItems[p.equipment.weapon].itemId : undefined) ? TWO_HAND_CD_MUL : 1;
  const per = (atk: number, mul: number, school: string | undefined) => seeded(7, () => {
    const aff = C.affinityOf(BOSS_ID, school as never);
    let s = 0;
    for (let i = 0; i < SAMPLES; i++) {
      let d = C.computeHit(atk + rageAtk, mul, stag.defense, crit, 0, p.level, stag.level).dmg;
      if (aff === 'weak') d = C.weakDamage(d);
      if (aff === 'immune') d = 0;
      s += Math.round(d * (1 + P.schoolDamagePct(p, school ?? 'basic') / 100));
    }
    return (s / SAMPLES) * hitP;
  });
  const out: Act[] = [{ id: 'basic', mp: 0, cdMs: 0, gapMs: P.attackIntervalMs(p), dmg: per(P.attack(p), 1, undefined), heal: 0, mpBack: 0 }];
  for (const id of Object.keys(p.skillRanks)) {
    const s = Sk.skill(id);
    if (!s || !s.damage_multiplier) continue;
    const mul = Sk.damageMul(id, RANK_CAP), school = SKILL_SCHOOL[id];
    const atk = ['soul_drain', 'soul_crush'].includes(id) ? P.spiritAttack(p) : ['magic_bolt', 'fire_bolt', 'thorn_volley', 'chain_spark'].includes(id) ? P.magicAttack(p) : P.attack(p);
    let dmg = per(atk, mul, school) * (id === 'thorn_volley' ? 3 : 1);
    if (id === 'fire_bolt' || id === 'flame_cleave') dmg *= 1.35; // burn: 35% of the hit, spread over the DoT
    out.push({ id, mp: s.mp_cost, cdMs: Sk.cooldownOf(id) * cdMul, gapMs: SWING_LOCK_MS, dmg, heal: id === 'soul_drain' ? dmg * 0.15 : 0, mpBack: id === 'soul_drain' ? dmg * 0.06 : 0 });
  }
  return out;
}

/** Time-step the fight (20 ms) with one priority rule; returns seconds / casts, or null if the Stag is not dead in MAX_FIGHT_S. */
function fight(p: PlayerData, buffs: string[], hp: number) {
  const acts = actions(p, buffs);
  const regenMul = buffs.includes('spirit_flow') ? Sk.spiritFlow(RANK_CAP).regenMul : 1;
  const regen = P.mpRegenPerSec(p) * regenMul;
  const buffMp = buffs.reduce((a, id) => a + (Sk.skill(id)?.mp_cost ?? 0), 0);
  const policies: ((a: Act) => number)[] = [(a) => a.dmg, (a) => a.dmg / Math.max(a.gapMs, a.cdMs || 1), (a) => a.dmg / (a.mp + 3)];
  let best: { s: number; casts: number; mpUsed: number; note: string } | null = null;
  for (const [pi, score] of policies.entries()) {
    let t = buffs.length * SWING_LOCK_MS, mp = P.maxMp(p) - buffMp, left = hp, casts = 0, mpUsed = buffMp, next = t;
    const ready: Record<string, number> = {};
    if (mp < 0) continue;
    for (; t < MAX_FIGHT_S * 1000 && left > 0; t += 20) {
      mp = Math.min(P.maxMp(p), mp + (regen * 20) / 1000);
      if (t < next) continue;
      const pick = acts.filter((a) => (ready[a.id] ?? 0) <= t && mp >= a.mp).sort((a, b) => score(b) - score(a))[0];
      if (!pick) continue;
      mp -= pick.mp; mpUsed += pick.mp; left -= pick.dmg; mp = Math.min(P.maxMp(p), mp + pick.mpBack);
      ready[pick.id] = t + pick.cdMs; next = t + pick.gapMs; casts++;
    }
    if (left <= 0 && (!best || t < best.s * 1000)) best = { s: t / 1000, casts, mpUsed, note: ['dmg', 'dps', 'mp-eff'][pi] };
  }
  return best;
}

const LOADOUTS = (skills: string[]) => {
  const has = (...ids: string[]) => ids.filter((i) => skills.includes(i));
  return [
    { name: 'no buffs', buffs: [] as string[] },
    { name: 'offense', buffs: has('rage', 'spirit_flow') },
    { name: 'defense', buffs: has('dig_in', 'mana_shield') },
    { name: 'all', buffs: has('rage', 'spirit_flow', 'dig_in', 'mana_shield') },
  ].filter((l, i, a) => (i === 0 || l.buffs.length) && a.findIndex((x) => x.buffs.join() === l.buffs.join()) === i);
};

const pad = (s: string | number, n: number) => String(s).padEnd(n);
const num = (x: number, d = 1) => x.toFixed(d);
const gearLine = (b: Build) => b.gear.map((id) => `${DB.items[id]?.name ?? id}`).join(', ');

// ── report ──
const pts = f('player_points_per_level') * LEVEL;
console.log(`Balance sim: Lv ${LEVEL} vs ${stag.name} (HP ${stag.hp}, DEF ${stag.defense}, ATK ${stag.attack_min}-${stag.attack_max}, hit ${num(C.hitChance(stagAcc, 0, 10, 10, HIT_MONSTER), 0)}% base), skills capped at rank ${RANK_CAP}, ${pts} stat points`);
for (const b of BUILDS) {
  console.log(`\n=== ${b.name} ===`);
  console.log(`Gear (mid rolls): ${gearLine(b)}`);
  for (const v of b.variants) {
    const spent = Object.values(v.stats).reduce((a, n) => a + (n ?? 0), 0);
    if (spent !== pts) throw new Error(`${b.name} / ${v.name} spends ${spent} points, expected ${pts}`);
    const p = makePlayer(b, v);
    for (const id of b.gear) { const c = P.canEquip(p, id); if (!c.ok) console.log(`  ! ${v.name}: ${id} ${c.reason}`); }
    console.log(`\n${v.name}: HP ${P.maxHp(p)}  MP ${P.maxMp(p)}  DEF ${P.defense(p)}  ATK ${P.attack(p)} / MATK ${P.magicAttack(p)} / SPIRIT ${P.spiritAttack(p)}  MP/s ${num(P.mpRegenPerSec(p), 2)}  EVA ${num(P.evasion(p), 0)}`);
    console.log(`  ${pad('loadout', 10)} ${pad('Stag hit%', 10)} ${pad('hits to die', 12)} ${pad('survive s', 10)} | ${HP_CASES.map((h) => pad(`kill ${h.name} (casts, s)`, 30)).join(' ')} verdict`);
    for (const l of LOADOUTS(b.skills)) {
      const inc = incoming(p, l.buffs);
      const cells = HP_CASES.map((h) => { const r = fight(p, l.buffs, stag.hp * h.mul); return { h, r }; });
      const verdict = cells.map(({ h, r }) => `${h.mul === 1 ? 'full' : 'half'}:${r ? (r.s < inc.secs ? 'WIN' : 'LOSE') : 'no-kill'}`).join(' ');
      console.log(`  ${pad(l.name, 10)} ${pad(num(inc.hitPct, 0) + '%', 10)} ${pad(num(inc.hits) + ` (${num(inc.avg)}/hit)`, 12)} ${pad(num(inc.secs, 0), 10)} | ${cells.map(({ r }) => pad(r ? `${r.casts} casts, ${num(r.s)}s [${r.note}]` : `> ${MAX_FIGHT_S}s`, 30)).join(' ')} ${verdict}`);
    }
  }
}

// ── attribute value: +1 point of each stat on each build's first variant ──
console.log('\n=== Attribute value: +1 point (first variant of each build, best offense+defense loadout) ===');
console.log(`${pad('build', 20)} ${pad('stat', 5)} ${pad('+HP', 4)} ${pad('+MP', 4)} ${pad('+DEF', 5)} ${pad('eff. HP (survive s)', 22)} ${pad('kill s full / half', 24)} (negative kill delta = faster)`);
const mpVsHp: string[] = [];
for (const b of BUILDS) {
  const v = b.variants[0];
  const buffs = LOADOUTS(b.skills).at(-1)!.buffs;
  const measure = (p: PlayerData) => ({ surv: incoming(p, buffs).secs, k: HP_CASES.map((h) => fight(p, buffs, stag.hp * h.mul)?.s ?? NaN), hp: P.maxHp(p), mp: P.maxMp(p), def: P.defense(p) });
  const base = measure(makePlayer(b, v));
  for (const st of ['STR', 'INT', 'SPI', 'AGI'] as const) {
    const m = measure(makePlayer(b, { ...v, stats: { ...v.stats, [st]: (v.stats[st] ?? 0) + 1 } }));
    const pc = (a: number, z: number) => `${a - z >= 0 ? '+' : ''}${num(((a - z) / z) * 100, 1)}%`;
    console.log(`${pad(b.name, 20)} ${pad('+1 ' + st, 5)} ${pad(m.hp - base.hp, 4)} ${pad(m.mp - base.mp, 4)} ${pad(m.def - base.def, 5)} ${pad(`${pc(m.surv, base.surv)} (${num(m.surv - base.surv, 1)}s)`, 22)} ${pad(`${pc(m.k[0], base.k[0])} / ${pc(m.k[1], base.k[1])}`, 24)}`);
  }
  // Isolate the pools: +2 HP (what 1 STR gives) vs +5 MP (what 1 INT gives), with no attack change.
  const hpOnly = measure(makePlayer(b, v, { hpAffix: f('hp_per_str') }));
  const mpOnly = measure(makePlayer(b, v, { mpAffix: f('mp_per_int') }));
  mpVsHp.push(`${pad(b.name, 20)} +${f('hp_per_str')} max HP = ${((f('hp_per_str') / base.hp) * 100).toFixed(1)}% HP pool, survive ${((hpOnly.surv / base.surv - 1) * 100).toFixed(1)}%   |   +${f('mp_per_int')} max MP = ${((f('mp_per_int') / base.mp) * 100).toFixed(1)}% MP pool, kill time ${((mpOnly.k[0] / base.k[0] - 1) * 100).toFixed(1)}% (full) / ${((mpOnly.k[1] / base.k[1] - 1) * 100).toFixed(1)}% (half)`);
}
console.log('\n=== INT +5 MP vs STR +2 HP (pool effect only, attack bonus excluded) ===');
mpVsHp.forEach((l) => console.log(l));
const ratio = (f('mp_per_int') / P.maxMp(makePlayer(BUILDS[0], BUILDS[0].variants[0]))) / (f('hp_per_str') / P.maxHp(makePlayer(BUILDS[0], BUILDS[0].variants[0])));
console.log(`\nFLAG: raw numbers, 1 INT adds ${f('mp_per_int')} MP vs 1 STR ${f('hp_per_str')} HP. As a share of its own pool, a point of INT grows MP ${num(ratio, 1)}x faster than a point of STR grows HP (Warrior all-STR baseline).`);
console.log(ratio > 3 ? '>> INT +5 MP LOOKS OUT OF LINE: the MP pool grows much faster per point than the HP pool, and extra MP buys little kill-time unless the build is MP-starved (see the kill-time % above).'
  : '>> INT +5 MP looks in line with STR +2 HP as a share of pool.');
console.log(`\nNotes: Stag swing ${STAG_SWING_MS} ms, melee only; weak/immune: ${JSON.stringify(AFFINITY[BOSS_ID] ?? 'none')}; kill times assume buffs last the fight (60 s); rotations are the best of 3 priority rules (dmg, dmg/s, dmg/MP) with basic attack as the free fallback.`);
