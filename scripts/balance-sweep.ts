/**
 * Build sweep (issue #226):  SWEEP=1 npm run balance   (RANK=5 for rank 5; default rank 2)
 *
 * Every Lv 10 split of the 30 points over STR / INT / AGI / SPI on a 5-point grid, plus splits that sit exactly on the
 * gates (8 / 9 on one or two stats, the rest on the grid with the remainder on one stat: 22, 21, 17, ...). Each split runs
 * with every sweep weapon it can equip (the starter weapons only where none fits) and one armor rule: per slot, the best
 * of the sim's armor (hide / linen / Sunstone Vest) it can equip. Skills, buffs and passives only where `usable` (own
 * gate + every prerequisite's gate), all at RANK; every passive it qualifies for is on.
 * Rotation search over both paths: up to 3 attacks (priority order matters) + up to 2 buffs, the real hotbar.
 * Pruning: spam each attack under the damage buffs, keep the TOP_ATTACKS best, try every ordered rotation of them (plus
 * Soul Drain rotations when Soul Drain is usable but not among them), drop skills a rotation never casts, keep the fastest
 * rotation of each of the TOP_ROTATIONS fastest distinct skill sets plus the fastest one with Soul Drain, then run those
 * under every buff set (kill + three survival runs each). A reported rotation lists only skills that fight casts.
 * Exposure is the mixed rule for every build: a bolt puts the Hero at range (RANGED_HIT_FRACTION), anything else in melee;
 * issue #240: with a wand or staff, basics (wand shots) and Root Lash keep it at range too (balance-sim `fight`).
 * Score = sqrt((DPS / best DPS) x (equal-exposure survival with Dews / best such survival)); survival is capped at
 * SURVIVE_CAP_S (alive at the cap = the cap). Writes balance-out/sweep.csv (gitignored).
 * Farm (issue #242, FARM=1): every split x weapon also clears the farm zones (scripts/balance-farm.ts). Farm rotation search:
 * each usable attack spammed under the damage buffs, every ordered rotation (up to 3) of the FARM_TOP_ATTACKS fastest, the
 * fastest of those under every buff set (up to 2), plus the build's best-score and fastest boss rotations; the fastest
 * (kills per minute) is the build's farm result. Farm columns go into the build tables and sweep.csv, plus a top list by farm speed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { FarmCtx, Farm, makeFarm } from './balance-farm';
import { farmDews, zoneTxt } from './balance-farm';

type Stat = 'STR' | 'INT' | 'AGI' | 'SPI';
type PlayerData = import('../src/systems/Player').PlayerData;
interface Fight { ttk: number; deathS: number; hpPots: number; mpPots: number; exposure: number; casts: Record<string, number> }
/** `I` is the sim's incoming-damage record; the sweep only passes it back to `fight`. */
interface Ctx<I> {
  P: typeof import('../src/systems/Player');
  Sk: typeof import('../src/systems/Skills');
  Pa: typeof import('../src/systems/Passives');
  DB: typeof import('../src/data/db').DB;
  LEVEL: number; RANK: number; pts: number; stagHp: number; SURVIVE_CAP_S: number; MAX_FIGHT_S: number;
  DEWS: { hp: number; mp: number }; DODGE_PCT: number; RANGED_HIT_FRACTION: number;
  ALL_ATTACKS: string[]; BUFFS: string[]; NEW_PASSIVES: string[]; HUNTER_PASSIVES: string[];
  usable: (p: PlayerData, id: string) => boolean;
  equipPlayer: (stats: Partial<Record<Stat, number>>, gear: string[], rank?: number) => PlayerData;
  passivesOf: (p: PlayerData) => string[];
  incoming: (p: PlayerData, buffs: string[]) => I;
  fight: (p: PlayerData, key: string, buffs: string[], order: string[], bossHp: number, inc: I, opt: { stance: 'mixed'; dews?: { hp: number; mp: number }; fraction?: number }) => Fight;
  T0: number;
  /** issue #242: FARM=1 */
  farm?: { ctx: FarmCtx; make: typeof makeFarm };
}

// ───────────── sweep config ─────────────
const STATS: Stat[] = ['STR', 'INT', 'AGI', 'SPI'];
const STEP = 5;
/** Off-grid gate values: Hunter passives (8), Sunstone Blade / Vest and Briar Staff (9). */
const GATE_VALUES = [8, 9];
const WEAPONS = ['sunstone_blade', 'briar_staff', 'magic_sword', 'steel_dagger'];
const FALLBACK_WEAPONS = ['oak_wand', 'wooden_sword']; // only for a split that can equip none of WEAPONS
const ARMOR = ['hide_cap', 'linen_cap', 'sunstone_vest', 'linen_vest', 'hide_pants', 'linen_pants', 'hide_gloves', 'linen_gloves', 'hide_boots', 'linen_boots'];
const MAX_ATTACKS = 3, MAX_BUFFS = 2;
const TOP_ATTACKS = 4; // strongest single attacks kept per build
const TOP_ROTATIONS = 3; // fastest distinct skill sets kept for the buff search (+ the fastest Soul Drain rotation)
const SOUL_DRAIN = 'soul_drain';
const RUNNERS_UP = 3; // extra rotations per build in the CSV
const TOP_PRINT = 25;
const TOP_FOR_USAGE = 50; // "how often the top builds use it"
const GAIN_QUARTER = 0.25; // passive gains: the strongest quarter (by DPS) of qualifying builds
const CSV_PATH = 'balance-out/sweep.csv';
const FARM_TOP_ATTACKS = 3; // issue #242: fastest single attacks on the farm kept for the farm rotation search
const TOP_FARM_PRINT = 25;

interface Cand {
  split: string; stats: Record<Stat, number>; weapon: string; order: string[]; buffs: string[];
  dps: number; ttk: number; hpPots: number; mpPots: number; exposure: number;
  surv: number; survEq: number; survEqNoDew: number; score: number; passives: string[]; contrib: string[]; gains: Record<string, number>;
}

export function runSweep<I>(c: Ctx<I>): void {
  const { P, Sk, Pa, DB, usable, fight, incoming } = c;
  const t0 = Date.now();
  const F = c.farm ? c.farm.make(c.farm.ctx) : undefined;
  /** issue #242: per split x weapon, its fastest farm (rotation, buffs, result). */
  const farmOf = new Map<string, { order: string[]; buffs: string[]; f: Farm }>();
  const bkey = (x: { split: string; weapon: string }) => `${x.split}|${x.weapon}`;
  let farms = 0;
  const cap = (x: number) => (Number.isFinite(x) ? x : c.SURVIVE_CAP_S);
  const splitName = (s: Record<Stat, number>) => STATS.filter((k) => s[k]).map((k) => `${k} ${s[k]}`).join(' / ');

  // ── splits ──
  const splits = new Map<string, Record<Stat, number>>();
  const addSplit = (s: Record<Stat, number>) => { if (STATS.every((k) => s[k] >= 0) && STATS.reduce((a, k) => a + s[k], 0) === c.pts) splits.set(STATS.map((k) => s[k]).join(','), s); };
  const grid: number[] = []; for (let v = 0; v <= c.pts; v += STEP) grid.push(v);
  // 5-grid splits
  for (const a of grid) for (const b of grid) for (const d of grid) addSplit({ STR: a, INT: b, AGI: d, SPI: c.pts - a - b - d });
  // gate splits: one or two stats on a gate value, the others on the grid, the remainder on one of them
  for (let mask = 1; mask < 16; mask++) {
    const gated = STATS.filter((_, i) => mask & (1 << i));
    if (gated.length > 2) continue;
    const rest = STATS.filter((k) => !gated.includes(k));
    const assigns: Partial<Record<Stat, number>>[] = gated.length === 1 ? GATE_VALUES.map((g) => ({ [gated[0]]: g })) : GATE_VALUES.flatMap((g1) => GATE_VALUES.map((g2) => ({ [gated[0]]: g1, [gated[1]]: g2 })));
    for (const as of assigns) {
      for (const remK of rest) {
        const free = rest.filter((k) => k !== remK);
        const combos = (i: number, acc: Partial<Record<Stat, number>>): void => {
          if (i === free.length) {
            const s = { STR: 0, INT: 0, AGI: 0, SPI: 0, ...as, ...acc } as Record<Stat, number>;
            s[remK] = c.pts - STATS.filter((k) => k !== remK).reduce((a, k) => a + s[k], 0);
            addSplit(s);
            return;
          }
          for (const v of grid) combos(i + 1, { ...acc, [free[i]]: v });
        };
        combos(0, {});
      }
    }
  }

  // ── gear ──
  const probe = (s: Record<Stat, number>) => c.equipPlayer(s, [], c.RANK);
  const armorFor = (p: PlayerData) => {
    const bySlot = new Map<string, string>();
    for (const id of ARMOR) {
      if (!P.canEquip(p, id).ok) continue;
      const slot = DB.gear[id].slot, cur = bySlot.get(slot);
      if (!cur || DB.gear[id].defense > DB.gear[cur].defense) bySlot.set(slot, id); // best defense; ties keep the first (hide)
    }
    return [...bySlot.values()];
  };
  const weaponsFor = (p: PlayerData) => { const w = WEAPONS.filter((id) => P.canEquip(p, id).ok); return w.length ? w : FALLBACK_WEAPONS.filter((id) => P.canEquip(p, id).ok); };

  // ── search ──
  const all: Cand[] = []; // every fully evaluated candidate
  const perBuild = new Map<string, Cand[]>(); // split|weapon -> candidates
  let kills = 0, survs = 0, builds = 0;
  const perms = (xs: string[], k: number): string[][] => {
    const out: string[][] = [];
    const go = (cur: string[]) => { if (cur.length) out.push(cur); if (cur.length === k) return; for (const x of xs) if (!cur.includes(x)) go([...cur, x]); };
    go([]);
    return out;
  };
  /** before the global score exists: the same product, un-normalised (same order as the score) */
  const byScoreRaw = (a: Cand, z: Cand) => z.dps * cap(z.survEq) - a.dps * cap(a.survEq) || z.dps - a.dps;
  const subsets = (xs: string[], k: number): string[][] => { const out: string[][] = [[]]; for (const x of xs) for (const s of [...out]) if (s.length < k) out.push([...s, x]); return out; };
  for (const s of splits.values()) {
    const p0 = probe(s);
    const armor = armorFor(p0);
    for (const w of weaponsFor(p0)) {
      builds++;
      const p = c.equipPlayer(s, [w, ...armor], c.RANK);
      const key = `sweep|${splitName(s)}|${w}`;
      const attacks = c.ALL_ATTACKS.filter((id) => usable(p, id));
      const buffs = c.BUFFS.filter((id) => usable(p, id));
      if ([...attacks, ...buffs].some((id) => !Sk.isActive(p, id))) throw new Error(`${key}: a usable skill is not active`);
      const dmgBuffs = buffs.filter((id) => id === 'rage' || id === 'spirit_flow');
      const incD = incoming(p, dmgBuffs);
      const kill = (order: string[], bs: string[], inc = incD) => { kills++; return fight(p, key, bs, order, c.stagHp, inc, { stance: 'mixed' }); };
      // A rotation as it plays: skills the fight never casts are dropped (and the fight rerun if that changes anything).
      const trimmed = (order: string[], bs: string[], inc = incD) => {
        let k = kill(order, bs, inc);
        const cast = order.filter((id) => (k.casts[id] ?? 0) > 0);
        if (cast.length < order.length) { order = cast; k = kill(order, bs, inc); }
        return { order, k };
      };
      // 1. strongest single attacks under the damage buffs
      const solo = attacks.map((id) => ({ id, ttk: kill([id], dmgBuffs).ttk })).sort((a, z) => a.ttk - z.ttk).slice(0, TOP_ATTACKS).map((x) => x.id);
      // 2. every ordered rotation of them (+ basic only; + Soul Drain rotations if it is usable but not in the top attacks),
      //    trimmed to what it casts; keep the fastest rotation of each of the TOP_ROTATIONS fastest distinct skill sets,
      //    plus the fastest rotation with Soul Drain (it trades speed for MP and HP back, so it can survive longer).
      const pool = attacks.includes(SOUL_DRAIN) && !solo.includes(SOUL_DRAIN) ? [...solo.slice(0, MAX_ATTACKS - 1), SOUL_DRAIN] : solo;
      const tried = [[], ...perms(solo, MAX_ATTACKS), ...(pool === solo ? [] : perms(pool, MAX_ATTACKS).filter((o) => o.includes(SOUL_DRAIN)))];
      const runs = tried.map((o) => { const { order, k } = trimmed(o, dmgBuffs); return { order, ttk: k.ttk }; }).sort((a, z) => a.ttk - z.ttk);
      const setKey = (o: string[]) => [...o].sort().join('+');
      const rots: { order: string[]; ttk: number }[] = [];
      const sets = new Set<string>();
      for (const r of runs) { const sk = setKey(r.order); if (sets.has(sk)) continue; sets.add(sk); rots.push(r); if (rots.length === TOP_ROTATIONS) break; }
      const sd = runs.find((r) => r.order.includes(SOUL_DRAIN));
      if (sd && !rots.some((r) => r.order.includes(SOUL_DRAIN))) rots.push(sd);
      // 3. those rotations under every buff set (up to 2): kill + survival (normal, equal exposure, equal without Dews)
      const own: Cand[] = [];
      const done = new Set<string>();
      for (const r of rots) for (const bs of subsets(buffs, MAX_BUFFS)) {
        const inc = incoming(p, bs);
        const { order, k } = trimmed(r.order, bs, inc);
        const dk = `${order.join('>')}|${bs.join('+')}`;
        if (done.has(dk)) continue; // trimming made it the same candidate as one already run
        done.add(dk);
        const sv = (fraction?: number, dews?: { hp: number; mp: number }) => { survs++; return fight(p, key, bs, order, Infinity, inc, { stance: 'mixed', fraction, dews }).deathS; };
        const ttk = k.ttk;
        own.push({ split: splitName(s), stats: s, weapon: w, order, buffs: bs, dps: Number.isFinite(ttk) ? c.stagHp / ttk : 0, ttk,
          hpPots: k.hpPots, mpPots: k.mpPots, exposure: k.exposure, surv: sv(), survEq: sv(1), survEqNoDew: sv(1, { hp: 0, mp: 0 }), score: 0,
          passives: c.passivesOf(p), contrib: [], gains: {} });
      }
      perBuild.set(key, own);
      all.push(...own);
    }
  }
  // ── issue #242: farm search per split x weapon ──
  const tf = Date.now();
  if (F) for (const cs of perBuild.values()) {
    const x0 = cs[0];
    if (!x0) continue;
    const p0 = probe(x0.stats);
    const p = c.equipPlayer(x0.stats, [x0.weapon, ...armorFor(p0)], c.RANK);
    const key = `sweep|${x0.split}|${x0.weapon}`;
    const attacks = c.ALL_ATTACKS.filter((id) => usable(p, id));
    const buffs = c.BUFFS.filter((id) => usable(p, id));
    const dmgBuffs = buffs.filter((id) => id === 'rage' || id === 'spirit_flow');
    const run = (order: string[], bs: string[]) => { farms++; return { order, buffs: bs, f: F.farm(p, key, order, bs, 'mixed') }; };
    const best = (rs: { order: string[]; buffs: string[]; f: Farm }[]) => [...rs].sort((a, z) => z.f.kpm - a.f.kpm || a.f.deaths - z.f.deaths)[0];
    const solo = attacks.map((id) => run([id], dmgBuffs)).sort((a, z) => z.f.kpm - a.f.kpm).slice(0, FARM_TOP_ATTACKS).map((r) => r.order[0]);
    const rot = best([run([], dmgBuffs), ...perms(solo, MAX_ATTACKS).map((o) => run(o, dmgBuffs))]);
    const byScoreHere = [...cs].sort(byScoreRaw)[0], fastest = [...cs].sort((a, z) => z.dps - a.dps)[0];
    farmOf.set(bkey(x0), best([rot, ...subsets(buffs, MAX_BUFFS).map((bs) => run(rot.order, bs)), run(byScoreHere.order, byScoreHere.buffs), run(fastest.order, fastest.buffs)]));
  }
  const farmS = (Date.now() - tf) / 1000;
  // ── score (global normalisation) ──
  const bestDps = Math.max(...all.map((x) => x.dps)), bestSurv = Math.max(...all.map((x) => cap(x.survEq)));
  for (const x of all) x.score = Math.sqrt((x.dps / bestDps) * (cap(x.survEq) / bestSurv));
  const byScore = (a: Cand, z: Cand) => z.score - a.score || z.dps - a.dps;
  const bests = [...perBuild.values()].map((cs) => [...cs].sort(byScore)[0]).sort(byScore);

  // ── contributions: rerun a candidate's kill with one passive off ──
  const playerOf = (x: Cand, off?: string) => {
    const p0 = probe(x.stats);
    const p = c.equipPlayer(x.stats, [x.weapon, ...armorFor(p0)], c.RANK);
    if (off) { if (c.HUNTER_PASSIVES.includes(off)) p.passiveRanks![off] = 0; else p.skillRanks[off] = 0; }
    return p;
  };
  const dpsWith = (x: Cand, off?: string, buffs = x.buffs) => {
    const p = playerOf(x, off);
    kills++;
    const t = fight(p, `sweep|${x.split}|${x.weapon}`, buffs, x.order, c.stagHp, incoming(p, buffs), { stance: 'mixed' }).ttk;
    return Number.isFinite(t) ? c.stagHp / t : 0;
  };
  const gain = (x: Cand, id: string) => {
    const off = id === 'spirit_flow' ? dpsWith(x, undefined, x.buffs.filter((b) => b !== 'spirit_flow')) : dpsWith(x, id);
    return off > 0 ? ((x.dps - off) / off) * 100 : NaN;
  };
  const csvRows: Cand[] = [];
  for (const cs of perBuild.values()) {
    const sorted = [...cs].sort(byScore);
    const seen = new Set<string>();
    // runner-ups: other rotations; one whose numbers match a kept row exactly is the same fight (a skill it never casts)
    const same = new Set<string>();
    for (const x of sorted) {
      const k = x.order.join('>'), n = `${x.buffs.join('+')}|${x.dps.toFixed(4)}|${cap(x.survEq).toFixed(2)}`;
      if (seen.has(k) || same.has(n)) continue;
      seen.add(k); same.add(n); csvRows.push(x);
      if (seen.size > RUNNERS_UP) break;
    }
    const fastest = [...cs].sort((a, z) => z.dps - a.dps || byScore(a, z))[0];
    if (fastest && !csvRows.includes(fastest)) csvRows.push(fastest); // the build's highest-DPS candidate, always in the CSV
  }
  const gainsOf = (x: Cand) => {
    if (!Object.keys(x.gains).length) for (const id of [...x.passives, ...(x.buffs.includes('spirit_flow') ? ['spirit_flow'] : [])]) x.gains[id] = gain(x, id);
    return x.gains;
  };
  for (const x of csvRows) { const g = gainsOf(x); x.contrib = x.passives.filter((id) => Math.abs(g[id]) > 0.01); }

  // ── self-check: nothing gated out anywhere ──
  for (const x of all) {
    const p = playerOf(x);
    const bad = [...x.order, ...x.buffs].filter((id) => !usable(p, id));
    const badPass = x.passives.filter((id) => !usable(p, id));
    if (bad.length || badPass.length) throw new Error(`sweep: ${x.split} ${x.weapon} uses gated-out ${[...bad, ...badPass].join(', ')}`);
  }

  // ── print ──
  const num = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
  const pad = (v: string | number, n: number) => String(v).padEnd(n);
  const surv = (v: number) => (Number.isFinite(v) ? num(v, 0) : `>${c.SURVIVE_CAP_S}`);
  const rot = (x: Cand) => x.order.join('>') || 'basic only';
  const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
  console.log(`Build sweep: Lv ${c.LEVEL}, ${c.pts} points, rank ${c.RANK} (skills + passives), ${splits.size} splits, ${builds} split x weapon builds, ${all.length} candidates`);
  console.log(`  ${c.DEWS.hp} Meadow + ${c.DEWS.mp} Clear Dews, ${c.DODGE_PCT}% dodge, ranged exposure ${c.RANGED_HIT_FRACTION} (mixed rule for every build); up to ${MAX_ATTACKS} attacks + ${MAX_BUFFS} buffs`);
  console.log(`  pruning: top ${TOP_ATTACKS} single attacks per build -> every ordered rotation (never-cast skills dropped) -> fastest of the top ${TOP_ROTATIONS} distinct skill sets + fastest Soul Drain rotation x every buff set`);
  console.log(`  score = sqrt(DPS / ${num(bestDps, 1)} x eq. survival with Dews / ${num(bestSurv, 0)} s); survival capped at ${c.SURVIVE_CAP_S} s\n`);
  // issue #242: with FARM=1 every build line also shows its fastest farm (kills/min over all zones, clear time, deaths / near, downtime %)
  const farmHead = F ? ` ${pad('farm k/min', 11)} ${pad('clear s', 8)} ${pad('d/near', 7)} ${pad('down%', 6)}` : '';
  const farmCols = (x: Cand) => { const fm = farmOf.get(bkey(x)); return !F ? '' : !fm ? ` ${pad('-', 11)} ${pad('-', 8)} ${pad('-', 7)} ${pad('-', 6)}` : ` ${pad(num(fm.f.kpm, 2), 11)} ${pad(num(fm.f.clearS, 0), 8)} ${pad(`${fm.f.deaths}/${fm.f.near}`, 7)} ${pad(num(fm.f.downPct, 1), 6)}`; };
  const head = `${pad('#', 4)} ${pad('split', 30)} ${pad('weapon', 15)} ${pad('rotation', 38)} ${pad('buffs', 22)} ${pad('dps', 6)} ${pad('kill s', 7)} ${pad('Dews H/M', 9)} ${pad('die s', 6)} ${pad('eq die', 7)} ${pad('eq no-dew', 10)} ${pad('score', 6)}${farmHead} passives that contribute`;
  const line = (x: Cand, i: number) => `${pad(i + 1, 4)} ${pad(x.split, 30)} ${pad(x.weapon, 15)} ${pad(rot(x), 38)} ${pad(x.buffs.join('+') || 'none', 22)} ${pad(num(x.dps, 1), 6)} ${pad(num(x.ttk, 1), 7)} ${pad(`${x.hpPots}/${x.mpPots}`, 9)} ${pad(surv(x.surv), 6)} ${pad(surv(x.survEq), 7)} ${pad(surv(x.survEqNoDew), 10)} ${pad(num(x.score, 3), 6)}${farmCols(x)} ${x.contrib.join(', ') || '-'}`;
  console.log(`=== Top ${TOP_PRINT} builds by score (best candidate per split x weapon) ===`);
  console.log(head);
  bests.slice(0, TOP_PRINT).forEach((x, i) => console.log(line(x, i)));
  console.log(`\n=== Top 10 by DPS ===`);
  console.log(head);
  [...all].sort((a, z) => z.dps - a.dps).slice(0, 10).forEach((x, i) => console.log(line(x, i)));
  console.log(`\n=== Top 10 by equal-exposure survival with Dews (then DPS) ===`);
  console.log(head);
  [...bests].sort((a, z) => cap(z.survEq) - cap(a.survEq) || z.dps - a.dps).slice(0, 10).forEach((x, i) => console.log(line(x, i)));
  const wBest = WEAPONS.concat(FALLBACK_WEAPONS).map((w) => ({ w, x: bests.find((b) => b.weapon === w) })).filter((v) => v.x);
  if (F) {
    console.log(`\n${F.describe()}`);
    const nz = F.zoneIds.length;
    const fr = bests.map((x) => ({ x, fm: farmOf.get(bkey(x))! })).filter((v) => v.fm).sort((a, z) => z.fm.f.kpm - a.fm.f.kpm || a.fm.f.deaths - z.fm.f.deaths);
    console.log(`\n=== Top ${TOP_FARM_PRINT} builds by farm speed (kills per minute, all ${nz} zones; boss columns = the build's best-score boss candidate) ===`);
    console.log(`${pad('#', 4)} ${pad('split', 30)} ${pad('weapon', 15)} ${pad('farm rotation', 38)} ${pad('farm buffs', 22)} ${pad('k/min', 6)} ${pad('active', 7)} ${pad('clear s', 8)} ${pad('d/near', 7)} ${pad('down%', 6)} ${pad('Dews', 16)} ${pad('boss dps', 9)} ${pad('score', 6)} per zone`);
    fr.slice(0, TOP_FARM_PRINT).forEach(({ x, fm }, i) => console.log(`${pad(i + 1, 4)} ${pad(x.split, 30)} ${pad(x.weapon, 15)} ${pad(fm.order.join('>') || 'basic only', 38)} ${pad(fm.buffs.join('+') || 'none', 22)} ${pad(num(fm.f.kpm, 2), 6)} ${pad(num(fm.f.activeKpm, 1), 7)} ${pad(num(fm.f.clearS, 0), 8)} ${pad(`${fm.f.deaths}/${fm.f.near}`, 7)} ${pad(num(fm.f.downPct, 1), 6)} ${pad(farmDews(fm.f, c.DEWS, nz), 16)} ${pad(num(x.dps, 1), 9)} ${pad(num(x.score, 3), 6)} ${zoneTxt(fm.f)}`));
    // sanity: AoE in the farm rotation vs not, and how often a farm build rests
    const AOE_IDS = ['earthbreaker', 'flame_cleave', 'root_lash', 'soul_drain', 'soul_crush', 'chain_spark', 'thorn_volley'];
    const aoe = fr.filter((v) => v.fm.order.some((id) => AOE_IDS.includes(id))), single = fr.filter((v) => !v.fm.order.some((id) => AOE_IDS.includes(id)));
    console.log(`Farm rotations with an AoE / multi-hit skill: ${aoe.length} of ${fr.length} builds, median ${num(median(aoe.map((v) => v.fm.f.kpm)), 2)} k/min (boss dps ${num(median(aoe.map((v) => v.x.dps)), 1)}); single-target: ${single.length}, median ${num(median(single.map((v) => v.fm.f.kpm)), 2)} k/min (boss dps ${num(median(single.map((v) => v.x.dps)), 1)}); top ${TOP_FARM_PRINT} by farm: ${fr.slice(0, TOP_FARM_PRINT).filter((v) => v.fm.order.some((id) => AOE_IDS.includes(id))).length} AoE`);
    console.log(`Best farm per weapon: ${WEAPONS.concat(FALLBACK_WEAPONS).map((w) => fr.find((v) => v.x.weapon === w)).filter((v) => v).map((v) => `${v!.x.weapon} ${num(v!.fm.f.kpm, 2)} k/min (${v!.x.split}, ${v!.fm.order.join('>') || 'basic only'}, ${v!.fm.buffs.join('+') || 'none'}, down ${num(v!.fm.f.downPct, 1)}%)`).join('; ')}`);
    console.log(`Downtime: median ${num(median(fr.map((v) => v.fm.f.downPct)), 1)}%, ${fr.filter((v) => v.fm.f.downPct > 10).length} builds over 10% (briar_staff median ${num(median(fr.filter((v) => v.x.weapon === 'briar_staff').map((v) => v.fm.f.downPct)), 1)}%); deaths in ${fr.filter((v) => v.fm.f.deaths > 0).length} builds, near-deaths in ${fr.filter((v) => v.fm.f.near > 0).length}`);
  }
  console.log(`\nBest per weapon: ${wBest.map((v) => `${v.w} ${num(v.x!.score, 3)} (${v.x!.split}, ${num(v.x!.dps, 0)} dps)`).join('; ')}`);

  // ── passives and Spirit Flow: usage in the top builds, DPS gain on builds that can take them ──
  console.log(`\n=== Passives and Spirit Flow (rank ${c.RANK}): use in the top ${TOP_FOR_USAGE} builds, DPS gain on the strongest quarter (by DPS) of builds that qualify ===`);
  console.log(`${pad('passive', 18)} ${pad('gate', 16)} ${pad(`top ${TOP_FOR_USAGE}: used`, 13)} ${pad('qualify', 13)} ${pad('best gain', 10)} ${pad('median gain', 12)} ${pad(`top ${TOP_FOR_USAGE} best/med`, 18)} best on (its dps with the passive)`);
  const top = bests.slice(0, TOP_FOR_USAGE);
  const fails: string[] = [];
  for (const id of [...c.NEW_PASSIVES, 'spirit_flow']) {
    const g = c.HUNTER_PASSIVES.includes(id) ? Pa.gateOf(id) : P.gateFor('skill', id);
    const gateTxt = g ? `${g.level > 1 ? `Lv ${g.level} ` : ''}${g.stat ? `${g.value} ${g.stat}` : ''}` : '-';
    const used = top.filter((x) => (id === 'spirit_flow' ? x.buffs.includes(id) : x.contrib.includes(id))).length;
    // Builds that qualify: each split x weapon at its fastest candidate (with Spirit Flow up, for Spirit Flow).
    const rows = [...perBuild.values()].map((cs) => [...cs].filter((x) => (id === 'spirit_flow' ? x.buffs.includes(id) : x.passives.includes(id))).sort((a, z) => z.dps - a.dps)[0]).filter((x): x is Cand => !!x);
    // Only the strongest quarter by DPS: MP-starved builds sit on a cliff where any change looks huge.
    const strong = [...rows].sort((a, z) => z.dps - a.dps).slice(0, Math.ceil(rows.length * GAIN_QUARTER));
    const gains = strong.map((x) => ({ x, g: gainsOf(x)[id] }));
    const bestG = gains.reduce((a, z) => (z.g > a.g ? z : a), { x: undefined as Cand | undefined, g: -Infinity });
    // the same gain on the top builds that qualify (their own best-score candidate), so a weak build's cliff does not hide it
    const topG = top.filter((x) => (id === 'spirit_flow' ? x.buffs.includes(id) : x.passives.includes(id))).map((x) => gainsOf(x)[id]);
    const topTxt = topG.length ? `+${num(Math.max(...topG), 1)}% / +${num(median(topG), 1)}%` : '-';
    console.log(`${pad(id, 18)} ${pad(gateTxt, 16)} ${pad(`${used}/${top.length}`, 13)} ${pad(`${strong.length} of ${rows.length}`, 13)} ${pad(`+${num(bestG.g, 1)}%`, 10)} ${pad(`+${num(median(gains.map((v) => v.g)), 1)}%`, 12)} ${pad(topTxt, 18)} ${bestG.x ? `${bestG.x.split}, ${bestG.x.weapon}, ${rot(bestG.x)}, ${bestG.x.buffs.join('+') || 'none'} (${num(bestG.x.dps, 0)} dps)` : '-'}`);
    if (!(bestG.g > 0)) fails.push(id);
  }
  console.log(`'used' = the passive changes that build's numbers (Spirit Flow: on its bar); gain = the build's fastest rotation with it vs the same without it.`);
  console.log(`'qualify' = builds measured (the strongest ${GAIN_QUARTER * 100}% by DPS) of builds that qualify; weaker, MP-starved builds are left out because a small change there moves the fight past the point where the Clear Dews run out.`);
  console.log(`Self-check: no swept candidate uses a gated-out skill, buff or passive (${all.length} checked); ${fails.length ? `passives with NO effect anywhere: ${fails.join(', ')}` : 'every passive and Spirit Flow changes DPS on at least one build'}.`);

  // ── CSV ──
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const fin = (v: number) => (Number.isFinite(v) ? num(v, 1) : '');
  const csvHead = 'rank_in_build,score,STR,INT,AGI,SPI,weapon,rotation,buffs,passives_contributing,passive_gains,passives_learned,dps,kill_s,hp_dews,mp_dews,exposure,survive_dews_s,survive_eq_dews_s,survive_eq_nodew_s'
    + (F ? `,farm_rotation,farm_buffs,farm_kpm,farm_active_kpm,farm_clear_s,farm_deaths,farm_near,farm_downtime_pct,farm_hp_dews,farm_mp_dews,${F.zoneIds.flatMap((z) => [`${z}_kpm`, `${z}_clear_s`, `${z}_deaths`, `${z}_near`, `${z}_downtime_pct`, `${z}_hp_dews`, `${z}_mp_dews`]).join(',')}` : '');
  /** issue #242: the build's farm columns (same on every row of one split x weapon) */
  const farmCsv = (x: Cand) => {
    if (!F) return [];
    const fm = farmOf.get(bkey(x));
    if (!fm) return Array(10 + F.zoneIds.length * 7).fill('');
    return [q(fm.order.join('>') || 'basic only'), fm.buffs.join('+') || 'none', num(fm.f.kpm, 2), num(fm.f.activeKpm, 2), fin(fm.f.clearS), fm.f.deaths, fm.f.near, num(fm.f.downPct, 1), fm.f.hpDews, fm.f.mpDews,
      ...F.zoneIds.flatMap((z) => { const v = fm.f.zones[z]; return [num(v.kpm, 2), fin(v.clearS), v.deaths, v.near, num(v.downPct, 1), v.hpDews, v.mpDews]; })];
  };
  const lines: string[] = [];
  const rankIn = new Map<Cand, number>();
  for (const cs of perBuild.values()) [...cs].sort(byScore).forEach((x, i) => rankIn.set(x, i + 1));
  const ordered = [...csvRows].sort((a, z) => byScore(bests.find((b) => b.split === a.split && b.weapon === a.weapon)!, bests.find((b) => b.split === z.split && b.weapon === z.weapon)!) || byScore(a, z));
  for (const x of ordered) lines.push([rankIn.get(x), num(x.score, 4), x.stats.STR, x.stats.INT, x.stats.AGI, x.stats.SPI, x.weapon, q(rot(x)), x.buffs.join('+') || 'none',
    q(x.contrib.join('+')), q(Object.entries(x.gains).map(([id, g]) => `${id} ${Number.isFinite(g) ? `${g >= 0 ? '+' : ''}${g.toFixed(1)}%` : '-'}`).join('; ')), q(x.passives.join('+')), num(x.dps, 2), fin(x.ttk), x.hpPots, x.mpPots, num(x.exposure, 3), fin(x.surv), fin(x.survEq), fin(x.survEqNoDew), ...farmCsv(x)].join(','));
  mkdirSync('balance-out', { recursive: true });
  writeFileSync(CSV_PATH, [csvHead, ...lines].join('\n') + '\n');
  console.log(`\nWrote ${lines.length} rows (${perBuild.size} builds: best + up to ${RUNNERS_UP} runner-up rotations + the highest-DPS candidate) to ${CSV_PATH}`);
  if (F) console.log(`Farm: ${farms} farm runs (x ${F.zoneIds.length} zones) in ${farmS.toFixed(1)} s`);
  console.log(`Sweep: ${kills} kill fights + ${survs} survival runs in ${((Date.now() - t0) / 1000).toFixed(1)} s (total ${((Date.now() - c.T0) / 1000).toFixed(1)} s)`);
}
