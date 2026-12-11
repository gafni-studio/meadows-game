/**
 * v0.4.4: the painted chibi combat FX (public/art/fx-chibi, frame sizes and pivots in FX.md). Sheets are one row of
 * equal frames. They are played from a tween counter (so hit-stop slows them with the rest of the animation) and face
 * right; `facing` < 0 mirrors them about their pivot. Art is screen px, the world is zoomed: scale = ART.
 */
import Phaser from 'phaser';
import { ART } from '../view';

export interface Sheet { key: string; frames: number; w: number; h: number; px: number; py: number; frameMs: number; depth: number }
/** `px,py` is the pivot inside a frame; for the arcs and the burst it is the spot where the Hero's FEET stand. */
export const SHEETS = {
  slash_arc: { key: 'fx.slash_arc', frames: 5, w: 320, h: 200, px: 128, py: 190, frameMs: 45, depth: 14 },
  smash_arc: { key: 'fx.smash_arc', frames: 6, w: 320, h: 320, px: 118, py: 306, frameMs: 50, depth: 14 },
  hit_spark: { key: 'fx.hit_spark', frames: 5, w: 96, h: 96, px: 48, py: 48, frameMs: 35, depth: 16 },
  levelup_burst: { key: 'fx.levelup_burst', frames: 8, w: 256, h: 320, px: 128, py: 300, frameMs: 80, depth: 9.5 },
} as const satisfies Record<string, Sheet>;
export type SheetId = keyof typeof SHEETS;
/** The frame on which the effect "lands" (0-based): the arcs' fullest swing / the blade meeting the ground. */
export const LAND_FRAME: Partial<Record<SheetId, number>> = { slash_arc: 2, smash_arc: 3 };

export const hasSheet = (scene: Phaser.Scene, id: SheetId): boolean => scene.textures.exists(SHEETS[id].key) && scene.textures.get(SHEETS[id].key).frameTotal > SHEETS[id].frames;

/**
 * Play a sheet with its pivot at (x, y). `delayMs` waits first; `onTick(elapsedMs)` is called every update on the
 * counter (elapsed includes the delay), so a caller can fire damage on the same clock. Returns false if the art is missing.
 */
export function playSheet(scene: Phaser.Scene, id: SheetId, x: number, y: number, facing: number, opts: { delayMs?: number; scale?: number; angle?: number; onTick?: (ms: number) => void } = {}): boolean {
  const s = SHEETS[id];
  if (!hasSheet(scene, id)) return false;
  const delay = opts.delayMs ?? 0;
  const dur = delay + s.frames * s.frameMs;
  const img = scene.add.image(x, y, s.key, 0).setOrigin(s.px / s.w, s.py / s.h).setScale((opts.scale ?? 1) * ART).setDepth(s.depth).setVisible(delay <= 0);
  if (facing < 0) img.setFlipX(true);
  if (opts.angle) img.setAngle(opts.angle * (facing < 0 ? -1 : 1));
  scene.tweens.addCounter({
    from: 0, to: dur, duration: dur,
    onUpdate: (tw) => {
      const t = tw.elapsed;
      opts.onTick?.(t);
      if (t < delay) return;
      img.setVisible(true).setFrame(Math.min(s.frames - 1, Math.floor((t - delay) / s.frameMs)));
    },
    onComplete: () => img.destroy(),
  });
  return true;
}
