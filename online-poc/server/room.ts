/**
 * Proof of concept: the one room. The server owns mobs, HP, hits, damage, knockback, deaths, drops and XP.
 * A player owns only where their Hero stands; the server checks it is possible.
 *
 * "As you saw it": mobs are drawn in the past on a player's screen (delay + 0.1 s), so every message says which server time
 * was on screen (`seen`). Your swings are judged against the mobs at that time, and a mob's blow is judged against you only once
 * your screen has reached the blow. So a dodge that looks good on your screen is a dodge.
 */
import { Room, type Client } from '@colyseus/core';
import { ASSUME, ATTACK_FEEL, CONTACT, HIT_MONSTER, REGEN, STAGGER, TILE } from '../../src/data/assumptions';
import { DB } from '../../src/data/db';
import { COMBAT, chainRecoveryMs } from '../../src/systems/combatFeel';
import { computeHit, incomingDamage, levelDefense, rollHit, rollMonsterAttack } from '../../src/systems/Combat';
import { makeGear } from '../../src/systems/Gear';
import { rollDrops } from '../../src/systems/Loot';
import { meleeAttack } from '../../src/systems/Passives';
import * as P from '../../src/systems/Player';
import { xpToNext } from '../../src/data/db';
import { FEET_Y, HERO_BOX, HERO_HALF_W, MOB_STATES, SNAP_MS, SPAWNS, SPAWN_X, TICK_MS, W, isEngaged, pickTarget,
  type DropMsg, type HitMsg, type HurtMsg, type MeMsg, type MobRow, type MoveMsg, type PlayerRow, type SnapMsg, type SwingMsg } from '../shared';
import { Mob } from './mob';

const now = () => performance.now();
/** Two ready-made level 11 Heroes, so the rams are a fair fight and the players look different. */
const LOOKS: Partial<Record<P.EquipSlot, string>>[] = [
  { weapon: 'staghorn_blade', head: 'antler_crown', torso: 'wayfarers_coat', legs: 'bullhide_girdle', boots: 'mire_hide_boots', gloves: 'wardens_grip' },
  { weapon: 'antler_greatclub', head: 'lantern_circlet', torso: 'moss_woven_mantle', legs: 'bullhide_girdle', boots: 'mire_hide_boots', gloves: 'wardens_grip' },
];
function makeHero(look: number): P.PlayerData {
  const p = P.newPlayer();
  p.level = 11;
  p.unspent = 0;
  p.stats = { STR: 20, INT: 0, AGI: 8, SPI: 5 };
  for (const [slot, id] of Object.entries(LOOKS[look % LOOKS.length])) {
    const g = makeGear(id, { mode: 'mid', magic: false });
    p.gearItems[g.uid] = g;
    p.equipment[slot as P.EquipSlot] = g.uid;
  }
  p.hp = P.maxHp(p);
  return p;
}

interface Blow { mob: Mob; t: number; x: number; y: number }
interface Loot extends DropMsg { owner: string; from: number; until: number }
interface Seat {
  client: Client; p: P.PlayerData; x: number; y: number; f: number; an: string; as: number; sp: number;
  ep: number; dead: boolean; respawnAt: number;
  seen: number; budget: number; budgetAt: number;
  invulnUntil: number; dashReadyAt: number; // in `seen` time
  lastSwingAt: number; lastRecovery: number; lastCombatAt: number;
  blows: Blow[]; hitAt: Map<number, number>;
}

export class CombatRoom extends Room {
  maxClients = 2;
  private seats = new Map<string, Seat>();
  private mobs: Mob[] = [];
  private loot = new Map<number, Loot>();
  private lootId = 1;
  private last = now();
  private acc = 0;
  private sim = now(); // the world's own clock, always a whole number of steps
  private nextSnap = 0;

  onCreate() {
    this.maxMessagesPerSecond = 400; // a stall delivers its backlog at once
    let uid = 1;
    for (const s of SPAWNS) for (let i = 0; i < s.n; i++) this.mobs.push(new Mob(uid++, s.id, (s.from + ((s.to - s.from) * (i + 0.5)) / s.n) * TILE, [s.from * TILE, s.to * TILE]));
    this.onMessage('ready', (c) => this.onReady(c));
    this.onMessage('move', (c, m: MoveMsg) => this.onMove(c, m));
    this.onMessage('swing', (c, m: SwingMsg) => this.onSwing(c, m));
    this.onMessage('ping', (c, n: number) => c.send('pong', n));
    this.setSimulationInterval(() => this.run(), 8);
  }

  onJoin(client: Client) {
    const p = makeHero([...this.seats.values()].some((s) => s.p.equipment.weapon && P.inst(s.p, s.p.equipment.weapon)?.itemId === LOOKS[0].weapon) ? 1 : 0);
    const s: Seat = { client, p, x: SPAWN_X, y: FEET_Y, f: -1, an: 'idle_1', as: 0, sp: 1, ep: 1, dead: false, respawnAt: 0, seen: 0, budget: 300, budgetAt: this.sim,
      invulnUntil: 0, dashReadyAt: 0, lastSwingAt: -1e9, lastRecovery: 0, lastCombatAt: -1e9, blows: [], hitAt: new Map() };
    this.seats.set(client.sessionId, s);
  }
  /** The window has loaded its pictures and is listening. */
  private onReady(client: Client) {
    const s = this.seats.get(client.sessionId);
    if (!s) return;
    client.send('hello', { sid: client.sessionId, p: s.p, mobs: this.mobs.map((m) => [m.uid, m.id]), x: s.x, y: s.y, ep: s.ep });
    this.sendMe(s);
    this.sendWho();
  }
  onLeave(client: Client) {
    this.seats.delete(client.sessionId);
    for (const [id, l] of this.loot) if (l.owner === client.sessionId) this.loot.delete(id);
    this.sendWho();
  }
  private sendWho() { this.broadcast('who', [...this.seats].map(([sid, s]) => [sid, Object.values(s.p.equipment).map((u) => (u ? s.p.gearItems[u]?.itemId : undefined)), P.inst(s.p, s.p.equipment.weapon)?.itemId])); }
  private sendMe(s: Seat, extra: Partial<MeMsg> = {}) { s.client.send('me', { hp: Math.ceil(s.p.hp), maxHp: P.maxHp(s.p), level: s.p.level, xp: s.p.xp, next: xpToNext(s.p.level), ...extra } satisfies MeMsg); }

  // ── the world ──
  private run() {
    const t = now();
    this.acc = Math.min(250, this.acc + t - this.last);
    this.last = t;
    while (this.acc >= TICK_MS) { this.acc -= TICK_MS; this.sim += TICK_MS; this.tick(); }
    if (t >= this.nextSnap) { this.nextSnap = Math.max(t, this.nextSnap + SNAP_MS); this.snap(); }
  }

  private tick() {
    const t = this.sim;
    const targets = [...this.seats].map(([sid, s]) => ({ sid, x: s.x, y: s.y, targetable: !s.dead }));
    for (const m of this.mobs) {
      if (!m.step(t, TICK_MS, targets)) continue;
      const victim = m.target && this.seats.get(m.target);
      if (victim && !victim.dead) victim.blows.push({ mob: m, t, x: m.x, y: m.y });
    }
    for (const [sid, s] of this.seats) {
      if (s.dead) { if (t >= s.respawnAt) this.respawn(s); continue; }
      // a player who has gone quiet cannot put a blow off for ever
      if (s.blows.length && t - s.blows[0].t > 1000) this.settleBlows(s, t);
      if (t - s.lastCombatAt > REGEN.delayMs && s.p.hp < P.maxHp(s.p)) {
        const before = Math.ceil(s.p.hp);
        s.p.hp = Math.min(P.maxHp(s.p), s.p.hp + (P.hpRegenPerSec(s.p) * TICK_MS) / 1000);
        if (Math.ceil(s.p.hp) !== before) this.sendMe(s);
      }
      for (const [id, l] of this.loot) {
        if (l.owner !== sid || t < l.from || Math.abs(l.x - s.x) > 24 || Math.abs(l.y - s.y) > 50) continue;
        P.addItem(s.p, l.item, l.qty);
        this.loot.delete(id);
        s.client.send('got', l.id);
      }
    }
    for (const [id, l] of this.loot) if (t > l.until) this.loot.delete(id);
  }

  private snap() {
    const r = (n: number) => Math.round(n * 10) / 10;
    const msg: SnapMsg = {
      t: r(this.sim),
      p: [...this.seats].map(([sid, s]): PlayerRow => [sid, r(s.x), r(s.y), s.f, s.dead ? 'death2' : s.an, s.as, Math.round(s.sp * 100) / 100, Math.ceil(s.p.hp), P.maxHp(s.p)]),
      m: this.mobs.map((m): MobRow => [m.uid, r(m.x), r(m.y), m.flip ? 1 : 0, MOB_STATES.indexOf(m.state), m.seq, m.hp, Math.round(m.windupMs)]),
    };
    this.broadcast('snap', msg);
  }

  // ── players ──
  /** Is this step possible? Everyone gets a distance allowance that refills at dash speed, so a late burst of moves is fine. */
  private accept(s: Seat, x: number, y: number): boolean {
    const t = this.sim;
    s.budget = Math.min(600, s.budget + ((t - s.budgetAt) / 1000) * COMBAT.dash.speed * 1.1);
    s.budgetAt = t;
    const d = Math.abs(x - s.x);
    if (![x, y].every(Number.isFinite) || d > s.budget || x < 0 || x > W || y > FEET_Y + 8 || y < -200) return false;
    s.budget -= d;
    s.x = x; s.y = y;
    return true;
  }

  private onMove(c: Client, m: MoveMsg) {
    const s = this.seats.get(c.sessionId);
    if (!s || s.dead || m.ep !== s.ep) return;
    if (!this.accept(s, m.x, m.y)) { s.ep++; c.send('fix', { x: s.x, y: s.y, ep: s.ep }); return; }
    s.f = m.f < 0 ? -1 : 1; s.an = String(m.an).slice(0, 20); s.as = m.as; s.sp = m.sp;
    s.seen = Math.max(s.seen, Math.min(this.sim, Math.max(this.sim - 1000, m.seen)));
    if (m.dash && s.seen >= s.dashReadyAt) { s.dashReadyAt = s.seen + COMBAT.dash.cooldownMs * 0.8; s.lastRecovery = 0; /* a dash cancels the swing's recovery */ s.invulnUntil = Math.max(s.invulnUntil, s.seen + COMBAT.dash.iframesMs); }
    this.settleBlows(s, s.seen);
    if (s.dead) return;
    for (const mob of this.mobs) { // bumps: body against body, as on this player's screen
      if (!mob.alive || CONTACT.noBump.includes(mob.id)) continue;
      const q = mob.at(s.seen);
      if (!isEngaged(q.state) || Math.abs(q.x - s.x) >= mob.box.hw + HERO_BOX.hw || q.y + mob.box.top >= s.y + HERO_BOX.bottom || q.y + mob.box.bottom <= s.y + HERO_BOX.top) continue;
      this.mobHits(s, mob, q.x, true, s.seen);
      if (s.dead) return;
    }
  }

  /** Blows this player's screen has now shown: did they land? */
  private settleBlows(s: Seat, seen: number) {
    while (s.blows.length && s.blows[0].t <= seen && !s.dead) {
      const b = s.blows.shift()!;
      const gap = Math.abs(s.x - b.x) - HERO_HALF_W - b.mob.halfW;
      if (gap <= b.mob.feel.range + 6 && Math.abs(s.y - b.y) < 50) this.mobHits(s, b.mob, b.x, false, b.t);
    }
  }

  /** WorldScene.monsterSwings without the buffs. */
  private mobHits(s: Seat, m: Mob, fromX: number, contact: boolean, t: number) {
    if (t < s.invulnUntil || Math.abs(t - (s.hitAt.get(m.uid) ?? -1e9)) < STAGGER.tieMs) return;
    const say = (h: Partial<HurtMsg>) => this.broadcast('hurt', { sid: s.client.sessionId, dmg: 0, miss: false, contact, fromX, hp: Math.ceil(s.p.hp), uid: m.uid, ...h } satisfies HurtMsg);
    if (!contact && !rollHit(m.feel.acc, P.evasion(s.p), m.def.level, s.p.level, HIT_MONSTER)) { say({ miss: true }); return; }
    const atk = rollMonsterAttack(m.def.attack, m.def.attack_min, m.def.attack_max) * (contact ? CONTACT.fraction : 1);
    const dmg = incomingDamage(atk, levelDefense(P.defense(s.p), m.def.level, s.p.level), 0, m.def.level, s.p.level);
    s.p.hp = Math.max(0, s.p.hp - dmg);
    s.invulnUntil = t + ASSUME.hurtInvulnMs;
    s.lastCombatAt = this.sim;
    say({ dmg });
    if (s.p.hp > 0) { this.sendMe(s); return; }
    s.dead = true;
    s.blows = [];
    s.respawnAt = this.sim + ASSUME.respawnDelayMs + ASSUME.respawnFadeMs;
    this.sendMe(s, { lost: P.applyDeathPenalty(s.p) });
  }

  private respawn(s: Seat) {
    s.dead = false; s.ep++;
    s.p.hp = P.maxHp(s.p);
    s.x = SPAWN_X; s.y = FEET_Y; s.an = 'idle_1'; s.budget = 300;
    s.invulnUntil = this.sim + 1500;
    s.client.send('respawn', { x: s.x, y: s.y, ep: s.ep });
    this.sendMe(s);
  }

  /** WorldScene.resolveSwing, against the mobs this player was looking at. */
  private onSwing(c: Client, m: SwingMsg) {
    const s = this.seats.get(c.sessionId);
    if (!s || s.dead || m.ep !== s.ep) return;
    const interval = P.attackIntervalMs(s.p);
    const no = () => c.send('hit', { by: c.sessionId, n: m.n, uid: 0, dmg: 0, crit: false, miss: false, dead: false, hp: 0, t: m.seen } satisfies HitMsg);
    // `at` is the player's reading of the server clock; it cannot run ahead, so swings cannot be sped up
    if (m.at > this.sim + 60 || m.at - s.lastSwingAt < s.lastRecovery * 0.8 || !this.accept(s, m.x, m.y)) { no(); return; }
    s.lastSwingAt = m.at;
    const step = m.step === 1 || m.step === 2 ? m.step : 0;
    s.lastRecovery = m.dir ? interval : chainRecoveryMs(step, interval);
    s.lastCombatAt = this.sim;
    const seen = Math.min(this.sim, Math.max(this.sim - 1000, m.seen)), f = m.f < 0 ? -1 : 1;
    const shown = this.mobs.filter((q) => q.alive).map((q) => ({ mob: q, id: q.id, ...q.at(seen) })).filter((q) => q.state !== 'dead');
    const hit = pickTarget(shown, s.x, s.y, f, m.dir);
    if (!hit) { no(); return; }
    const mob = hit.mob, sid = c.sessionId;
    const out: HitMsg = { by: sid, n: m.n, uid: mob.uid, dmg: 0, crit: false, miss: false, dead: false, hp: mob.hp, t: this.sim };
    if (!rollHit(P.accuracy(s.p), mob.feel.eva, s.p.level, mob.def.level)) { this.broadcast('hit', { ...out, miss: true }); return; }
    const { dmg, crit } = computeHit(meleeAttack(s.p), 1, mob.def.defense, P.critChance(s.p), 0, s.p.level, mob.def.level);
    const kb = ATTACK_FEEL.basic.kb * (step === COMBAT.chainLength - 1 && !m.dir ? COMBAT.finisherKb : 1);
    const pending = s.blows.some((b) => b.mob === mob && b.t > seen);
    const r = mob.hurt(sid, dmg, s.x, kb, ATTACK_FEEL.basic.hitstunMs, pending);
    if (r.staggered) for (const o of this.seats.values()) o.blows = o.blows.filter((b) => b.mob !== mob);
    s.hitAt.set(mob.uid, seen);
    this.broadcast('hit', { ...out, dmg, crit, dead: r.dead, hp: mob.hp });
    if (r.dead) this.reward(mob);
  }

  /** Everyone who hurt it gets the full XP and their own roll of the drop table. */
  private reward(mob: Mob) {
    for (const sid of mob.damage.keys()) {
      const s = this.seats.get(sid);
      if (!s) continue;
      P.gainXp(s.p, mob.def.xp);
      this.sendMe(s, { gained: mob.def.xp });
      rollDrops(mob.id, 1, s.p).forEach((d, i) => {
        if (d.inst) return; // gear pieces need a bag window; stackables are enough to see personal loot work
        const l: Loot = { id: this.lootId++, item: d.itemId, name: DB.items[d.itemId]?.name ?? d.itemId, qty: d.qty, x: mob.x + (i % 2 ? 1 : -1) * 10 * Math.ceil(i / 2), y: mob.y, owner: sid, from: this.sim + 600, until: this.sim + ASSUME.dropLifetimeMs };
        this.loot.set(l.id, l);
        s.client.send('drop', { id: l.id, item: l.item, name: l.name, qty: l.qty, x: l.x, y: l.y } satisfies DropMsg);
      });
    }
    mob.damage.clear();
  }
}
