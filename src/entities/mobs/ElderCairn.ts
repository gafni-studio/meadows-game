/**
 * v0.5.100 the Elder Cairn (Windcrest Ruins mini-boss, Lv 15). Wired like the Hollow Stag (own AI over Monster, arena-bound,
 * heavy, heals when the Hero walks out) but gentler: two readable moves, a slow walk, no phase rush and never a screen shake.
 *  - Slam: rears its stone arms (the rig's `attack` clip, its `hit` key on the strike), then pounds the ground in front.
 *  - Ground wave: stomps (the `wave` clip, `hit` = the stomp); a low wave of earth rolls along the floor toward the Hero.
 *    Jump it, or be off the floor. Below half HP the waves come a little more often.
 * Damage goes through strikePlayer (the scene's normal hit roll, defense, Rage, Mana Shield).
 */
import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { ART } from '../../view';
import { Monster, Target, Attack } from '../Monster';
import { burst } from './looks';
import { MOB_RIGS, ELDER_WAVE_CLIP } from '../../anim/clipMap';
import { stripAnim } from '../../scenes/world/windcrestFx';

type Move = 'walk' | 'slam_wind' | 'slam' | 'wave_wind' | 'wave' | 'rest';

export const ELDER = {
  slamWindMs: 950, slamReach: 92, slamMult: 1.1,
  waveWindMs: 1050, waveMult: 0.8, waveSpeed: 115, waveReach: 420, waveHalfW: 20, waveClear: 16,
  waveEveryMs: [7500, 5200] as [number, number], firstWaveMs: 3500,
  restMs: [800, 1200] as [number, number],
};

interface Wave { x: number; dir: number; dist: number; hit: boolean; spr?: Phaser.GameObjects.Sprite }

const rand = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0]);

export class ElderCairn extends Monster {
  private move: Move = 'walk';
  private moveUntil = 0;
  private nextWaveAt = 0;
  private waves: Wave[] = [];
  private half = false;

  private get lo() { return (this.opts.arena?.[0] ?? 0) * TILE + this.halfW; }
  private get hi() { return (this.opts.arena?.[1] ?? 9999) * TILE - this.halfW; }
  private inArena(x: number) { return x >= this.lo - this.halfW - TILE && x <= this.hi + this.halfW + TILE; }

  private go(move: Move, ms: number) {
    this.move = move;
    this.moveUntil = this.scene.time.now + ms;
    this.restoreTint();
    const clip = move === 'slam_wind' ? MOB_RIGS.elder_cairn.clips.attack : move === 'wave_wind' ? ELDER_WAVE_CLIP : undefined;
    if (this.puppet && clip) { // the clip is stretched so its `hit` key lands on the strike / stomp
      const at = this.puppet.eventAt(clip, 'hit');
      this.holdClip = clip;
      this.puppet.play(clip, { restart: true, once: true, speed: at > 0 ? at / Math.max(80, ms) : 1 });
    }
    this.alert.setVisible(move.endsWith('_wind'));
  }

  /** Heavy: no knockback and no hitstun; it only flashes. */
  hurt(dmg: number): boolean {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.lastHurtAt = Date.now();
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => { if (this.alive) this.restoreTint(); });
    if (this.hp <= 0) { this.die(); return true; }
    if (!this.half && this.hp <= this.def.hp / 2) {
      this.half = true;
      burst(this.scene, this.x, this.y - this.visH * 0.85, 14, 0xffd890, { size: 2.6, spread: 50, up: 30, ms: 1100, add: true });
    }
    return false;
  }

  tick(now: number, t: Target): Attack {
    if (!this.alive) return null;
    const body = this.body2;
    const dx = t.x - this.x;
    const toward = Math.sign(dx) || 1;
    this.tickWaves(now, t);
    const playerIn = t.targetable && this.inArena(t.x) && Math.abs(t.y - this.y) < 200;

    if (!playerIn) { // let a Hero who walked out go; walk home and mend
      if (this.move !== 'walk') this.go('walk', 0);
      const home = (this.lo + this.hi) / 2;
      body.setVelocityX(Math.abs(home - this.x) > 10 ? Math.sign(home - this.x) * this.speed : 0);
      if (this.hp < this.def.hp && Math.abs(home - this.x) <= 10) { this.hp = this.def.hp; this.half = false; }
      this.state = 'idle';
      this.face(body.velocity.x);
      this.clampArena();
      this.drawUi();
      return null;
    }
    this.state = 'approach';
    switch (this.move) {
      case 'walk': {
        this.face(dx);
        const gap = Math.abs(dx) - t.halfW - this.halfW;
        body.setVelocityX(gap > 24 ? toward * this.speed : 0);
        if (!this.nextWaveAt) this.nextWaveAt = now + ELDER.firstWaveMs;
        if (now >= this.nextWaveAt && Math.abs(dx) > 70) {
          this.nextWaveAt = now + ELDER.waveEveryMs[this.half ? 1 : 0];
          this.go('wave_wind', ELDER.waveWindMs);
          body.setVelocityX(0);
          break;
        }
        if (gap < ELDER.slamReach - 30) { this.go('slam_wind', ELDER.slamWindMs); body.setVelocityX(0); }
        break;
      }
      case 'slam_wind':
        body.setVelocityX(0);
        if (now >= this.moveUntil) { this.go('slam', 320); this.doSlam(t); }
        break;
      case 'wave_wind':
        body.setVelocityX(0);
        if (now >= this.moveUntil) { this.go('wave', 420); this.sendWave(toward); }
        break;
      case 'slam':
      case 'wave':
      case 'rest':
        body.setVelocityX(0);
        if (now >= this.moveUntil) {
          if (this.move === 'rest') { this.holdClip = undefined; this.go('walk', 0); } else this.go('rest', rand(ELDER.restMs));
        }
        break;
    }
    this.clampArena();
    this.drawUi();
    return null;
  }

  private doSlam(t: Target) {
    const fx = this.flipX ? -1 : 1;
    const at = this.x + fx * (this.halfW + 24);
    burst(this.scene, at, this.y - 4, 16, 0xa49c88, { size: 3.6, spread: 60, up: 22, ms: 700 });
    const ring = this.scene.add.ellipse(at, this.y - 3, 26, 8).setStrokeStyle(3, 0xd8d0b8, 0.85).setDepth(9.5);
    this.scene.tweens.add({ targets: ring, scaleX: 4, scaleY: 2, alpha: 0, duration: 360, onComplete: () => ring.destroy() });
    const ddx = (t.x - this.x) * fx;
    if (t.targetable && ddx > -24 && ddx < ELDER.slamReach + t.halfW + this.halfW * 0.4 && Math.abs(t.y - this.y) < 80) this.strikePlayer?.(ELDER.slamMult, this.x);
  }

  /** The wave starts at its front foot and rolls along the arena floor toward the Hero. */
  private sendWave(dir: number) {
    const x = this.x + dir * this.halfW * 0.8;
    const w: Wave = { x, dir, dist: 0, hit: false };
    const sc = this.scene;
    if (sc.textures.exists('wc.ground_wave_strip')) {
      w.spr = sc.add.sprite(x, this.y + 2, 'wc.ground_wave_strip', 0).setOrigin(0.5, 1).setScale(ART).setDepth(9.4).setFlipX(dir < 0).play(stripAnim(sc, 'ground_wave_strip'));
    }
    burst(sc, x, this.y - 2, 12, 0x9a8f78, { size: 3, spread: 30, up: 16, ms: 600 });
    this.waves.push(w);
  }

  private tickWaves(now: number, t: Target) {
    if (!this.waves.length) return;
    const dt = Math.min(0.1, (now - (this.lastWaveTick || now)) / 1000);
    this.lastWaveTick = now;
    const floor = this.y;
    for (const w of this.waves) {
      w.x += w.dir * ELDER.waveSpeed * dt;
      w.dist += ELDER.waveSpeed * dt;
      w.spr?.setPosition(w.x, floor + 2);
      if (Math.random() < 0.25) burst(this.scene, w.x - w.dir * 10, floor - 2, 1, 0x8f866f, { size: 2.2, spread: 10, up: 8, ms: 400 });
      // a Hero standing on the floor (feet within waveClear of it) is caught; one in the air or on a ledge is not
      if (!w.hit && t.targetable && Math.abs(t.x - w.x) < ELDER.waveHalfW + t.halfW * 0.5 && t.y > floor - ELDER.waveClear && t.y < floor + 20) {
        w.hit = true;
        this.strikePlayer?.(ELDER.waveMult, w.x - w.dir * 30);
      }
    }
    const lo = (this.opts.arena?.[0] ?? 0) * TILE, hi = (this.opts.arena?.[1] ?? 9999) * TILE;
    for (const w of this.waves) if (w.dist >= ELDER.waveReach || w.x < lo || w.x > hi) { if (w.spr) this.fadeOut(w.spr); w.spr = undefined; w.dist = Infinity; }
    this.waves = this.waves.filter((w) => w.dist !== Infinity);
  }
  private lastWaveTick = 0;

  private fadeOut(s: Phaser.GameObjects.Sprite) { this.scene.tweens.add({ targets: s, alpha: 0, duration: 220, onComplete: () => s.destroy() }); }
  private clearWaves() { for (const w of this.waves) if (w.spr) this.fadeOut(w.spr); this.waves = []; }

  private face(vx: number) { if (Math.abs(vx) > 1) this.setFlipX(vx < 0); }

  private clampArena() {
    if (!this.opts.arena) return;
    if (this.x < this.lo) { this.x = this.lo; this.body2.setVelocityX(Math.max(0, this.body2.velocity.x)); }
    if (this.x > this.hi) { this.x = this.hi; this.body2.setVelocityX(Math.min(0, this.body2.velocity.x)); }
  }

  die() {
    this.clearWaves();
    this.holdClip = undefined;
    super.die();
    this.alert.setVisible(false);
  }

  restDead(remainMs: number) {
    this.clearWaves();
    super.restDead(remainMs);
    this.alert.setVisible(false);
  }

  respawn() {
    super.respawn();
    this.half = false;
    this.holdClip = undefined;
    this.go('walk', 0);
    this.nextWaveAt = 0;
  }

  destroy(fromScene?: boolean) {
    this.waves.forEach((w) => w.spr?.destroy());
    this.waves = [];
    super.destroy(fromScene);
  }
}
