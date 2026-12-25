/**
 * v0.4.4 fix round 2: the Hero's slash and smash arcs, drawn from where the blade really is. Each frame the trail is rebuilt
 * from the running clip (`Puppet.pointAt`, the same maths as the draw), so it sits on the drawn sword at any frame rate,
 * follows it frame by frame, and tapers off behind it. The impact (damage, number, spark, hit-stop) fires on the clip's
 * `hit` event as drawn, while the trail is at its fullest. No clip is touched; this only reads them.
 */
import Phaser from 'phaser';
import type { Puppet } from '../../anim/Puppet';

interface Look { trailMs: number; holdMs: number; inner: number; edge: number; core: number; edgeW: number }
/** trailMs: how much of the swing is visible at once (~4 frames); holdMs: how long the head stays after the hit before the tail catches up. */
const LOOKS: Record<string, Look> = {
  slash: { trailMs: 120, holdMs: 40, inner: 0.3, edge: 0x4a9be0, core: 0xf2fbff, edgeW: 1.6 },
};

/** Dust and a flash where the smash's blade meets the ground. */
function landingDust(scene: Phaser.Scene, x: number, y: number, facing: number): void {
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1, k = 1 + Math.floor(i / 2);
    const puff = scene.add.ellipse(x + side * 2, y - 1, 5, 3.5, i % 3 ? 0xe9dcb5 : 0xcdbd8e, 0.9).setDepth(14.5);
    scene.tweens.add({
      targets: puff, x: x + side * (6 + k * 5) + facing * 3, y: y - 2 - k * 1.5, scaleX: 2.2, scaleY: 2, alpha: 0,
      duration: 300 + k * 40, ease: 'Cubic.easeOut', onComplete: () => puff.destroy(),
    });
  }
  const flash = scene.add.ellipse(x, y - 1, 12, 5, 0xffe58a, 0.9).setDepth(14.6);
  scene.tweens.add({ targets: flash, scaleX: 2.4, scaleY: 1.6, alpha: 0, duration: 180, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
}

/**
 * Start the trail for the Hero's running `clip` ('slash'). `onLand` runs once, right after the frame in which the
 * clip reaches its `hit` event is drawn. Returns false (nothing started) if the puppet lacks the clip, event or sword.
 */
export function bladeTrail(scene: Phaser.Scene, pup: Puppet, clip: string, onLand?: () => void): boolean {
  const hitT = pup.eventAt(clip, 'hit');
  if (hitT < 0 || !pup.pointAt(clip, 0, 'sword', 1)) return false;
  const look = LOOKS[clip] ?? LOOKS.slash; // v0.5.28: slash_up_1 shares the slash look
  const gfx = scene.add.graphics().setDepth(14);
  let landed = false;
  const frame = () => {
    if (!gfx.scene) return;
    // the clip changed (hurt, next attack) or ended: drop the trail
    if (pup.name !== clip) { gfx.destroy(); if (!landed) { landed = true; onLand?.(); } return; }
    const feet = pup.feet;
    const t = pup.time;
    if (feet) {
      const head = Math.min(t, hitT + look.holdMs), tail = t - look.trailMs;
      if (tail >= head) { gfx.destroy(); }
      else {
        gfx.clear();
        const pts: { o: { x: number; y: number }; i: { x: number; y: number }; a: number }[] = [];
        const from = Math.max(0, tail);
        for (let ms = from; ms <= head + 0.01; ms += 8) {
          const o = pup.pointAt(clip, ms, 'sword', 1), i = pup.pointAt(clip, ms, 'sword', look.inner);
          if (!o || !i) continue;
          const a = Phaser.Math.Clamp((ms - tail) / look.trailMs, 0, 1);
          // taper: the band narrows toward the old end, so the tail fades out to a point instead of ending in a cut
          const w = 0.2 + 0.8 * a;
          pts.push({ o: { x: feet.x + o.x, y: feet.y + o.y }, i: { x: feet.x + o.x + (i.x - o.x) * w, y: feet.y + o.y + (i.y - o.y) * w }, a });
        }
        for (let n = 1; n < pts.length; n++) {
          const p = pts[n - 1], q = pts[n], a = Math.pow((p.a + q.a) / 2, 1.2);
          gfx.fillStyle(look.edge, 0.95 * a);
          // the outline: the same band pushed out by edgeW along the blade
          const ex = (v: { o: { x: number; y: number }; i: { x: number; y: number } }) => {
            const dx = v.o.x - v.i.x, dy = v.o.y - v.i.y, l = Math.hypot(dx, dy) || 1;
            return { x: v.o.x + (dx / l) * look.edgeW, y: v.o.y + (dy / l) * look.edgeW };
          };
          const pe = ex(p), qe = ex(q);
          gfx.fillPoints([pe, qe, q.i, p.i], true);
          gfx.fillStyle(look.core, 0.98 * a);
          gfx.fillPoints([p.o, q.o, q.i, p.i], true);
        }
      }
    }
    if (!landed && t >= hitT) {
      landed = true;
      onLand?.();
    }
    if (gfx.scene) pup.onceDrawn(frame);
  };
  pup.onceDrawn(frame);
  return true;
}

/**
 * v0.4.5: the smash is the `smash_v2` clip, which paints its own smear, so no trail or arc is drawn. Damage, number, spark
 * and dust all land together right after the frame holding the clip's `hit` event is drawn (230 ms, the blade's impact).
 * Returns false (nothing started) if the puppet lacks the clip or event.
 */
export function smashImpact(scene: Phaser.Scene, pup: Puppet, clip: string, onLand?: () => void): boolean {
  const hitT = pup.eventAt(clip, 'hit');
  if (hitT < 0) return false;
  let landed = false;
  const frame = () => {
    // the clip changed (hurt, next attack): still resolve the swing once, as the slash trail does
    if (pup.name !== clip) { if (!landed) { landed = true; onLand?.(); } return; }
    if (pup.time >= hitT) {
      landed = true;
      const feet = pup.feet, tip = pup.pointAt(clip, hitT, 'sword', 1);
      if (feet && tip) landingDust(scene, feet.x + tip.x, feet.y, pup.flip ? -1 : 1);
      onLand?.();
      return;
    }
    pup.onceDrawn(frame);
  };
  pup.onceDrawn(frame);
  return true;
}
