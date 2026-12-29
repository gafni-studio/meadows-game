/**
 * v0.2.5 combat feel: slash trails timed to the real hit range, impact-frame
 * damage, hit-stop, crit shake, sparks, and a distinct animation per skill.
 * Drawn with Phaser Graphics / tweens (no extra art required).
 */
import Phaser from 'phaser';
import { ASSUME } from '../data/assumptions';
import { playSheet } from './fxChibi';

export const FX = {
  /** Basic slash duration and the moment the blade crosses the hitting line. */
  basicMs: 130,
  basicImpactMs: 70,
  /** Power Strike: raise, then smash. Impact near the bottom of the smash. */
  // v0.2.6: this overhead smash is now the NORMAL attack.
  smashWindupMs: 90,
  smashMs: 120,
  smashImpactMs: 170, // windup + most of the smash
  /** v0.2.6 Power Strike: a forward axe cut from the rear hip. Impact when the blade is level in front. */
  axeWindupMs: 45,
  axeMs: 140,
  axeImpactMs: 125, // after the wind-up: with Quad.easeIn the blade is level (impact) at ~0.89 of axeMs
  /** v0.2.6 Flame Cleave: the fire front travels the full range in flameMs; damage lands as it reaches each target. */
  earthMs: 280,
  earthImpactMs: 110,
  flameMs: 260,
  flameImpactMs: 90,
  rootMs: 260,
  rootImpactMs: 100,
  rageMs: 480,
  hitstopBasic: 48,   // ~3 frames
  hitstopCrit: 72,    // ~4 frames
  hitstopSmash: 90,
  hitstopSkill: 64,
};

type SC = Phaser.Scene;

function g(scene: SC, depth = 14): Phaser.GameObjects.Graphics {
  return scene.add.graphics().setDepth(depth);
}

/** Freeze the world for a few frames. Scene timers still run so impact callbacks fire. */
export function hitStop(scene: SC, ms: number): void {
  const st = scene as SC & { __hitResume?: Phaser.Time.TimerEvent };
  if (st.__hitResume) { st.__hitResume.remove(false); st.__hitResume = undefined; }
  scene.tweens.timeScale = 0;
  scene.physics.world.pause();
  st.__hitResume = scene.time.delayedCall(ms, () => {
    scene.tweens.timeScale = 1;
    if (scene.physics.world.isPaused) scene.physics.world.resume();
    st.__hitResume = undefined;
  });
}

export function shake(scene: SC, duration = 70, intensity = 0.004): void {
  scene.cameras.main.shake(duration, intensity);
}

/** Sparks bursting from a hit. Gold-tinted on a crit. */
export function hitSparks(scene: SC, x: number, y: number, crit = false, color = 0xfff2c0): void {
  // v0.4.4: the painted hit_spark pops on every hit (2x at game size so it reads; bigger on a crit); the drawn sparks stay only as the fallback without art
  if (playSheet(scene, 'hit_spark', x, y, 1, { scale: crit ? 3 : 2, angle: Math.random() * 360 })) {
    if (crit) {
      const flash = scene.add.circle(x, y, 8, 0xffe066, 0.7).setDepth(15);
      scene.tweens.add({ targets: flash, scale: 28 / 8, alpha: 0, duration: 160, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    }
    return;
  }
  const n = crit ? 14 : 8;
  const c = crit ? 0xffe066 : color;
  for (let i = 0; i < n; i++) {
    const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
    const spd = (crit ? 140 : 90) + Math.random() * 90;
    const sz = (crit ? 3.5 : 2.2) + Math.random() * 2;
    const d = scene.add.rectangle(x, y, sz, sz * (0.6 + Math.random()), c, 1).setDepth(16).setAngle(Math.random() * 180);
    const vx = Math.cos(ang) * spd;
    const vy = Math.sin(ang) * spd - 40;
    scene.tweens.add({
      targets: d,
      x: x + vx * 0.22,
      y: y + vy * 0.22 + 18,
      alpha: 0,
      scale: 0.2,
      duration: crit ? 280 : 200,
      ease: 'Cubic.easeOut',
      onComplete: () => d.destroy(),
    });
  }
  if (crit) {
    const flash = scene.add.circle(x, y, 8, 0xffe066, 0.7).setDepth(15);
    scene.tweens.add({ targets: flash, scale: 28 / 8, alpha: 0, duration: 160, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
  }
}

/** Brief white flash at the point of impact. */
export function impactFlash(scene: SC, x: number, y: number, color = 0xffffff, r = 22): void {
  const c = scene.add.circle(x, y, 6, color, 0.85).setDepth(15);
  scene.tweens.add({ targets: c, scale: r / 6, alpha: 0, duration: 140, ease: 'Cubic.easeOut', onComplete: () => c.destroy() });
  // v0.5.77: the four rays share one Graphics and one counter tween (were 4 Graphics + 8 tweens per hit). Same rays, same timing.
  const ln = g(scene, 15);
  const rays = (d: number, alpha: number) => {
    ln.clear().lineStyle(2, color, alpha);
    for (let i = 0; i < 4; i++) { const a = (Math.PI / 2) * i + Math.PI / 4; ln.lineBetween(x + Math.cos(a) * 4, y + Math.sin(a) * 4, x + Math.cos(a) * d, y + Math.sin(a) * d); }
  };
  ln.lineStyle(2, color, 0.9);
  for (let i = 0; i < 4; i++) { const a = (Math.PI / 2) * i + Math.PI / 4; ln.lineBetween(x, y, x + Math.cos(a) * 8, y + Math.sin(a) * 8); }
  scene.tweens.add({ targets: ln, alpha: 0, duration: 150, onComplete: () => ln.destroy() });
  // stretch the lines out
  scene.tweens.addCounter({ from: 8, to: 26, duration: 150, ease: 'Cubic.easeOut', onUpdate: (tw) => { if (ln.scene) rays(tw.getValue() ?? 0, 1 - tw.progress); } });
}

/**
 * A sweeping slash trail that reaches `reach` px (the actual melee hit range).
 * The blade travels from high over the shoulder, across horizontal (the impact
 * frame), and through to a follow-through. Returns nothing; caller times damage
 * to FX.basicImpactMs.
 */
export function slashArc(scene: SC, ox: number, oy: number, facing: number, opts?: { reach?: number; color?: number; duration?: number; thick?: number; onImpact?: () => void }): void {
  const reach = opts?.reach ?? ASSUME.meleeReach;
  const color = opts?.color ?? 0xf4f1e4;
  const dur = opts?.duration ?? FX.basicMs;
  const thick = opts?.thick ?? 11;
  const gfx = g(scene, 13);
  const tip = g(scene, 14);
  const start = facing > 0 ? Phaser.Math.DegToRad(-115) : Phaser.Math.DegToRad(295); // #248: 180 - (-115), so the left sweep runs over the top to the front, not through the right
  const end = facing > 0 ? Phaser.Math.DegToRad(55) : Phaser.Math.DegToRad(125);
  const cx = ox;
  const cy = oy;
  const trail: number[] = [];
  let impacted = false;
  scene.tweens.addCounter({
    from: 0, to: 1, duration: dur, ease: 'Cubic.easeIn',
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 0;
      // v0.2.7: damage is applied from inside the slash, when the blade crosses the hitting line.
      if (!impacted && tw.elapsed >= FX.basicImpactMs) { impacted = true; opts?.onImpact?.(); }
      const ang = start + (end - start) * t;
      trail.push(ang);
      if (trail.length > 12) trail.shift();
      gfx.clear();
      tip.clear();
      for (let i = 0; i < trail.length; i++) {
        const a0 = i === 0 ? trail[i] : trail[i - 1];
        const a1 = trail[i];
        const fade = (i + 1) / trail.length;
        const w = thick * (0.35 + 0.65 * fade);
        gfx.lineStyle(w, color, 0.25 + 0.75 * fade);
        gfx.beginPath();
        gfx.arc(cx, cy, reach - 2, Math.min(a0, a1), Math.max(a0, a1), false);
        gfx.strokePath();
      }
      // bright cutting edge + tip at current angle
      gfx.lineStyle(3.5, 0xffffff, 1);
      gfx.beginPath();
      gfx.arc(cx, cy, reach, ang - facing * 0.18, ang, facing < 0);
      gfx.strokePath();
      const tx = cx + Math.cos(ang) * reach;
      const ty = cy + Math.sin(ang) * reach;
      tip.fillStyle(0xffffff, 0.95);
      tip.fillCircle(tx, ty, 4.5);
    },
    onComplete: () => {
      scene.tweens.add({ targets: [gfx, tip], alpha: 0, duration: 80, onComplete: () => { gfx.destroy(); tip.destroy(); } });
    },
  });
}

/**
 * Power Strike: the sword rises, hangs a beat, then slams down. A wide impact
 * flash lands at the bottom of the smash — that's the damage frame.
 */
export function overheadSmash(scene: SC, ox: number, oy: number, facing: number, reach = ASSUME.meleeReach, onImpact?: () => void): void {
  const gfx = g(scene, 13);
  const rise = FX.smashWindupMs;
  const smash = FX.smashMs;
  const top = facing > 0 ? Phaser.Math.DegToRad(-150) : Phaser.Math.DegToRad(330);
  const bot = facing > 0 ? Phaser.Math.DegToRad(80) : Phaser.Math.DegToRad(100);
  const sword = scene.add.rectangle(ox, oy, 6, reach * 0.92, 0xffe08a, 0).setOrigin(0.5, 1).setDepth(13).setAngle(facing > 0 ? -20 : 20);
  sword.setFillStyle(0xffe08a, 0.95);
  // rise
  scene.tweens.add({
    targets: sword, angle: facing > 0 ? -150 : 150, duration: rise, ease: 'Cubic.easeOut',
    onComplete: () => {
      scene.tweens.add({
        targets: sword, angle: facing > 0 ? 80 : -80, duration: smash, ease: 'Cubic.easeIn',
        onComplete: () => {
          // The blow lands: this is the impact frame, so damage is applied here and the visual cannot disagree.
          smashLand(scene, ox + facing * reach, scene.cameras.main.worldView.bottom - 60, facing);
          onImpact?.();
          scene.tweens.add({ targets: sword, alpha: 0, duration: 120, onComplete: () => sword.destroy() });
          gfx.destroy();
        },
      });
    },
  });
  // trail during the smash only
  scene.time.delayedCall(rise, () => {
    scene.tweens.addCounter({
      from: 0, to: 1, duration: smash, ease: 'Cubic.easeIn',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const ang = top + (bot - top) * t;
        gfx.clear();
        gfx.lineStyle(10, 0xffc04a, 0.35 * t);
        gfx.beginPath();
        gfx.arc(ox, oy, reach, Math.min(top, ang), Math.max(top, ang), false);
        gfx.strokePath();
        gfx.lineStyle(4, 0xfff0c0, 0.8);
        gfx.beginPath();
        gfx.arc(ox, oy, reach, ang - facing * 0.2, ang, facing < 0);
        gfx.strokePath();
      },
    });
  });
}

/** Earthbreaker: cracks shoot along the ground over `range` px, then a shockwave. v0.5.89: no camera shake. */
export function earthShock(scene: SC, x: number, groundY: number, facing: number, range: number): void {
  const cracks = g(scene, 12);
  const ring = scene.add.ellipse(x, groundY - 2, 16, 8, 0xc9a46a, 0.0).setStrokeStyle(3, 0xdbc08a, 0.95).setDepth(12);
  scene.tweens.add({
    targets: ring, width: range * 2.1, height: 22, alpha: 0.15,
    duration: FX.earthMs, ease: 'Cubic.easeOut',
    onComplete: () => scene.tweens.add({ targets: ring, alpha: 0, duration: 180, onComplete: () => ring.destroy() }),
  });
  scene.tweens.addCounter({
    from: 0, to: 1, duration: FX.earthMs, ease: 'Cubic.easeOut',
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 0;
      cracks.clear();
      const dir = facing || 1;
      // a fan of cracks in both directions (AoE), longer in the facing direction
      const arms = [-1, 1, -0.55, 0.55, -0.25, 0.25];
      for (let i = 0; i < arms.length; i++) {
        const side = Math.sign(arms[i]) || dir;
        const len = range * t * (0.55 + 0.45 * (side === dir ? 1 : 0.7)) * (0.75 + Math.abs(arms[i]) * 0.3);
        const yOff = arms[i] * 6;
        cracks.lineStyle(i < 2 ? 3.5 : 2, 0x8a6a40, 0.85);
        jagged(cracks, x, groundY - 2 + yOff, x + side * len, groundY - 2 + yOff * 1.4, 7);
      }
      // dirt puffs along the leading edge
    },
    onComplete: () => scene.tweens.add({ targets: cracks, alpha: 0, duration: 280, onComplete: () => cracks.destroy() }),
  });
  // dirt chunks
  for (let i = 0; i < 14; i++) {
    const side = Math.random() < 0.65 ? facing : (Math.random() < 0.5 ? -1 : 1);
    const dx = side * Math.random() * range;
    const chunk = scene.add.rectangle(x + dx * 0.2, groundY - 4, 3 + Math.random() * 4, 2 + Math.random() * 3, 0x8a6a40, 1).setDepth(13).setAngle(Math.random() * 90);
    scene.tweens.add({
      targets: chunk,
      x: x + dx,
      y: groundY - 10 - Math.random() * 36,
      alpha: 0,
      angle: chunk.angle + 80,
      duration: 320 + Math.random() * 180,
      ease: 'Cubic.easeOut',
      onComplete: () => chunk.destroy(),
    });
  }
}

function jagged(gfx: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number, segs: number): void {
  gfx.beginPath();
  gfx.moveTo(x0, y0);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const jx = x0 + (x1 - x0) * t + (Math.random() - 0.5) * 7;
    const jy = y0 + (y1 - y0) * t + (Math.random() - 0.5) * 5;
    gfx.lineTo(jx, jy);
  }
  gfx.strokePath();
}

/** Flame Cleave: a wide fire arc that sweeps through `width` px. */
export function flameArc(scene: SC, ox: number, oy: number, facing: number, width: number): void {
  const reach = width;
  const gfx = g(scene, 13);
  // #248: mirrored left = 180 - angle (280 -> 140), so the sweep runs through the left side
  const start = facing > 0 ? Phaser.Math.DegToRad(-100) : Phaser.Math.DegToRad(280);
  const end = facing > 0 ? Phaser.Math.DegToRad(40) : Phaser.Math.DegToRad(140);
  scene.tweens.addCounter({
    from: 0, to: 1, duration: FX.flameMs, ease: 'Cubic.easeOut',
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 0;
      const ang = start + (end - start) * t;
      gfx.clear();
      // outer glow
      gfx.lineStyle(16, 0xff6a20, 0.28);
      gfx.beginPath();
      gfx.arc(ox, oy, reach * 0.92, start, ang, facing < 0);
      gfx.strokePath();
      gfx.lineStyle(8, 0xffaa33, 0.7);
      gfx.beginPath();
      gfx.arc(ox, oy, reach * 0.92, start, ang, facing < 0);
      gfx.strokePath();
      gfx.lineStyle(3, 0xfff0c0, 0.95);
      gfx.beginPath();
      gfx.arc(ox, oy, reach * 0.92, ang - facing * 0.22, ang, facing < 0);
      gfx.strokePath();
    },
    onComplete: () => scene.tweens.add({ targets: gfx, alpha: 0, duration: 180, onComplete: () => gfx.destroy() }),
  });
  // embers
  for (let i = 0; i < 16; i++) {
    const delay = 20 + i * 12;
    const dist = 20 + Math.random() * reach;
    scene.time.delayedCall(delay, () => {
      const r0 = 2 + Math.random() * 2.5;
      const e = scene.add.circle(ox + facing * dist * 0.4, oy - 6, r0, Math.random() < 0.4 ? 0xfff0a0 : 0xff7020, 1).setDepth(14);
      scene.tweens.add({
        targets: e,
        x: ox + facing * dist,
        y: oy - 10 - Math.random() * 40,
        alpha: 0,
        scale: 1 / r0,
        duration: 280 + Math.random() * 160,
        ease: 'Cubic.easeOut',
        onComplete: () => e.destroy(),
      });
    });
  }
}

/** Root Lash: roots erupt from the ground and snap forward along `width` px. */
export function rootWhip(scene: SC, ox: number, groundY: number, facing: number, width: number): void {
  const n = 5;
  const roots: Phaser.GameObjects.Graphics[] = [];
  for (let i = 0; i < n; i++) {
    const gfx = g(scene, 12);
    roots.push(gfx);
    const yOff = -4 - i * 5;
    const delay = i * 28;
    const len = width * (0.75 + Math.random() * 0.3);
    scene.time.delayedCall(delay, () => {
      scene.tweens.addCounter({
        from: 0, to: 1, duration: FX.rootMs - delay, ease: 'Back.easeOut',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          gfx.clear();
          const x1 = ox + facing * len * t;
          gfx.lineStyle(5 - i * 0.4, 0x4a6a2a, 0.95);
          const mid = ox + facing * len * t * 0.55;
          const sag = (1 - t) * (10 + i * 3) - t * 4;
          gfx.beginPath();
          gfx.moveTo(ox, groundY - 2);
          gfx.lineTo(mid, groundY - 18 - sag);
          gfx.lineTo(x1, groundY + yOff);
          gfx.strokePath();
          gfx.lineStyle(2, 0x8abc4a, 0.7);
          gfx.beginPath();
          gfx.moveTo(ox, groundY - 2);
          gfx.lineTo(mid, groundY - 18 - sag);
          gfx.lineTo(x1, groundY + yOff);
          gfx.strokePath();
          // little side rootlets
          if (t > 0.4) {
            gfx.lineStyle(2, 0x5a8a3a, 0.8);
            const rx = ox + facing * len * t * 0.6;
            gfx.lineBetween(rx, groundY - 8, rx + facing * 8, groundY - 16);
          }
        },
        onComplete: () => scene.tweens.add({ targets: gfx, alpha: 0, duration: 200, onComplete: () => gfx.destroy() }),
      });
    });
  }
  // dirt puffs at eruption points
  for (let i = 0; i < 6; i++) {
    const puff = scene.add.circle(ox + facing * (8 + i * 10), groundY - 2, 3, 0x6a5438, 0.7).setDepth(11);
    scene.tweens.add({ targets: puff, y: groundY - 12, scale: 8 / 3, alpha: 0, duration: 240, delay: i * 20, onComplete: () => puff.destroy() });
  }
}

/** Rage: a red aura bursts out of the body on cast. */
export function rageBurst(scene: SC, x: number, y: number): void {
  const ring = scene.add.circle(x, y, 10, 0xff4040, 0).setStrokeStyle(5, 0xff6060, 0.95).setDepth(13);
  scene.tweens.add({
    targets: ring, radius: 70, alpha: 0, duration: FX.rageMs * 0.55, ease: 'Cubic.easeOut',
    onUpdate: () => ring.setStrokeStyle(5 * (ring.alpha + 0.2), 0xff5050, ring.alpha),
    onComplete: () => ring.destroy(),
  });
  const ring2 = scene.add.circle(x, y, 8, 0xff8080, 0.35).setDepth(13);
  scene.tweens.add({ targets: ring2, scale: 46 / 8, alpha: 0, duration: 320, ease: 'Cubic.easeOut', onComplete: () => ring2.destroy() });
  for (let i = 0; i < 18; i++) {
    const ang = (Math.PI * 2 * i) / 18;
    const p = scene.add.rectangle(x, y, 3, 8, 0xff6060, 1).setDepth(14).setAngle(Phaser.Math.RadToDeg(ang));
    scene.tweens.add({
      targets: p,
      x: x + Math.cos(ang) * (40 + Math.random() * 24),
      y: y + Math.sin(ang) * (40 + Math.random() * 24) - 10,
      alpha: 0,
      duration: 380 + Math.random() * 140,
      ease: 'Cubic.easeOut',
      onComplete: () => p.destroy(),
    });
  }
}

/** Dig In: a brief earth-stamp on cast. The lingering aura is drawn in WorldScene while the buff is live. */
export function digStamp(scene: SC, x: number, groundY: number): void {
  const ring = scene.add.ellipse(x, groundY - 2, 10, 6, 0xc4a06a, 0).setStrokeStyle(3, 0xc4a06a, 0.9).setDepth(12);
  scene.tweens.add({ targets: ring, width: 70, height: 16, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  for (let i = 0; i < 8; i++) {
    const c = scene.add.rectangle(x, groundY - 2, 3, 3, 0x8a6a40, 1).setDepth(13);
    const dir = (Math.random() - 0.5) * 50;
    scene.tweens.add({ targets: c, x: x + dir, y: groundY - 8 - Math.random() * 16, alpha: 0, duration: 260, onComplete: () => c.destroy() });
  }
}

/** Dust and a small shock where a smash lands at the end of its range. */
export function smashLand(scene: SC, x: number, groundY: number, facing: number): void {
  const ring = scene.add.ellipse(x, groundY - 2, 8, 5, 0xe8d8a8, 0).setStrokeStyle(2, 0xf4ead0, 0.9).setDepth(13);
  scene.tweens.add({ targets: ring, width: 44, height: 12, alpha: 0, duration: 200, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  for (let i = 0; i < 7; i++) {
    const p = scene.add.rectangle(x, groundY - 3, 2 + Math.random() * 3, 2 + Math.random() * 2, 0xcdb88a, 0.95).setDepth(13);
    scene.tweens.add({ targets: p, x: x + facing * (4 + Math.random() * 26) + (Math.random() - 0.5) * 14, y: groundY - 8 - Math.random() * 18, alpha: 0, duration: 220 + Math.random() * 120, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
  }
}

/**
 * Power Strike (v0.2.6): an axe pulled back at the hip, then a committed forward cut that sweeps from low-behind
 * to high-in-front and follows through past the target. The impact frame (FX.axeImpactMs) is when the blade is
 * level at the end of `range`; a compact burst of dust and sparks lands there.
 */
export function axeSwing(scene: SC, ox: number, oy: number, facing: number, range: number, groundY: number, onImpact?: () => void): void {
  const f = facing || 1;
  const handleLen = range * 0.78;
  const axe = scene.add.container(ox, oy + 8).setDepth(13);
  const handle = scene.add.rectangle(0, 0, handleLen, 5, 0x9a6a3a, 1).setOrigin(0, 0.5);
  const head = scene.add.rectangle(handleLen - 2, 0, 9, 24, 0xdfe4ea, 1).setOrigin(0.5, 0.5).setStrokeStyle(2, 0x5a6470, 1);
  axe.add([handle, head]);
  // angles in degrees, 0 = forward. Rear hip = 150° behind and below, finish = −40° up-forward.
  const a0 = 150, a1 = -40;
  const wrap = (a: number) => (f > 0 ? a : 180 - a);
  axe.setAngle(wrap(a0));
  const trail = g(scene, 12);
  // One timeline for the whole motion (wind-up, then the cut), so the blade is level exactly at the impact timer.
  const total = FX.axeWindupMs + FX.axeMs;
  let impacted = false;
  const aWind = a0 + 12;
  const angleAt = (ms: number) => {
    if (ms <= FX.axeWindupMs) return a0 + (aWind - a0) * Math.sin((Math.min(1, ms / FX.axeWindupMs) * Math.PI) / 2);
    const x = Math.min(1, (ms - FX.axeWindupMs) / FX.axeMs);
    return aWind + (a1 - aWind) * x * x; // Quad ease-in: level (0°) at ~0.89 of the cut
  };
  scene.tweens.addCounter({
    from: 0, to: total, duration: total, ease: 'Linear',
    onUpdate: (tw) => {
      const ms = tw.getValue() ?? 0;
      const a = angleAt(ms);
      axe.setAngle(wrap(a));
      trail.clear();
      if (!impacted && ms >= FX.axeWindupMs + FX.axeImpactMs) {
        impacted = true;
        // The blade is level at the end of the range: dust, sparks, and the damage all land on this frame.
        const x = ox + f * range;
        smashLand(scene, x, groundY, f);
        for (let k = 0; k < 8; k++) {
          const ang = Phaser.Math.DegToRad(-90 + (Math.random() - 0.5) * 140);
          const sp = scene.add.rectangle(x, oy + 8, 2.5, 2.5, 0xffe9a0, 1).setDepth(15);
          scene.tweens.add({ targets: sp, x: x + Math.cos(ang) * 26 * f + f * Math.random() * 14, y: oy + 8 + Math.sin(ang) * 26, alpha: 0, duration: 190, ease: 'Cubic.easeOut', onComplete: () => sp.destroy() });
        }
        impactFlash(scene, x, oy + 8, 0xfff0b0, 18);
        onImpact?.();
      }
      if (ms > FX.axeWindupMs) {
        const rad = Phaser.Math.DegToRad(wrap(a));
        const r0 = Phaser.Math.DegToRad(wrap(angleAt(Math.max(FX.axeWindupMs, ms - 55))));
        const fade = Math.min(1, (ms - FX.axeWindupMs) / FX.axeMs);
        trail.lineStyle(9, 0xfff2c0, 0.35 * fade);
        trail.beginPath();
        trail.arc(ox, oy + 8, range * 0.9, Math.min(r0, rad), Math.max(r0, rad), false);
        trail.strokePath();
        trail.lineStyle(3, 0xffffff, 0.9 * fade);
        trail.beginPath();
        trail.arc(ox, oy + 8, range * 0.9, rad - f * 0.18, rad, f < 0);
        trail.strokePath();
      }
    },
    onComplete: () => {
      scene.tweens.add({ targets: [axe, trail], alpha: 0, duration: 110, onComplete: () => { axe.destroy(); trail.destroy(); } });
    },
  });
}

/** How long the Flame Cleave fire front takes to reach a target `dist` px away (range = the skill's full reach). */
export function flameArrivalMs(dist: number, range: number): number {
  return FX.flameMs * Phaser.Math.Clamp(dist / Math.max(1, range), 0.1, 1);
}

/**
 * Flame Cleave (v0.2.6): a wide, bright fan of fire that spreads from the warrior to the far edge of `range`.
 * Layered wedges (deep red edge, orange body, yellow-white core) keep it readable on grass and on dirt;
 * embers trail behind the front, and a scorch lingers on the ground for a moment afterwards.
 */
export function flameFan(scene: SC, ox: number, oy: number, facing: number, range: number, groundY: number): void {
  const f = facing || 1;
  const gfx = g(scene, 13);
  const spread = Phaser.Math.DegToRad(38);
  const wedge = (r: number, k: number, color: number, alpha: number) => {
    const aUp = -spread * k, aDn = spread * k * 0.7;
    gfx.fillStyle(color, alpha);
    gfx.beginPath();
    gfx.moveTo(ox + f * 6, oy);
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const a = aUp + ((aDn - aUp) * i) / steps;
      const wob = 1 + Math.sin(i * 1.7 + r * 0.11) * 0.06;
      gfx.lineTo(ox + f * Math.cos(a) * r * wob, oy + Math.sin(a) * r * wob);
    }
    gfx.closePath();
    gfx.fillPath();
  };
  scene.tweens.addCounter({
    from: 0, to: 1, duration: FX.flameMs, ease: 'Sine.easeOut',
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 0;
      const r = Math.max(10, range * t);
      gfx.clear();
      wedge(r * 1.02, 1.0, 0x7a1608, 0.55);
      wedge(r * 0.97, 0.9, 0xff5a14, 0.82);
      wedge(r * 0.82, 0.62, 0xffa21f, 0.9);
      wedge(r * 0.6, 0.34, 0xfff0a0, 0.95);
    },
    onComplete: () => scene.tweens.add({ targets: gfx, alpha: 0, duration: 160, onComplete: () => gfx.destroy() }),
  });
  // embers trail behind the front
  for (let i = 0; i < 22; i++) {
    const at = (i / 22) * FX.flameMs * 0.95;
    const dist = range * (0.25 + Math.random() * 0.75);
    scene.time.delayedCall(at, () => {
      const e = scene.add.circle(ox + f * dist * 0.5, oy + (Math.random() - 0.5) * 30, 1.8 + Math.random() * 2.4, Math.random() < 0.4 ? 0xfff0a0 : 0xff6a20, 1).setDepth(14);
      scene.tweens.add({ targets: e, x: ox + f * (dist + 14), y: e.y - 14 - Math.random() * 34, alpha: 0, duration: 340 + Math.random() * 220, ease: 'Cubic.easeOut', onComplete: () => e.destroy() });
    });
  }
  // scorch lingers on the ground
  const scorch = scene.add.ellipse(ox + f * range * 0.5, groundY - 1, range, 7, 0x2a1408, 0).setDepth(2);
  scene.tweens.add({ targets: scorch, fillAlpha: 0.5, duration: FX.flameMs * 0.8, ease: 'Sine.easeOut',
    onComplete: () => scene.tweens.add({ targets: scorch, fillAlpha: 0, duration: 900, delay: 350, onComplete: () => scorch.destroy() }) });
}

/** A bloom of fire that pops on a target at the moment the Flame Cleave damage lands. */
export function fireBloom(scene: SC, x: number, y: number): void {
  const core = scene.add.circle(x, y, 7, 0xfff0a0, 0.95).setDepth(16);
  scene.tweens.add({ targets: core, scale: 24 / 7, alpha: 0, duration: 230, ease: 'Cubic.easeOut', onComplete: () => core.destroy() });
  const ring = scene.add.circle(x, y, 10, 0xff6a20, 0).setStrokeStyle(4, 0xff7a24, 0.95).setDepth(15);
  scene.tweens.add({ targets: ring, radius: 34, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onUpdate: () => ring.setStrokeStyle(4 * ring.alpha + 1, 0xff7a24, ring.alpha), onComplete: () => ring.destroy() });
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.5;
    const e = scene.add.circle(x, y, 2 + Math.random() * 2, Math.random() < 0.5 ? 0xffd060 : 0xff5a14, 1).setDepth(16);
    scene.tweens.add({ targets: e, x: x + Math.cos(a) * (18 + Math.random() * 22), y: y + Math.sin(a) * (18 + Math.random() * 22) - 12, alpha: 0, duration: 300 + Math.random() * 160, ease: 'Cubic.easeOut', onComplete: () => e.destroy() });
  }
}

// ───────────── v0.2.8 Magician Path ─────────────
export type BoltKind = 'magic_bolt' | 'fire_bolt' | 'thorn_volley' | 'chain_spark';
/** Family colours: neutral energy is a cool white-blue, fire is orange, thorns green, sparks electric cyan. */
export const BOLT_COLORS: Record<BoltKind, { core: number; glow: number; edge: number }> = {
  magic_bolt: { core: 0xffffff, glow: 0x8fc8ff, edge: 0x3a6ab0 },
  fire_bolt: { core: 0xfff0a0, glow: 0xff6a20, edge: 0x7a1608 },
  thorn_volley: { core: 0xd8f59a, glow: 0x55b255, edge: 0x1f5a1f },
  chain_spark: { core: 0xffffff, glow: 0x7fe4ff, edge: 0x2a7ab0 },
};

/** The projectile's head: a small container the scene moves each frame. */
export function boltHead(scene: SC, kind: BoltKind, x: number, y: number, rot = 0): Phaser.GameObjects.Container {
  const col = BOLT_COLORS[kind];
  const c = scene.add.container(x, y).setDepth(15);
  if (kind === 'thorn_volley') {
    if (scene.textures.exists('fx.thorn') && scene.textures.get('fx.thorn').getSourceImage().width > 30) {
      // v0.4.4: the painted thorn (tip to the right), rotated along the flight by the container
      c.add(scene.add.image(0, 0, 'fx.thorn').setDisplaySize(21, 8.75));
      c.setRotation(rot);
      return c;
    }
    // a dark-edged green thorn pointing along its flight
    const tip = scene.add.triangle(0, 0, -9, -4, -9, 4, 10, 0, col.glow, 1).setStrokeStyle(2, col.edge, 1);
    const hi = scene.add.triangle(0, 0, -5, -1.5, -5, 1.5, 8, 0, col.core, 0.9);
    c.add([tip, hi]);
    c.setRotation(rot);
    return c;
  }
  const halo = scene.add.circle(0, 0, kind === 'fire_bolt' ? 13 : 11, col.glow, 0.32);
  const body = scene.add.circle(0, 0, kind === 'fire_bolt' ? 8 : 6.5, col.glow, 0.95).setStrokeStyle(2, col.edge, 0.9);
  const core = scene.add.circle(0, 0, kind === 'fire_bolt' ? 4.5 : 3.5, col.core, 1);
  c.add([halo, body, core]);
  scene.tweens.add({ targets: halo, scale: 1.35, alpha: 0.18, duration: 160, yoyo: true, repeat: -1 });
  if (kind === 'chain_spark') {
    const arcs = scene.add.graphics();
    c.add(arcs);
    c.setData('arcs', arcs);
  }
  return c;
}

/** Per-frame life for a bolt head: a trail of fading motes, and crackle for the spark. */
export function boltTick(scene: SC, kind: BoltKind, head: Phaser.GameObjects.Container, dir: number): void {
  const col = BOLT_COLORS[kind];
  const x = head.x, y = head.y;
  if (kind === 'chain_spark') {
    const arcs = head.getData('arcs') as Phaser.GameObjects.Graphics | undefined;
    if (arcs) {
      arcs.clear();
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        arcs.lineStyle(2, i ? col.glow : 0xffffff, 0.95);
        arcs.beginPath();
        arcs.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        arcs.lineTo(Math.cos(a + 0.3) * 11 + (Math.random() - 0.5) * 4, Math.sin(a + 0.3) * 11 + (Math.random() - 0.5) * 4);
        arcs.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
        arcs.strokePath();
      }
    }
  }
  if (Math.random() < 0.85) {
    const sz = kind === 'fire_bolt' ? 3 + Math.random() * 3 : 2 + Math.random() * 2;
    // v0.4.4: trail motes use the chibi mote (tinted to the bolt's colours) when its art is loaded
    const mx = x - dir * (4 + Math.random() * 6), my = y + (Math.random() - 0.5) * 8, mc = Math.random() < 0.4 ? col.core : col.glow;
    const m = (scene.textures.exists('fx.mote') && scene.textures.get('fx.mote').getSourceImage().width > 20
      ? scene.add.image(mx, my, 'fx.mote').setDisplaySize(sz * 3, sz * 3).setTint(mc).setAlpha(0.9)
      : scene.add.circle(mx, my, sz, mc, 0.9)).setDepth(14);
    scene.tweens.add({ targets: m, x: m.x - dir * 14, y: m.y + (kind === 'fire_bolt' ? -10 : (Math.random() - 0.5) * 8), alpha: 0, scale: 0.2, duration: kind === 'thorn_volley' ? 160 : 260, onComplete: () => m.destroy() });
  }
}

/** A brief flash at the caster's hands when a bolt leaves. */
export function castFlash(scene: SC, kind: BoltKind, x: number, y: number): void {
  const col = BOLT_COLORS[kind];
  const c = scene.add.circle(x, y, 7, col.glow, 0.85).setDepth(15);
  scene.tweens.add({ targets: c, scale: 22 / 7, alpha: 0, duration: 150, ease: 'Cubic.easeOut', onComplete: () => c.destroy() });
  const r = scene.add.circle(x, y, 3, col.core, 1).setDepth(16);
  scene.tweens.add({ targets: r, scale: 8 / 3, alpha: 0, duration: 110, onComplete: () => r.destroy() });
}

/** The crisp impact where a bolt lands, in the bolt's own colours. */
export function boltImpact(scene: SC, kind: BoltKind, x: number, y: number, crit = false): void {
  const col = BOLT_COLORS[kind];
  if (kind === 'fire_bolt') { fireBloom(scene, x, y); return; }
  const flash = scene.add.circle(x, y, 6, col.core, 0.95).setDepth(16);
  scene.tweens.add({ targets: flash, scale: (crit ? 26 : 18) / 6, alpha: 0, duration: 170, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
  const ring = scene.add.circle(x, y, 8, col.glow, 0).setStrokeStyle(3, col.glow, 0.95).setDepth(15);
  scene.tweens.add({ targets: ring, radius: crit ? 30 : 22, alpha: 0, duration: 220, ease: 'Cubic.easeOut', onUpdate: () => ring.setStrokeStyle(3 * ring.alpha + 1, col.glow, ring.alpha), onComplete: () => ring.destroy() });
  const n = kind === 'thorn_volley' ? 6 : 9;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
    const len = 14 + Math.random() * 14;
    if (kind === 'thorn_volley') {
      // leaf-green shards
      const sh = scene.add.rectangle(x, y, 3, 7, i % 2 ? col.glow : col.core, 1).setDepth(16).setRotation(a);
      scene.tweens.add({ targets: sh, x: x + Math.cos(a) * len, y: y + Math.sin(a) * len - 6, alpha: 0, angle: sh.angle + 120, duration: 260, ease: 'Cubic.easeOut', onComplete: () => sh.destroy() });
    } else {
      const ln = g(scene, 16);
      scene.tweens.addCounter({ from: 0, to: 1, duration: 170, ease: 'Cubic.easeOut', onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        ln.clear();
        ln.lineStyle(2.5, i % 2 ? col.glow : col.core, 1 - t);
        ln.lineBetween(x + Math.cos(a) * (4 + t * 6), y + Math.sin(a) * (4 + t * 6), x + Math.cos(a) * (6 + t * len), y + Math.sin(a) * (6 + t * len));
      }, onComplete: () => ln.destroy() });
    }
  }
}

/** The lightning link of Chain Spark: a jagged line between two foes, crackling for a moment. */
export function lightningLink(scene: SC, x0: number, y0: number, x1: number, y1: number): void {
  const col = BOLT_COLORS.chain_spark;
  const gfx = g(scene, 15);
  const draw = (alpha: number) => {
    gfx.clear();
    const segs = 7;
    for (const [w, c, a] of [[6, col.glow, 0.35], [3, col.glow, 0.9], [1.5, 0xffffff, 1]] as [number, number, number][]) {
      gfx.lineStyle(w, c, a * alpha);
      gfx.beginPath();
      gfx.moveTo(x0, y0);
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        gfx.lineTo(x0 + (x1 - x0) * t + (Math.random() - 0.5) * 14, y0 + (y1 - y0) * t + (Math.random() - 0.5) * 14);
      }
      gfx.lineTo(x1, y1);
      gfx.strokePath();
    }
  };
  scene.tweens.addCounter({ from: 1, to: 0, duration: 200, onUpdate: (tw) => draw(tw.getValue() ?? 0), onComplete: () => gfx.destroy() });
}

/** Mana Shield going up: a ring and a quick dome of hexagonal sparkle. */
export function wardBurst(scene: SC, x: number, y: number): void {
  const col = BOLT_COLORS.magic_bolt;
  const ring = scene.add.ellipse(x, y, 20, 24, col.glow, 0.0).setStrokeStyle(4, 0xcfe8ff, 0.95).setDepth(14);
  scene.tweens.add({ targets: ring, width: 74, height: 84, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  const dome = scene.add.ellipse(x, y, 62, 72, col.glow, 0.28).setStrokeStyle(2, 0xffffff, 0.8).setDepth(14);
  scene.tweens.add({ targets: dome, scaleX: 1.12, scaleY: 1.12, alpha: 0, duration: 520, ease: 'Sine.easeOut', onComplete: () => dome.destroy() });
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12;
    const sp = scene.add.rectangle(x + Math.cos(a) * 30, y + Math.sin(a) * 36, 3, 3, 0xffffff, 1).setDepth(15).setAngle(45);
    scene.tweens.add({ targets: sp, x: x + Math.cos(a) * 44, y: y + Math.sin(a) * 52 - 8, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: () => sp.destroy() });
  }
}

/** v0.5.28: Mana Shield is a soft blue glow around the Hero (no ring or circle edge), redrawn each frame while the buff lasts. */
export function wardGlow(gfx: Phaser.GameObjects.Graphics, x: number, y: number, wall: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(wall / 260);
  // stacked, very faint ellipses read as a blurred halo
  for (let i = 0; i < 5; i++) {
    const k = 1 - i * 0.16;
    gfx.fillStyle(0x6fb4ff, (0.035 + 0.015 * pulse) * (i + 1) * 0.6);
    gfx.fillEllipse(x, y, 62 * k, 74 * k);
  }
}

/**
 * v0.2.9 basic attack: a wide horizontal crescent swept in front of the Hero, in grey (see planning/refs/side-slash.png).
 * A crisp gray-white outer edge, a softer gray body, and a short tail that fades fast. It reaches `reach` px (the real melee
 * range). `onImpact` fires when the crescent's head crosses the hitting line (FX.basicImpactMs), so damage, the hit-stop and
 * the sparks all land on the visual's impact frame.
 */
export function sideSlash(scene: SC, ox: number, oy: number, facing: number, opts: { reach?: number; duration?: number; onImpact?: () => void } = {}): void {
  const f = facing || 1;
  const reach = opts.reach ?? ASSUME.meleeReach;
  const dur = opts.duration ?? FX.basicMs;
  const rx = reach * 0.82, ry = 19;
  const cx = ox + f * (reach - rx), cy = oy + 9;
  const a0 = Phaser.Math.DegToRad(205), a1 = Phaser.Math.DegToRad(-18); // from behind-low, through the front, to just above level
  const gfx = g(scene, 14);
  let impacted = false;
  const pt = (a: number, k: number) => ({ x: cx + f * Math.cos(a) * rx * k, y: cy - Math.sin(a) * ry * k });
  const strip = (aFrom: number, aTo: number, thickAt: (u: number) => number, color: number, alpha: (u: number) => number) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n;
      const aa = aFrom + (aTo - aFrom) * u0, bb = aFrom + (aTo - aFrom) * u1;
      const o0 = pt(aa, 1), o1 = pt(bb, 1);
      const i0 = pt(aa, 1 - thickAt(u0)), i1 = pt(bb, 1 - thickAt(u1));
      gfx.fillStyle(color, alpha((u0 + u1) / 2));
      gfx.fillPoints([o0, o1, i1, i0] as Phaser.Types.Math.Vector2Like[], true);
    }
  };
  scene.tweens.addCounter({
    from: 0, to: 1, duration: dur, ease: 'Cubic.easeOut',
    onUpdate: (tw) => {
      if (!impacted && tw.elapsed >= FX.basicImpactMs) { impacted = true; opts.onImpact?.(); }
      const t = tw.getValue() ?? 0;
      const head = a0 + (a1 - a0) * t;
      const tailFrom = a0 + (a1 - a0) * Math.max(0, t - 0.55); // the tail is short: it fades fast
      gfx.clear();
      // soft body, then the crisp edge, thickest at the head and tapering to nothing in the tail
      strip(tailFrom, head, (u) => 0.16 + 0.5 * u, 0x9ea4ae, (u) => 0.25 + 0.6 * u);
      strip(tailFrom, head, (u) => 0.07 + 0.2 * u, 0xeef0f3, (u) => 0.3 + 0.7 * u * u);
      gfx.lineStyle(3, 0xffffff, 1);
      gfx.beginPath();
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const a = tailFrom + (head - tailFrom) * (i / steps);
        const q = pt(a, 1.0);
        if (i === 0) gfx.moveTo(q.x, q.y); else gfx.lineTo(q.x, q.y);
      }
      gfx.strokePath();
    },
    onComplete: () => scene.tweens.add({ targets: gfx, alpha: 0, duration: 70, onComplete: () => gfx.destroy() }),
  });
}
