/**
 * Farming benchmark (issue #242):  FARM=1 npm run balance   /   FARM=1 SWEEP=1 npm run balance   (ZONE=briar_trail: one zone)
 *
 * Boss DPS on the Hollow Stag hides AoE and mana sustain, so this clears real zones next to it. Pure expected-value math on
 * the same pieces as the boss sim: the sim's `actions` (real computeHit / hit chance / affinity / skillDamagePct / Pa.meleeAttack,
 * now per target monster), the real recoveries and cooldowns, Dews, dodge, exposure and passives. No random, no Phaser.
 *
 * Zone = the area's real roster: map_layout spawn_counts split over AREAS[area].spawnZones with the game's splitCount /
 * zoneBounds, placed like WorldScene (evenly over each zone's x-range, on its ledge height). Bosses (is_boss) and named quest
 * spawns (namedSpawns, not in spawnZones) are left out. Every mob is killed once; time to clear = travel + fights + rest.
 * Route: the ground tier left to right, then each higher tier in turn, alternating direction. Issue #253: every pull is
 * exactly PULL_SIZE (3) consecutive mobs on that route, whatever their type or tier (the last pull takes what is left). The
 * Hero walks to the pull's first mob, gathers the rest along the route and fights the pack at the last one's spot. Travel =
 * horizontal distance at ASSUME.playerSpeed + vertical distance at the climb speed (scenes/world/player.ts CLIMB.speed).
 * Pull fight: event-driven, like the boss `fight`. Single-target actions (basics, Power Strike, Magic / Fire Bolt) hit the
 * front mob; Thorn Volley's 3 thorns each hit the front mob still alive (a thorn that kills passes the rest on); Chain
 * Spark hits the front mob, then jumps to up to BOLT.chainJumps others at BOLT.chainFalloff per jump; Earthbreaker, Root
 * Lash, Soul Drain and Soul Crush hit every mob in the pull (castStrike `aoe` / `wide`; the pack stands within their 80-110 px
 * reach). Flame Cleave joins them only while its skills.json effect still says wide / AoE (Searing Slash, PR #252, is
 * single-target): `hitsPull`.
 * Burns (Fire Bolt, Flame Cleave) go on every mob hit that survives; Soul Drain siphons from every target.
 * Mob attacks: each alive mob swings on its expected AI cycle (Monster.ts state machine with AI / RANGED timings and the
 * mob's wind-up; feints land nothing), expected damage per swing = hit chance x (1 - dodge) x avg hit (real incomingDamage,
 * level defense). Melee mobs reach a ranged Hero only RANGED_HIT_FRACTION of the time (the boss rule); ranged mobs always.
 * Ignored: stagger / stun / knockback (they would favour fast and stunning hits), hit-stop, the walk into reach.
 * Regen: MP always (mpRegenPerSec, x Spirit Flow while it is up); HP only out of combat, REGEN.delayMs after the last
 * fight, at hpRegenPerSec. Between pulls the Hero rests (downtime) when HP < REST.hpBelow (to REST.hpTo) or, if the
 * rotation or buffs cost MP, MP < REST.mpBelow (to REST.mpTo); under those thresholds it first drinks Dews (PR #244), and
 * rests only if they run out. In fights Dews follow the boss rule. DEWS per zone run.
 * Buffs: recast at a pull's start once expired and off cooldown (real duration_s, Sk.cooldownFor, MP cost, no recovery);
 * Mana Shield then refills its layer. They hold for the whole pull. A death costs the respawn beat + the walk back from the
 * zone entrance; the Hero returns full and the pull's mobs keep their HP. A pull longer than PULL_CAP_S fails the zone.
 */
import { writeFileSync } from 'node:fs';
import { AREAS } from '../src/world/areas';
import { splitCount, zoneBounds } from '../src/world/surface';
import { ASSUME, AI, RANGED, REGEN, MONSTER_FEEL, MONSTER_SCALE, HIT_MONSTER, TILE } from '../src/data/assumptions';
import { nextChainStep, chainRecoveryMs } from '../src/systems/combatFeel';
import { weaponClassOf } from '../src/systems/weaponClass';

type PlayerData = import('../src/systems/Player').PlayerData;
interface Act { id: string; kind: 'basic' | 'swing' | 'bolt' | 'strike'; mp: number; cdMs: number; dmg: number; burnS: number; mpBack: number; hpBack: number; n: number; jumps: number[] }
export interface FarmCtx {
  P: typeof import('../src/systems/Player');
  Sk: typeof import('../src/systems/Skills');
  C: typeof import('../src/systems/Combat');
  DB: typeof import('../src/data/db').DB;
  actions: (p: PlayerData, rage: boolean, flow: boolean, key: string, target?: string) => { acts: Act[]; intervalMs: number };
  DEWS: { hp: number; mp: number; hpBelowPct: number }; DEW: { hp: number; mp: number };
  DODGE_PCT: number; RANGED_HIT_FRACTION: number; BOLT_RECOVERY_MS: number; STRIKE_RECOVERY_MS: number;
}
export type Stance = 'melee' | 'ranged' | 'mixed';

/**
 * issue #245: nothing in the rotation is ready and affordable. A real player waits for the next skill instead of
 * swinging a basic whose recovery (500-1000 ms) pushes that skill back, unless the basic out-damages the delay
 * (delay x `rate`, the fight's damage per ms so far). A basic that ends before the next skill is free and always swung;
 * with no skill coming (none in the rotation, or never affordable) the Hero swings. Returns when to look again (always
 * after `t`; `potAt` = when a pending Clear Dew lands), or undefined = swing the basic.
 */
export function holdUntil(o: { t: number; mp: number; maxMp: number; regenMs: number; skills: readonly { id: string; mp: number }[]; readyAt: (id: string) => number; basicDmg: number; basicRecMs: number; rate: number; potAt: () => number | undefined }): number | undefined {
  let tw = Infinity;
  for (const s of o.skills) {
    const tMp = o.mp >= s.mp ? o.t : s.mp <= o.maxMp && o.regenMs > 0 ? o.t + (s.mp - o.mp) / o.regenMs : Infinity;
    tw = Math.min(tw, Math.max(o.readyAt(s.id), tMp));
  }
  if (!Number.isFinite(tw) || o.t + o.basicRecMs <= tw || o.basicDmg >= (o.t + o.basicRecMs - tw) * o.rate) return undefined;
  return Math.max(o.t + 1, Math.ceil(Math.min(tw, o.potAt() ?? Infinity)));
}

// ───────────── farm config ─────────────
/** issue #253: the Lv 10-12 zones (was Meadow East / Briar Trail / Veil Glade, issue #242); ZONE=<id> runs one. */
export const FARM_ZONES = ['pilgrims_road', 'sunlit_ridge', 'weeping_grotto'];
const PULL_SIZE = 3; // issue #253: every pull is 3 consecutive route mobs
const CLIMB_SPEED = 120; // px/s, scenes/world/player.ts CLIMB.speed (not exported: that module loads Phaser)
const REST = { hpBelow: 0.5, hpTo: 0.9, mpBelow: 0.3, mpTo: 0.9 };
const PULL_CAP_S = 120;
const NEAR_DEATH = 0.2; // a pull whose lowest HP is under this share of max HP (and no death) is a near-death
const FEINT_SPLIT = { hit: 1 - AI.feintChance, feint: AI.feintChance };
/** Spells whose hit lands on every mob in the pull (castStrike `aoe` / `wide`). */
const AOE = ['earthbreaker', 'root_lash', 'soul_drain', 'soul_crush'];
/**
 * issue #253: does `id` hit the whole pull? Flame Cleave's wide swing follows its skills.json effect, so the sim turns it
 * single-target by itself when PR #252 (Searing Slash) rewrites that row.
 */
export const hitsPull = (Sk: FarmCtx['Sk'], id: string) => AOE.includes(id) || (id === 'flame_cleave' && /wide|aoe/i.test(Sk.skill(id)?.effect ?? ''));
/** Skills that hit more than one mob of a pull (whole pull, Chain Spark's jumps, Thorn Volley's passed-on thorns). */
export const multiHit = (Sk: FarmCtx['Sk'], id: string) => hitsPull(Sk, id) || id === 'chain_spark' || id === 'thorn_volley';
const BUFF_IDS = ['rage', 'dig_in', 'mana_shield', 'spirit_flow'];
// ────────────────────────────────────────

const mean = (r: [number, number]) => (r[0] + r[1]) / 2;
/**
 * Expected ms between a mob's swings (Monster.ts): approach delay + odd pause share + wind-up, then a strike (recover, then
 * back-off + idle / circle hop / idle) or a feint (short back-off + idle). Ranged: the shot cooldown runs from the shot.
 */
export function swingCycleMs(id: string, ranged: boolean): number {
  const feel = MONSTER_FEEL[id] ?? MONSTER_FEEL.default;
  const wind = mean(feel.windupMs), idle = mean(AI.idlePauseMs), repo = mean(AI.repositionMs);
  if (ranged) return mean(RANGED.cooldownMs) + wind;
  const circle = 250 + 300; // the hop (250 ms) and landing back in reach
  const pre = mean(AI.approachDelayMs) + AI.oddPauseChance * mean(AI.oddPauseMs) + wind;
  const afterStrike = mean(AI.recoverMs) + AI.backOffChance * (repo + idle + repo * AI.backOffSpeedMul / AI.chaseSpeedMul)
    + AI.circleChance * circle + (1 - AI.backOffChance - AI.circleChance) * idle;
  const afterFeint = repo * 0.6 + idle;
  return pre + FEINT_SPLIT.hit * afterStrike + FEINT_SPLIT.feint * afterFeint;
}

interface Spot { id: string; x: number; y: number }
interface Pull { mobs: Spot[]; x: number; y: number } // x / y = where the pack is fought (the last mob's spot)
interface Layout { area: string; name: string; startX: number; pulls: Pull[]; mobs: number; roster: string }
const layouts = new Map<string, Layout>();
/** The zone's mobs, placed as WorldScene places them (mid-slot of each zone stretch, no jitter), grouped into pulls on the route. */
export function layoutOf(DB: FarmCtx['DB'], area: string): Layout {
  const hit = layouts.get(area);
  if (hit) return hit;
  const geo = AREAS[area], row = DB.areas[area];
  if (!geo || !row) throw new Error(`farm: unknown area ${area}`);
  const spots: Spot[] = [];
  const roster: string[] = [];
  for (const [mid, count] of Object.entries(row.spawns as Record<string, number>)) {
    const zones = geo.spawnZones[mid];
    if (!zones || DB.monsters[mid]?.is_boss) continue; // bosses out; named quest foes never sit in spawnZones
    roster.push(`${mid} ${count}`);
    const counts = splitCount(zones, count);
    zones.forEach((z, zi) => {
      const b = zoneBounds(geo, z);
      for (let i = 0; i < counts[zi]; i++) spots.push({ id: mid, x: b.x0 + ((b.x1 - b.x0) * (i + 0.5)) / counts[zi], y: b.y ?? 0 });
    });
  }
  const tiers = [...new Set(spots.map((s) => s.y))].sort((a, z) => a - z);
  const route = tiers.flatMap((y, i) => spots.filter((s) => s.y === y).sort((a, z) => (i % 2 ? z.x - a.x : a.x - z.x)));
  const pulls: Pull[] = [];
  for (let i = 0; i < route.length; i += PULL_SIZE) {
    const mobs = route.slice(i, i + PULL_SIZE), last = mobs[mobs.length - 1];
    pulls.push({ mobs, x: last.x, y: last.y });
  }
  const out = { area, name: row.name, startX: geo.spawnX / TILE, pulls, mobs: spots.length, roster: roster.join(', ') };
  layouts.set(area, out);
  return out;
}
const travelMs = (x0: number, y0: number, x1: number, y1: number) => (Math.abs(x1 - x0) * TILE / ASSUME.playerSpeed + Math.abs(y1 - y0) * TILE / CLIMB_SPEED) * 1000;

export interface FarmZone { kills: number; clearS: number; kpm: number; deaths: number; near: number; downPct: number; restS: number; travelS: number; fightS: number; hpDews: number; mpDews: number }
/** `activeKpm` = kills per minute of fights + rest (travel is the same for every build, so this isolates the build). */
export interface Farm extends FarmZone { zones: Record<string, FarmZone>; activeKpm: number }

export function makeFarm(c: FarmCtx) {
  const { P, Sk, C, DB } = c;
  const zoneIds = process.env.ZONE ? [process.env.ZONE] : FARM_ZONES;
  for (const z of zoneIds) layoutOf(DB, z); // fail fast on a bad ZONE=
  const incCache = new Map<string, { perSwing: number; ranged: boolean; cycle: number }>();
  /** Expected damage one swing of `mid` lands on the Hero (boss `incoming` rule, per mob), its cycle and whether it shoots. */
  const mobInc = (p: PlayerData, mid: string, defMul: number, sig: string) => {
    const ck = `${sig}|${mid}|${defMul}`;
    const hit = incCache.get(ck);
    if (hit) return hit;
    const m = DB.monsters[mid], feel = MONSTER_FEEL[mid] ?? MONSTER_FEEL.default;
    const def = C.levelDefense(Math.max(0, P.defense(p) * defMul), m.level, p.level);
    // the real roll is random: average it on a fixed grid of rolls (quadrature, like the boss sim)
    const orig = Math.random; let avg = 0; const G = 48;
    try { for (let i = 0; i < G; i++) { Math.random = () => (i + 0.5) / G; avg += C.incomingDamage(C.rollMonsterAttack(m.attack, m.attack_min, m.attack_max), def, 0, m.level, p.level); } }
    finally { Math.random = orig; }
    avg /= G;
    const hitPct = C.hitChance(feel.acc + m.level * MONSTER_SCALE.accPerLevel, P.evasion(p), m.level, p.level, HIT_MONSTER);
    const ranged = m.attack_type === 'ranged';
    const out = { perSwing: avg * (hitPct / 100) * (1 - c.DODGE_PCT / 100) * (ranged ? 1 : FEINT_SPLIT.hit), ranged, cycle: swingCycleMs(mid, ranged) };
    incCache.set(ck, out);
    return out;
  };

  /** Clear every farm zone once with this rotation and buff set. `key` = the sim's actions() cache key for this player. */
  function farm(p: PlayerData, key: string, order: string[], buffs: string[], stance: Stance): Farm {
    const maxHp = P.maxHp(p), maxMp = P.maxMp(p);
    const sig = key + JSON.stringify([p.skillRanks, p.passiveRanks]);
    const wc = weaponClassOf(p.equipment.weapon ? P.inst(p, p.equipment.weapon)?.itemId : undefined);
    const caster = stance === 'mixed' && (wc === 'wand' || wc === 'staff'); // issue #240 rule, as in the boss fight
    const flowMul = Sk.spiritFlow(Sk.activeRank(p, 'spirit_flow')).regenMul;
    const hpRate = P.hpRegenPerSec(p) / 1000; // per ms
    const buffDur = (id: string) => (id === 'dig_in' ? Sk.digInWindowMs(p) : (Sk.skill(id)?.duration_s ?? 30) * 1000);
    const tables = new Map<string, Map<string, Act>>();
    const actsFor = (mid: string, rage: boolean, flow: boolean) => {
      const k = `${mid}|${rage}|${flow}`;
      let t = tables.get(k);
      if (!t) { t = new Map(c.actions(p, rage, flow, key, mid).acts.map((a) => [a.id, a])); tables.set(k, t); }
      return t;
    };
    const intervalMs = P.attackIntervalMs(p);
    const zones: Record<string, FarmZone> = {};
    for (const area of zoneIds) {
      const L = layoutOf(DB, area);
      const z: FarmZone = { kills: 0, clearS: Infinity, kpm: 0, deaths: 0, near: 0, downPct: 0, restS: 0, travelS: 0, fightS: 0, hpDews: 0, mpDews: 0 };
      // Hero state for the run
      let t = 0, hp = maxHp, mp = maxMp, shield = 0, shieldUntil = 0, potReady = 0, chainStep = -1, lastBasic = -1e9, lastCombat = -1e9;
      let hpDews = c.DEWS.hp, mpDews = c.DEWS.mp;
      const ready = new Map<string, number>(), until = new Map<string, number>();
      const on = (id: string) => (until.get(id) ?? 0) > t;
      let x = L.startX, y = 0, failed = false;
      const usesMp = buffs.length > 0 || order.some((id) => (Sk.skill(id)?.mp_cost ?? 0) > 0);
      for (const pull of L.pulls) {
        // ── travel, then rest if needed (MP always regenerates; HP only REGEN.delayMs after the last fight) ──
        const mpRate = () => (P.mpRegenPerSec(p) * (on('spirit_flow') ? flowMul : 1)) / 1000;
        const pass = (ms: number) => {
          const r = mpRate(); // Spirit Flow as it stands at the start of the stretch
          mp = Math.min(maxMp, mp + r * ms);
          const hpMs = Math.max(0, t + ms - Math.max(t, lastCombat + REGEN.delayMs));
          hp = Math.min(maxHp, hp + hpRate * hpMs);
          t += ms;
        };
        // issue #253: walk to the first mob, then gather the rest along the route
        let tr = 0;
        for (const s of pull.mobs) { tr += travelMs(x, y, s.x, s.y); x = s.x; y = s.y; }
        pass(tr); z.travelS += tr / 1000; x = pull.x; y = pull.y;
        // PR #244 review: a farming Hero drinks before it rests. Under the rest thresholds, a Meadow Dew (HP first) or a
        // Clear Dew, same Dew pool and potion cooldown as in fights (a cooldown wait counts as downtime); rest only for what is left.
        for (;;) {
          const dewHp = hpDews > 0 && hp < REST.hpBelow * maxHp;
          const dewMp = usesMp && mpDews > 0 && mp < REST.mpBelow * maxMp;
          if (!dewHp && !dewMp) break;
          if (potReady > t) { const w = potReady - t; pass(w); z.restS += w / 1000; continue; }
          if (dewHp) { hp = Math.min(maxHp, hp + c.DEW.hp); hpDews--; z.hpDews++; }
          else { mp = Math.min(maxMp, mp + c.DEW.mp); mpDews--; z.mpDews++; }
          potReady = t + ASSUME.potionCooldownMs;
        }
        const needHp = hp < REST.hpBelow * maxHp, needMp = usesMp && mp < REST.mpBelow * maxMp;
        if (needHp || needMp) {
          const hpWait = needHp ? Math.max(0, lastCombat + REGEN.delayMs - t) + Math.max(0, REST.hpTo * maxHp - hp) / Math.max(1e-9, hpRate) : 0;
          const mpWait = needMp ? Math.max(0, REST.mpTo * maxMp - mp) / Math.max(1e-9, mpRate()) : 0;
          const rest = Math.max(hpWait, mpWait);
          pass(rest); z.restS += rest / 1000;
        }
        // ── buffs at the pull's start ──
        for (const id of buffs) {
          const s = Sk.skill(id);
          if (!s || on(id) || (ready.get(id) ?? 0) > t || mp < s.mp_cost) continue;
          mp -= s.mp_cost; until.set(id, t + buffDur(id)); ready.set(id, t + Sk.cooldownFor(p, id));
          if (id === 'mana_shield') { shield = Sk.manaShieldAmount(p); shieldUntil = until.get(id)!; }
        }
        const rage = on('rage'), flow = on('spirit_flow');
        const defMul = 1 + (on('dig_in') ? Sk.digInNumbers(p).defPct : 0) / 100 - (rage ? Sk.rageNumbers(p).defPct : 0) / 100;
        const regenMs = (P.mpRegenPerSec(p) * (flow ? flowMul : 1)) / 1000;
        const t0 = t;
        const firstSwing = mean(AI.approachDelayMs); // + the mob's wind-up
        const mobs = pull.mobs.map((s) => {
          const inc = mobInc(p, s.id, defMul, sig);
          const feel = MONSTER_FEEL[s.id] ?? MONSTER_FEEL.default;
          return { id: s.id, hp: DB.monsters[s.id].hp, acts: actsFor(s.id, rage, flow), inc, next: t + firstSwing + mean(feel.windupMs), burn: null as null | { perTick: number; next: number; until: number } };
        });
        const alive = () => mobs.filter((m) => m.hp > 0);
        const front = () => mobs.find((m) => m.hp > 0);
        const prioIds = order.filter((id) => mobs[0].acts.has(id));
        const actOf = (id: string) => mobs[0].acts.get(id)!; // MP / cooldown / kind are the same on every target
        const prioActs = prioIds.map(actOf);
        const wide = new Set(prioIds.filter((id) => hitsPull(Sk, id)));
        const wanted = () => prioIds.find((id) => (ready.get(id) ?? 0) <= t) ?? [...prioIds].sort((a, b) => (ready.get(a) ?? 0) - (ready.get(b) ?? 0))[0];
        const hpLow = () => hpDews > 0 && hp <= Math.min(maxHp - c.DEW.hp, (maxHp * c.DEWS.hpBelowPct) / 100);
        const mpShort = () => { if (mpDews <= 0) return false; const w = wanted(); return !!w && mp < actOf(w).mp && mp < maxMp; };
        let ranged = stance === 'ranged' || caster;
        let nextAct = t, minHp = hp, died = false;
        let dealt = 0; // issue #245: this pull's damage, for holdUntil's rate
        const hurt = (m: typeof mobs[number], d: number) => { if (m.hp <= 0) return; m.hp -= d; dealt += d; if (m.hp <= 0) z.kills++; };
        const burnOn = (m: typeof mobs[number], a: Act, d: number) => {
          if (!a.burnS || m.hp <= 0) return;
          const ticks = Math.max(1, Math.round(a.burnS / 0.5));
          m.burn = { perTick: (d * 0.35) / ticks, next: t + 500, until: t + a.burnS * 1000 }; // applyBurn: a new burn replaces the old
        };
        while (alive().length) {
          if (t - t0 > PULL_CAP_S * 1000) { failed = true; break; }
          const tPot = hpLow() || mpShort() ? Math.max(potReady, t) : Infinity;
          let tn = Math.min(nextAct, tPot);
          for (const m of mobs) if (m.hp > 0) { tn = Math.min(tn, m.next); if (m.burn && m.burn.next <= m.burn.until) tn = Math.min(tn, m.burn.next); }
          mp = Math.min(maxMp, mp + regenMs * (tn - t));
          t = tn;
          if (shieldUntil <= t) shield = 0;
          for (const m of mobs) {
            if (m.hp <= 0) continue;
            if (m.next <= t) {
              m.next += m.inc.cycle;
              let d = m.inc.perSwing * (ranged && !m.inc.ranged ? c.RANGED_HIT_FRACTION : 1);
              const ab = Math.min(shield, d); shield -= ab; d -= ab;
              hp -= d; minHp = Math.min(minHp, hp);
              if (hp <= 0) {
                // death: respawn beat + walk back from the zone entrance; full HP / MP, the pull's mobs keep their HP
                z.deaths++; died = true;
                t += ASSUME.respawnDelayMs + ASSUME.respawnFadeMs + travelMs(L.startX, 0, pull.x, pull.y);
                hp = maxHp; mp = maxMp; shield = 0;
                for (const q of mobs) q.next = t + firstSwing + mean((MONSTER_FEEL[q.id] ?? MONSTER_FEEL.default).windupMs);
                break;
              }
            }
            if (m.burn && m.burn.next <= t && m.burn.next <= m.burn.until) { hurt(m, m.burn.perTick); m.burn.next += 500; }
          }
          if (potReady <= t) {
            if (hpLow()) { hp = Math.min(maxHp, hp + c.DEW.hp); hpDews--; z.hpDews++; potReady = t + ASSUME.potionCooldownMs; }
            else if (mpShort()) { mp = Math.min(maxMp, mp + c.DEW.mp); mpDews--; z.mpDews++; potReady = t + ASSUME.potionCooldownMs; }
          }
          if (nextAct <= t && front()) {
            const id = prioIds.find((k) => (ready.get(k) ?? 0) <= t && mp >= actOf(k).mp) ?? 'basic';
            const hold = id !== 'basic' ? undefined : holdUntil({ t, mp, maxMp, regenMs,
              skills: prioActs, readyAt: (k) => ready.get(k) ?? 0, basicDmg: front()!.acts.get('basic')!.dmg,
              basicRecMs: chainRecoveryMs(nextChainStep(chainStep, t - lastBasic, intervalMs), intervalMs),
              rate: t > t0 ? dealt / (t - t0) : 0, potAt: () => (mpShort() ? potReady : undefined) });
            if (hold !== undefined) { nextAct = hold; continue; }
            const a = actOf(id);
            mp -= a.mp;
            const f0 = front()!;
            if (wide.has(id)) {
              for (const m of alive()) { const h = m.acts.get(id)!; hurt(m, h.dmg); burnOn(m, h, h.dmg); mp += h.mpBack; hp += h.hpBack; }
            } else if (id === 'thorn_volley') {
              for (let i = 0; i < a.n; i++) { const m = front(); if (!m) break; const h = m.acts.get(id)!; hurt(m, h.dmg / h.n); }
            } else {
              const h = f0.acts.get(id)!;
              hurt(f0, h.dmg); burnOn(f0, h, h.dmg);
              if (id === 'chain_spark') alive().filter((m) => m !== f0).slice(0, h.jumps.length).forEach((m, k) => hurt(m, m.acts.get(id)!.jumps[k]));
            }
            mp = Math.min(maxMp, mp); hp = Math.min(maxHp, hp);
            if (stance === 'mixed') ranged = a.kind === 'bolt' || (caster && (a.kind === 'basic' || id === 'root_lash'));
            ready.set(id, t + a.cdMs);
            let rec: number;
            if (a.kind === 'basic') { chainStep = nextChainStep(chainStep, t - lastBasic, intervalMs); lastBasic = t; rec = chainRecoveryMs(chainStep, intervalMs); }
            else rec = a.kind === 'swing' ? intervalMs : a.kind === 'bolt' ? c.BOLT_RECOVERY_MS : c.STRIKE_RECOVERY_MS;
            nextAct = t + rec;
          }
        }
        z.fightS += (t - t0) / 1000;
        lastCombat = t;
        if (!died && minHp < NEAR_DEATH * maxHp) z.near++;
        if (failed) break;
      }
      if (!failed) { z.clearS = t / 1000; z.kpm = z.kills / (z.clearS / 60); z.downPct = (z.restS / z.clearS) * 100; }
      zones[area] = z;
    }
    const zs = Object.values(zones);
    const sum = (k: keyof FarmZone) => zs.reduce((a, q) => a + (q[k] as number), 0);
    const clearS = sum('clearS'), kills = sum('kills');
    const activeS = clearS - sum('travelS');
    return { zones, kills, clearS, kpm: Number.isFinite(clearS) ? kills / (clearS / 60) : 0, activeKpm: Number.isFinite(activeS) && activeS > 0 ? kills / (activeS / 60) : 0, deaths: sum('deaths'), near: sum('near'),
      downPct: Number.isFinite(clearS) ? (sum('restS') / clearS) * 100 : NaN, restS: sum('restS'), travelS: sum('travelS'), fightS: sum('fightS'),
      hpDews: sum('hpDews'), mpDews: sum('mpDews') };
  }

  const num = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
  /** One-line assumptions block for both report modes. */
  const describe = () => {
    const lines = [`Farm benchmark (issues #242, #253): ${zoneIds.length} zone${zoneIds.length > 1 ? 's' : ''}, each cleared once per run with ${c.DEWS.hp} Meadow + ${c.DEWS.mp} Clear Dews, ${c.DODGE_PCT}% dodge, ranged exposure ${c.RANGED_HIT_FRACTION} vs melee mobs`];
    for (const id of zoneIds) {
      const L = layoutOf(DB, id);
      const short = L.mobs % PULL_SIZE;
      lines.push(`  ${L.name.padEnd(14)} ${L.mobs} mobs (${L.roster}) in ${L.pulls.length} pulls of ${L.pulls.map((q) => q.mobs.length).join('/')}${short ? ` (last pull ${short}: ${L.mobs} is not a multiple of ${PULL_SIZE})` : ''}`);
      lines.push(`  ${''.padEnd(14)} pulls: ${L.pulls.map((q) => q.mobs.map((m) => m.id).join('+')).join(' | ')}`);
    }
    const mobsSeen = [...new Set(zoneIds.flatMap((id) => layoutOf(DB, id).pulls.flatMap((q) => q.mobs.map((m) => m.id))))];
    lines.push(`  mob swing cycles (expected, Monster.ts AI): ${mobsSeen.map((m) => `${m} ${num(swingCycleMs(m, DB.monsters[m].attack_type === 'ranged') / 1000, 2)} s`).join(', ')}`);
    const whole = ['earthbreaker', 'flame_cleave', 'root_lash', 'soul_drain', 'soul_crush'].filter((id) => hitsPull(Sk, id));
    lines.push(`  travel ${ASSUME.playerSpeed} px/s, climbs ${CLIMB_SPEED} px/s; pulls = ${PULL_SIZE} consecutive route mobs (any type / tier, gathered along the route, fought at the last one; a zone whose count is not a multiple of ${PULL_SIZE} ends on a smaller pull); AoE = ${whole.join(', ')} hit the whole pull, Chain Spark jumps, Thorn Volley thorns pass on, the rest hit one mob`);
    lines.push(`  between pulls, under HP ${REST.hpBelow * 100}% / MP ${REST.mpBelow * 100}% drink Dews first, then rest when HP < ${REST.hpBelow * 100}% (to ${REST.hpTo * 100}%, HP regen ${REGEN.delayMs} ms after combat) or MP < ${REST.mpBelow * 100}% (to ${REST.mpTo * 100}%, only if the rotation / buffs cost MP); near-death = a pull under ${NEAR_DEATH * 100}% HP`);
    return lines.join('\n');
  };
  return { farm, describe, zoneIds, BUFF_IDS };
}

// ───────────── FARM=1 report (next to the boss report) ─────────────
export interface FarmScenario { rotation: string; order: string[]; buffs: string[]; bossDps: number }
export interface FarmSpread { build: string; spread: string; weapon: string; stance: Stance; p: PlayerData; key: string; scenarios: FarmScenario[] }
interface Ran extends FarmScenario { f: Farm }
const pad = (v: string | number, n: number) => String(v).padEnd(n);
const num = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const byFarm = (a: { f: Farm }, z: { f: Farm }) => z.f.kpm - a.f.kpm || a.f.deaths - z.f.deaths;
export const farmDews = (f: Farm, d: { hp: number; mp: number }, zones: number) => `H ${f.hpDews}/${d.hp * zones} M ${f.mpDews}/${d.mp * zones}`;
export const zoneTxt = (f: Farm) => Object.entries(f.zones).map(([id, z]) => `${id} ${num(z.kpm, 1)}/min ${num(z.clearS, 0)} s${z.deaths ? ` ${z.deaths} dead` : ''}${z.near ? ` ${z.near} near` : ''} dn ${num(z.downPct, 0)}% H${z.hpDews} M${z.mpDews}`).join('; ');

export function runFarmReport(c: FarmCtx, spreads: FarmSpread[], csvPath: string, T0: number): void {
  const t0 = Date.now();
  const F = makeFarm(c);
  const nz = F.zoneIds.length;
  console.log(`\n${F.describe()}`);
  const all: (Ran & { s: FarmSpread })[] = [];
  for (const s of spreads) for (const sc of s.scenarios) all.push({ ...sc, s, f: F.farm(s.p, s.key, sc.order, sc.buffs, s.stance) });
  const head = `${pad('build | spread', 42)} ${pad('farm rotation', 44)} ${pad('buffs', 24)} ${pad('kills/min', 10)} ${pad('clear s', 8)} ${pad('deaths/near', 12)} ${pad('down %', 7)} ${pad('Dews', 16)} ${pad('boss dps', 9)} best boss dps`;
  console.log(`\n=== F1. Fastest farm per spread (${nz > 1 ? `all ${nz} zones` : F.zoneIds[0]}, every buff combo x rotation of the boss matrix) ===`);
  console.log(head);
  const bests: (Ran & { s: FarmSpread })[] = [];
  for (const s of spreads) {
    const own = all.filter((r) => r.s === s);
    const b = [...own].sort(byFarm)[0];
    if (!b) continue;
    bests.push(b);
    const bossBest = Math.max(...own.map((r) => r.bossDps).filter(Number.isFinite));
    console.log(`${pad(`${s.build} | ${s.spread}`, 42)} ${pad(b.rotation, 44)} ${pad(b.buffs.join('+') || 'none', 24)} ${pad(num(b.f.kpm, 2), 10)} ${pad(num(b.f.clearS, 0), 8)} ${pad(`${b.f.deaths}/${b.f.near}`, 12)} ${pad(num(b.f.downPct, 1), 7)} ${pad(farmDews(b.f, c.DEWS, nz), 16)} ${pad(num(b.bossDps, 1), 9)} ${num(bossBest, 1)}`);
  }
  console.log(`\n=== F2. Per zone, each spread's fastest farm (kills/min, clear time, deaths, near-deaths, downtime, Dews H / M) ===`);
  for (const b of bests) console.log(`  ${pad(`${b.s.build} | ${b.s.spread}`, 42)} ${zoneTxt(b.f)}`);
  // F3: AoE vs single target: spam each skill on each build's best spread (by farm), boss DPS next to farm speed
  console.log(`\n=== F3. Skill spam: boss DPS vs farm speed (each build's fastest-farming spread, its best buffs) ===`);
  console.log(`'active' = kills per minute of fighting + resting (travel left out, it is the same for everyone); 'farm/boss' = (active / median active) / (boss dps / median boss dps), >1 = the skill gains on farming`);
  console.log(`${pad('build', 10)} ${pad('rotation', 26)} ${pad('boss dps', 9)} ${pad('kills/min', 10)} ${pad('active', 7)} ${pad('down %', 7)} ${pad('deaths', 7)} farm/boss`);
  for (const build of [...new Set(spreads.map((s) => s.build))]) {
    const b = bests.filter((x) => x.s.build === build).sort(byFarm)[0];
    if (!b) continue;
    const spam = all.filter((r) => r.s === b.s && r.buffs.join() === b.buffs.join() && (r.rotation.startsWith('spam ') || r.rotation === 'basic only'));
    const mb = median(spam.map((r) => r.bossDps)), mf = median(spam.map((r) => r.f.activeKpm));
    for (const r of [...spam].sort(byFarm)) console.log(`${pad(build, 10)} ${pad(r.rotation, 26)} ${pad(num(r.bossDps, 1), 9)} ${pad(num(r.f.kpm, 2), 10)} ${pad(num(r.f.activeKpm, 1), 7)} ${pad(num(r.f.downPct, 1), 7)} ${pad(r.f.deaths, 7)} ${num((r.f.activeKpm / mf) / (r.bossDps / mb), 2)}`);
  }
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const zh = F.zoneIds.flatMap((z) => [`${z}_kpm`, `${z}_clear_s`, `${z}_deaths`, `${z}_near`, `${z}_downtime_pct`, `${z}_hp_dews`, `${z}_mp_dews`]);
  const csv = [['build', 'spread', 'weapon', 'buffs', 'rotation', 'boss_dps', 'farm_kpm', 'farm_active_kpm', 'farm_clear_s', 'farm_deaths', 'farm_near', 'farm_downtime_pct', 'farm_hp_dews', 'farm_mp_dews', ...zh].join(','),
    ...all.map((r) => [q(r.s.build), q(r.s.spread), r.s.weapon, r.buffs.join('+') || 'none', q(r.rotation), num(r.bossDps, 1), num(r.f.kpm, 2), num(r.f.activeKpm, 2), num(r.f.clearS, 1), r.f.deaths, r.f.near, num(r.f.downPct, 1), r.f.hpDews, r.f.mpDews,
      ...F.zoneIds.flatMap((z) => { const v = r.f.zones[z]; return [num(v.kpm, 2), num(v.clearS, 1), v.deaths, v.near, num(v.downPct, 1), v.hpDews, v.mpDews]; })].join(','))];
  writeFileSync(csvPath, csv.join('\n') + '\n');
  console.log(`\nFarm: ${all.length} runs x ${nz} zones in ${((Date.now() - t0) / 1000).toFixed(1)} s, wrote ${csvPath} (total ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
}
