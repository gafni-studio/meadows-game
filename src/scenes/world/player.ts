import Phaser from 'phaser';
import { nearSecret } from './secrets';
import { playSfx } from '../../systems/Sfx';
import { consumableEffect, DB } from '../../data/db';
import { nearestStop } from '../../systems/travel';
import { ANIM, ASSUME, REGEN } from '../../data/assumptions';
import { AREAS } from '../../world/areas';
import { groundAt, stepUpTo } from '../../world/surface';
import { TILE } from '../../data/assumptions';
import { Game } from '../../systems/GameState';
import * as P from '../../systems/Player';
import * as Fx from '../../systems/CombatFx';
import { toggleSit } from './puppets';
import { COMBAT, classicCombat } from '../../systems/combatFeel';
import { isAttackClip, HERO_CLIPS, HERO_MORE } from '../../anim/clipMap';
import { slotAction } from '../../systems/Keybinds';
import type { WorldScene } from '../WorldScene';
import { cachedText } from './textCache';

/** v0.5.2: walking pace in towns, running pace elsewhere (px/s). */
export const moveSpeed = (scene: WorldScene): number => (scene.geo.town ? ASSUME.townSpeed : ASSUME.playerSpeed);

/** Walk, jump, attack and hotbar keys for one frame (moved out of WorldScene.update). */
export function playerInput(scene: WorldScene, time: number, delta: number, menu: boolean): void {
  const body = scene.player.body as Phaser.Physics.Arcade.Body;
  if (!Game.dead && !menu) {
    const speedMul = scene.buffActive('mint_sprig') ? 1 + (consumableEffect('mint_sprig').buff?.speedPct ?? 0) / 100 : 1;
    let vx = 0;
    if (scene.controls.down('left')) vx -= 1;
    if (scene.controls.down('right')) vx += 1;
    // let a hit's knockback play out briefly before input takes over again
    // v0.3.0: ladders and ropes. While climbing, nothing else moves the Hero.
    if (climb(scene, time, delta, vx)) return;
    // v0.4.3: X toggles sitting; moving, jumping or attacking (or a hit, see heroHurt) ends it
    if (scene.controls.pressed('sit')) toggleSit(scene);
    else if (scene.heroState.sitting && (vx !== 0 || scene.controls.pressed('jump') || scene.controls.down('up') || scene.controls.down('attack'))) scene.heroState.sitting = false;
    // v0.5.17: Down on the ground crouches (no walking); a basic swing roots him briefly on the ground, in the air he keeps his momentum
    const grounded = body.blocked.down;
    const classic = classicCombat();
    // v0.5.18: Shift dashes (cancels attack recovery, brief i-frames); `?combat=classic` has no dash
    if (!classic && scene.controls.pressed('dash') && Game.now >= scene.dashReadyAt && time >= scene.knockUntil) startDash(scene, body, vx);
    const dashing = !classic && Game.now < scene.dashUntil;
    const crouch = grounded && scene.controls.down('down') && !Game.dead && !dashing;
    scene.heroState.crouching = crouch;
    if (crouch) scene.heroState.sitting = false;
    // v0.5.18: no swing root any more: he keeps his momentum and only his facing is locked for a moment (classic: the 240 ms root)
    const rooted = classic && grounded && Game.now < scene.swingLockUntil;
    const faceLocked = !classic && Game.now < scene.faceLockUntil;
    if (dashing) body.setVelocityX(scene.dashDir * COMBAT.dash.speed);
    else if (time >= scene.knockUntil) body.setVelocityX(rooted ? 0 : vx * moveSpeed(scene) * speedMul * (crouch ? 0.45 : 1)); // v0.5.21a: crouch-walk
    if (vx !== 0 && !rooted && !faceLocked && !dashing) { scene.facing = vx; scene.player.setFlipX(vx < 0); }
    // v0.5.18: Up only climbs (Space jumps); classic keeps Up as a jump
    const jump = scene.controls.pressed('jump') || (classic && scene.controls.pressed('up') && !climbAt(scene, 'up'));
    if (jump && body.blocked.down) {
      // down + jump on a one-way ledge drops through it
      if (scene.controls.down('down') && onLedge(scene)) { scene.dropUntil = time + 260; body.setVelocityY(80); }
      else { body.setVelocityY(-ASSUME.jumpVelocity); playSfx('jump'); }
    }
    if (vx !== 0 && !crouch && body.blocked.down && (vx < 0 ? body.blocked.left : body.blocked.right)) {
      const top = stepUpTo(scene.geo, scene.groundY + 4, scene.player.x + vx * (body.halfWidth + 3), body.bottom);
      if (top != null) scene.player.y = top - 0.5;
    }

    // v0.2.3: buffer a swing pressed during recovery so the next hit fires as soon as ready.
    // v0.5.18: the buffered swing waits for as long as it takes (no expiry), and carries the chain and the Up / Down direction
    const dir = classic ? undefined : scene.controls.down('up') ? 'up' as const : !grounded && scene.controls.down('down') ? 'down' as const : undefined;
    const swing = () => scene.trySwing(1.0, 0, 'basic', classic ? {} : { chain: true, dir });
    if (scene.controls.pressed('attack')) {
      if (!swing()) scene.pendingAttack = true;
    } else if (scene.pendingAttack) {
      if (swing()) scene.pendingAttack = false;
    } else if (scene.controls.down('attack')) {
      swing();
    }
    for (let i = 0; i < 7; i++) {
      if (scene.controls.pressed(slotAction(i))) scene.useHotbar(i);
      else if (scene.controls.down(slotAction(i))) scene.holdRecast(i); // v0.5.59: a held skill key recasts like held F
    }
    if (scene.controls.pressed('interact')) scene.interact();
    else if (scene.controls.pressed('up') && nearSecret(scene)) scene.interact(); // v0.5.36: Up also opens a hidden landmark
    // Walk wobble: ~35% slower than v0.1.2 (period 95 vs 70) and tied to actual move speed.
    const spd = Math.abs(body.velocity.x);
    if (spd > 8 && body.blocked.down) {
      scene.walkT += delta * (spd / moveSpeed(scene));
      scene.player.setAngle(Math.sin(scene.walkT / ANIM.heroWalkPeriod) * 5);
    } else scene.player.setAngle(0);
  } else {
    scene.controls.clear();
    scene.pendingAttack = false;
    if (!Game.dead && body.blocked.down) body.setVelocityX(0);
  }
}

/** v0.5.18: the dash. Direction = held direction, else facing. */
function startDash(scene: WorldScene, body: Phaser.Physics.Arcade.Body, vx: number): void {
  const d = COMBAT.dash, now = Game.now;
  const dir = vx || scene.facing;
  scene.dashDir = dir;
  scene.facing = dir;
  scene.player.setFlipX(dir < 0);
  scene.dashUntil = now + d.ms;
  playSfx('dash');
  scene.dashReadyAt = now + d.cooldownMs;
  scene.faceLockUntil = 0;
  scene.knockUntil = 0;
  scene.swingReadyAt = Math.min(scene.swingReadyAt, now); // cancels attack recovery
  Game.invulnUntil = Math.max(Game.invulnUntil, now + d.iframesMs);
  scene.heroState.sitting = false;
  // v0.5.21a: drop an attack clip that is already playing; one started during / after the dash is left alone (see updatePuppets)
  const h = scene.heroPuppet;
  if (h?.busy && (isAttackClip(h.name) || h.name === HERO_MORE.cast)) h.play(HERO_CLIPS.stand, { restart: true });
  body.setVelocityX(dir * d.speed);
}

/** Out-of-combat HP regen (assumptions.REGEN). */
export function regen(scene: WorldScene, time: number, delta: number): void {
  const p = Game.player;
  const max = P.maxHp(p);
  if ((Game.buffs.soul_guard ?? 0) <= time) Game.shield = 0;
  if ((Game.buffs.mana_shield ?? 0) <= Date.now()) Game.manaShield = 0;
  const active = time - scene.lastCombatAt > REGEN.delayMs && p.hp < max;
  Game.regenActive = active;
  scene.glow.clear();
  if (Game.dead) return; // v0.5.4: no regen glow or "+" on the death pose
  // Buff visuals must use wall-clock (Date.now), same as Game.buffs. Using the
  // scene clock here left Dig In's aura on forever after v0.2.1 (Date.now() >> scene time).
  const wall = Date.now();
  if (Game.shield > 0 && (Game.buffs.soul_guard ?? 0) > wall) {
    const a = 0.3 + 0.15 * Math.sin(wall / 160);
    scene.glow.lineStyle(3, 0x9fe0ff, a).strokeEllipse(scene.player.x, scene.player.y - 22, 52, 58);
  }
  if ((Game.buffs.dig_in ?? 0) > wall) {
    const a = 0.35 + 0.2 * Math.sin(wall / 180);
    scene.glow.lineStyle(4, 0xc4a06a, a).strokeEllipse(scene.player.x, scene.player.y - 18, 60, 52);
    scene.glow.fillStyle(0xc4a06a, 0.08 + 0.05 * Math.sin(wall / 180));
    scene.glow.fillEllipse(scene.player.x, scene.player.y - 18, 60, 52);
  }
  if (Game.manaShield > 0 && (Game.buffs.mana_shield ?? 0) > wall) Fx.wardGlow(scene.glow, scene.player.x, scene.player.y - 22, wall);
  if (!active) return;
  const perSec = P.hpRegenPerSec(p);
  p.hp = Math.min(max, p.hp + (perSec * delta) / 1000);
  const a = 0.25 + 0.15 * Math.sin(time / 200);
  scene.glow.fillStyle(0x7dff9b, a).fillEllipse(scene.player.x, scene.player.y - 4, 44, 12);
  if (Math.random() < delta / 250) {
    // v0.5.76: a shared texture (was a new Text, canvas and GPU upload ~4x a second)
    const t = cachedText(scene, scene.player.x + (Math.random() - 0.5) * 30, scene.player.y - 20, '+', { fontFamily: 'monospace', fontSize: '14px', color: '#7dff9b', stroke: '#000', strokeThickness: 3 }).setDepth(12);
    scene.tweens.add({ targets: t, y: t.y - 30, alpha: 0, duration: 800, onComplete: () => t.destroy() });
  }
}

export function die(scene: WorldScene): void {
  const p = Game.player;
  p.hp = 0;
  Game.dead = true;
  const lost = P.applyDeathPenalty(p);
  (scene.player.body as Phaser.Physics.Arcade.Body).setVelocityX(0);
  Game.toast(`You were defeated. Lost ${lost} XP. Returning to ${DB.areas[nearestStop(scene.areaId, Game.player.level)]?.name ?? 'town'}…`, 'warn');
  Game.events.emit('dead', true);
  Game.changed();
  scene.time.delayedCall(ASSUME.respawnDelayMs, () => {
    scene.cameras.main.fadeOut(ASSUME.respawnFadeMs, 0, 0, 0);
    scene.time.delayedCall(ASSUME.respawnFadeMs, () => respawn(scene));
  });
}

function respawn(scene: WorldScene): void {
  const p = Game.player;
  {
    Game.dead = false;
    p.hp = P.maxHp(p);
    p.mp = P.maxMp(p);
    Game.buffs = {};
    Game.events.emit('dead', false);
    const stop = nearestStop(scene.areaId, Game.player.level); // v0.5.33: nearest town / camp, not always Sunfield
    scene.scene.restart({ area: stop, x: AREAS[stop].spawnX });
  }
}

/** v0.3.0 climbing speeds (px/s). */
const CLIMB = { speed: 120, grabPx: 28 } // v0.5.3: 28 (was 15) for ladders and ropes alike;

/** A climb the Hero can grab going up (feet on it) or down (standing on its top). */
function climbAt(scene: WorldScene, dir: 'up' | 'down'): WorldScene['climbs'][number] | undefined {
  const x = scene.player.x;
  const feet = (scene.player.body as Phaser.Physics.Arcade.Body).bottom;
  return scene.climbs.find((c) => Math.abs(c.x - x) < CLIMB.grabPx
    && (dir === 'up' ? feet > c.top + 4 && feet <= c.bottom + 8 : Math.abs(feet - c.top) <= 10));
}

/** Standing on a one-way ledge (not on solid ground). */
function onLedge(scene: WorldScene): boolean {
  const feet = (scene.player.body as Phaser.Physics.Arcade.Body).bottom;
  const solid = scene.groundY + 4 - groundAt(scene.geo, scene.player.x / TILE) * TILE;
  return Math.abs(feet - solid) > 8;
}

export function letGo(scene: WorldScene): void {
  const body = scene.player.body as Phaser.Physics.Arcade.Body;
  scene.climbing = null;
  body.setAllowGravity(true);
  scene.player.setAngle(0);
}

/** Grab, climb and leave ladders / ropes / vines. Returns true while the Hero is on one. */
function climb(scene: WorldScene, time: number, delta: number, vx: number): boolean {
  const body = scene.player.body as Phaser.Physics.Arcade.Body;
    const up = scene.controls.down('up'), down = scene.controls.down('down');
  if (!scene.climbing) {
    if (time < scene.knockUntil || time < scene.climbCooldownUntil) return false; // v0.5.21a: no instant re-grab after a jump-off
    // v0.5.17: a brief tap of Up still grabs (the key can be up again before the next frame)
    const c = up || scene.controls.recent('up') ? climbAt(scene, 'up') : down && body.blocked.down && !scene.controls.down('jump') ? climbAt(scene, 'down') : undefined;
    if (!c) return false;
    scene.climbing = c;
    body.setAllowGravity(false);
    body.setVelocity(0, 0);
    scene.player.x = c.x;
    if (!up && !scene.controls.recent('up')) scene.player.y += 8; // step down past the ledge lip
    scene.pendingAttack = false;
  }
  const c = scene.climbing;
  if (scene.controls.pressed('jump')) {
    // jump off, sideways if a direction is held
    letGo(scene);
    scene.climbCooldownUntil = time + 260;
    body.setVelocity(vx * moveSpeed(scene), vx ? -260 : 0);
    if (vx) { scene.facing = vx; scene.player.setFlipX(vx < 0); }
    return false;
  }
  const dy = up ? -1 : down ? 1 : 0;
  body.setVelocity(0, dy * CLIMB.speed);
  scene.player.x = c.x;
  if (dy) { scene.walkT += delta; scene.player.setAngle(Math.sin(scene.walkT / 70) * 6); }
  const feet = body.bottom + (dy * CLIMB.speed * delta) / 1000;
  if (dy < 0 && feet <= c.top) { letGo(scene); scene.player.y = c.top - 6; body.setVelocity(0, 0); return false; }
  if (dy > 0 && feet >= c.bottom) { letGo(scene); return false; }
  return true;
}
