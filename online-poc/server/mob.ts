/**
 * Proof of concept: a mob with no picture. The AI is copied from src/entities/Monster.ts (tick, hurt, set, respawn), with the
 * drawing, sleeping, ledges, flying, hopping and ranged parts left out, and a target picked from several players.
 * Physics is the small part of Phaser Arcade the walkers use: gravity, solid blocks, one-way ledges, world edges.
 */
import { AI, ASSUME, CONTACT, GIVE_UP_MS, MOB_JUMP, MOB_KIND, STAGGER, TILE, jit } from '../../src/data/assumptions';
import type { MonsterDef } from '../../src/data/db';
import { groundAt, stepUpTo } from '../../src/world/surface';
import { FEET_Y, GEO, GROUND_Y, HERO_HALF_W, W, feelOf, isEngaged, mobBox, mobDef, mobHalfW, type MobState } from '../shared';

const rand = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0]);
const timed = (r: [number, number]) => jit(rand(r));
export interface Target { sid: string; x: number; y: number; targetable: boolean }
export interface Past { t: number; x: number; y: number; state: MobState }

export class Mob {
  readonly def: MonsterDef;
  readonly feel: ReturnType<typeof feelOf>;
  readonly box;
  readonly halfW: number;
  readonly speed: number;
  hp: number;
  x: number; y: number; vx = 0; vy = 0;
  down = false; wallL = false; wallR = false;
  flip = false;
  state: MobState = 'idle';
  /** goes up with every state change, so clients restart clips exactly when the server did */
  seq = 0;
  windupMs = 0;
  target: string | null = null;
  private targetSince = 0;
  /** damage done by each player: who earns the kill */
  readonly damage = new Map<string, number>();
  past: Past[] = [];
  private now = 0;
  private until = 0;
  private home: number;
  private dir = 1;
  private feint = false;
  private stuckMs = 0;
  private nextJumpAt = 0;
  private nextWanderAt = 0;
  private wanderTarget: number;
  private lastStaggerAt = 0;
  private staggerChain = 0;
  private staggerImmuneUntil = 0;
  respawnAt = 0;

  constructor(readonly uid: number, readonly id: string, readonly spawnX: number, readonly patrol: [number, number]) {
    this.def = mobDef(id);
    this.feel = feelOf(this.def);
    this.box = mobBox(id);
    this.halfW = mobHalfW(id);
    this.speed = ASSUME.monsterSpeed[id] ?? ASSUME.monsterSpeed.default;
    this.hp = this.def.hp;
    this.x = this.home = this.wanderTarget = spawnX;
    this.y = this.surface(spawnX) - this.box.bottom;
  }

  get alive() { return this.state !== 'dead'; }
  get engaged() { return isEngaged(this.state); }
  private surface(x: number) { return FEET_Y - groundAt(GEO, x / TILE) * TILE; }

  private set(state: MobState, ms = 0) {
    const was = this.engaged;
    this.state = state;
    this.seq++;
    if (!was && this.engaged) { this.home = this.x; this.stuckMs = 0; }
    if (!this.engaged) this.target = null;
    this.until = this.now + ms;
  }

  /** Where it was when a player's screen showed server time `t`. */
  at(t: number): Past {
    const p = this.past;
    if (!p.length || t >= p[p.length - 1].t) return { t, x: this.x, y: this.y, state: this.state };
    let i = p.length - 1;
    while (i > 0 && p[i - 1].t > t) i--;
    const b = p[i], a = p[Math.max(0, i - 1)];
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, state: a.state };
  }

  /** `cutStrike`: this player hit it before its blow landed on their screen, so the blow counts as interrupted. */
  hurt(sid: string, dmg: number, fromX: number, kb: number, hitstunMs: number, cutStrike: boolean): { dead: boolean; staggered: boolean } {
    if (!this.alive) return { dead: false, staggered: false };
    const now = this.now;
    this.damage.set(sid, (this.damage.get(sid) ?? 0) + Math.min(dmg, this.hp));
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      this.set('dead');
      this.vx = this.vy = 0;
      this.respawnAt = now + (Number(this.def.respawn_s) || 15) * 1000;
      return { dead: true, staggered: true };
    }
    // with two players: whoever hits it can pull it off the other, but not more than once every 3 s
    const switchTo = !this.target || (this.target !== sid && now - this.targetSince > 3000);
    const immune = now < this.staggerImmuneUntil || Math.random() < this.feel.staggerRes;
    const winding = (this.state === 'windup' || cutStrike) && !immune;
    if (winding) {
      this.staggerChain = now - this.lastStaggerAt <= STAGGER.windowMs ? this.staggerChain + 1 : 1;
      this.lastStaggerAt = now;
      if (this.staggerChain >= STAGGER.maxChain) { this.staggerImmuneUntil = now + STAGGER.immuneMs; this.staggerChain = 0; }
      this.feint = false;
    }
    const push = kb * (1 - this.feel.kbRes), away = Math.sign(this.x - fromX || 1);
    if (winding || (push > 0 && this.state !== 'return')) {
      this.vx = away * push;
      const stun = hitstunMs * (1 - this.feel.kbRes * 0.5);
      if (winding) this.set('hitstun', Math.max(STAGGER.minMs, stun));
      else if (!immune) this.set('hitstun', stun);
      else if (this.state === 'idle') this.set('approach');
    } else if (this.state === 'idle') this.set('approach');
    if (switchTo && this.engaged) { this.target = sid; this.targetSince = now; }
    return { dead: false, staggered: winding };
  }

  private respawn() {
    this.hp = this.def.hp;
    this.damage.clear();
    this.x = this.home = this.wanderTarget = this.spawnX;
    this.y = this.surface(this.x) - this.box.bottom;
    this.past = [];
    this.respawnAt = 0;
    this.set('idle');
  }

  private pick(players: Target[], aggro: number): Target | undefined {
    const ok = (t: Target) => t.targetable && Math.abs(t.y - this.y) < 140 && this.y - t.y <= MOB_JUMP.maxRisePx;
    return players.filter((t) => ok(t) && Math.abs(t.x - this.x) < aggro).sort((a, b) => Math.abs(a.x - this.x) - Math.abs(b.x - this.x))[0];
  }

  /** One 60 Hz step. Returns true on the step its blow lands (the room then decides who it hit). */
  step(now: number, dtMs: number, players: Target[]): boolean {
    this.now = now;
    if (!this.alive) { if (now >= this.respawnAt) this.respawn(); return false; }
    const struck = this.think(now, dtMs, players);
    this.move(dtMs / 1000);
    this.past.push({ t: now, x: this.x, y: this.y, state: this.state });
    while (this.past.length && this.past[0].t < now - 1500) this.past.shift();
    return struck;
  }

  private think(now: number, dtMs: number, players: Target[]): boolean {
    const aggroPx = ASSUME.aggroTiles * TILE;
    if (this.state === 'idle' && this.def.aggression === 'aggressive') {
      const t = this.pick(players, aggroPx);
      if (t) { this.set('approach'); this.target = t.sid; this.targetSince = now; }
    }
    let t = players.find((p) => p.sid === this.target);
    if (this.engaged && !t?.targetable) { // its target died or left: turn on someone else close by, else go home
      t = this.pick(players, aggroPx);
      this.target = t?.sid ?? null; this.targetSince = now;
      if (!t && this.state !== 'hitstun') this.set('return');
    }
    if (this.engaged && Math.abs(this.x - this.home) > ASSUME.leashTiles * TILE) this.set('return');

    const dx = t ? t.x - this.x : 0, dy = t ? Math.abs(t.y - this.y) : 999, rise = t ? this.y - t.y : 0;
    const sameLevel = Math.abs(rise) <= 40, jumpable = rise > 40 && rise <= MOB_JUMP.maxRisePx, reachable = rise <= MOB_JUMP.maxRisePx;
    const gap = Math.abs(dx) - HERO_HALF_W - this.halfW, toward = Math.sign(dx) || 1;
    let strike = false;

    if (this.engaged && this.state !== 'hitstun') {
      if (sameLevel || rise < -40) this.stuckMs = 0;
      else if (!reachable || jumpable) this.stuckMs += dtMs;
      if (this.stuckMs >= GIVE_UP_MS) {
        this.stuckMs = 0; this.vx = 0;
        this.set('idle');
        this.nextWanderAt = now + 1200;
        this.wanderTarget = this.clampPatrol(this.x + (dx > 0 ? -1 : 1) * (6 + Math.random() * 10) * TILE);
        return false;
      }
    }

    switch (this.state) {
      case 'idle': {
        const w0 = this.wanderTarget - this.x;
        if (now >= this.nextWanderAt && (Math.abs(w0) <= 6 || now >= this.nextWanderAt + 12000)) {
          this.nextWanderAt = now + 600 + Math.random() * 2400;
          this.wanderTarget = Math.random() < 0.12 ? this.x : this.patrol[0] + Math.random() * (this.patrol[1] - this.patrol[0]);
        }
        const w = this.wanderTarget - this.x;
        this.vx = Math.abs(w) > 6 ? Math.sign(w) * this.speed * 0.6 : 0;
        break;
      }
      case 'approach':
        if (now < this.until) { this.vx = 0; break; }
        if (gap <= this.feel.range && dy < 60) {
          if (Math.random() < AI.oddPauseChance) { this.set('pause', rand(AI.oddPauseMs)); break; }
          this.feint = Math.random() < AI.feintChance;
          this.windupMs = rand(this.feel.windupMs);
          this.vx = 0;
          this.set('windup', this.windupMs);
        } else {
          this.vx = gap < AI.minGapPx ? -toward * this.speed : toward * this.speed * AI.chaseSpeedMul;
          if (jumpable && this.down && now >= this.nextJumpAt && Math.abs(dx) < 90) { this.nextJumpAt = now + 750; this.vy = -MOB_JUMP.velocity; }
        }
        break;
      case 'windup':
        this.vx = gap < AI.minGapPx ? -toward * this.speed * 0.5 : 0;
        if (now >= this.until) {
          if (this.feint) {
            this.vx = -toward * 120; this.vy = -160; this.dir = -toward;
            this.set('backoff', rand(AI.repositionMs) * 0.6);
          } else {
            strike = true; // whether it touches anyone is settled per player, on the moment they saw it (room.ts)
            this.vx = toward * (MOB_KIND[this.id]?.lungeVx ?? 90);
            this.set('recover', timed(AI.recoverMs));
          }
        }
        break;
      case 'recover':
        if (now >= this.until) {
          const r = Math.random();
          if (r < AI.backOffChance) { this.dir = -toward; this.set('backoff', rand(AI.repositionMs)); }
          else if (r < AI.backOffChance + AI.circleChance && this.down && !CONTACT.noBump.includes(this.id)) {
            this.vx = toward * (Math.abs(dx) + HERO_HALF_W * 2 + 40) * 1.6; this.vy = -AI.hopVelocity;
            this.set('hop', 250);
          } else this.set('pause', timed(AI.idlePauseMs));
        } else this.vx *= 0.85; // per 60 fps frame
        break;
      case 'backoff':
        this.vx = this.dir * this.speed * AI.backOffSpeedMul;
        if (now >= this.until) this.set('pause', timed(AI.idlePauseMs));
        break;
      case 'hop':
        if (now >= this.until && this.down) this.set('pause', timed(AI.idlePauseMs));
        break;
      case 'pause':
        this.vx = gap < AI.minGapPx ? -toward * this.speed : 0;
        if (now >= this.until) this.set('approach', timed(AI.approachDelayMs));
        break;
      case 'hitstun':
        this.vx *= 0.9; // per 60 fps frame
        if (now >= this.until) this.set(Math.random() < 0.5 ? 'pause' : 'approach', timed(AI.idlePauseMs) * 0.5);
        break;
      case 'return': {
        const back = this.home - this.x;
        this.vx = Math.sign(back) * this.speed * 2.2;
        if (Math.abs(back) < 8) { this.set('idle'); this.hp = this.def.hp; this.damage.clear(); this.vx = 0; }
        break;
      }
    }
    if (this.state === 'backoff') this.flip = this.dir < 0;
    else if (this.engaged && this.state !== 'hop') this.flip = dx < 0;
    else if (Math.abs(this.vx) > 1) this.flip = this.vx < 0;
    if (this.engaged && !['hop', 'hitstun'].includes(this.state) && gap <= 0 && dy < 60 && Math.sign(this.vx) === toward) this.vx = 0;
    return strike;
  }

  private clampPatrol(x: number) { return Math.min(this.patrol[1], Math.max(this.patrol[0], x)); }

  private move(dt: number) {
    const { hw, bottom } = this.box;
    this.vy += ASSUME.gravity * dt;
    const wasDown = this.down;
    this.wallL = this.wallR = false;
    let nx = this.x + this.vx * dt;
    if (nx < hw) nx = hw;
    if (nx > W - hw) nx = W - hw;
    for (const b of GEO.blocks ?? []) {
      const l = b.x * TILE, r = (b.x + b.w) * TILE, t = FEET_Y - b.h * TILE;
      if (this.y + bottom <= t + 0.6 || nx + hw <= l || nx - hw >= r) continue;
      const d = Math.sign(this.vx);
      const up = wasDown && d ? stepUpTo(GEO, FEET_Y, this.x + d * (hw + 3), this.y + bottom) : null;
      if (up != null) { this.y = up - bottom - 0.5; continue; } // half-tile slopes, as Kind.move
      if (this.x + hw <= l + 1) { nx = l - hw; this.wallR = true; } else if (this.x - hw >= r - 1) { nx = r + hw; this.wallL = true; }
    }
    if ((this.wallL || this.wallR) && this.state === 'idle') this.wanderTarget = this.clampPatrol(this.x + (this.wallL ? 1 : -1) * (2 + Math.random() * 6) * TILE);
    this.x = nx;
    const feet0 = this.y + bottom;
    let feet = feet0 + this.vy * dt, floor = FEET_Y;
    for (const b of GEO.blocks ?? []) if (this.x + hw > b.x * TILE && this.x - hw < (b.x + b.w) * TILE) floor = Math.min(floor, FEET_Y - b.h * TILE);
    if (this.vy >= 0) for (const p of GEO.platforms) { // one-way ledges catch only a falling mob
      const t = GROUND_Y - p.y * TILE;
      if (this.x + hw > p.x * TILE && this.x - hw < (p.x + p.w) * TILE && feet0 <= t + 0.5) floor = Math.min(floor, t);
    }
    this.down = this.vy >= 0 && feet >= floor - 0.01;
    if (this.down) { feet = floor; this.vy = 0; }
    this.y = feet - bottom;
  }
}
