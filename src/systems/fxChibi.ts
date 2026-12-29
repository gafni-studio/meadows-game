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
  // v0.5.2: skill sheets (SKILLS_V2.md). Pivot = the Hero's feet. Earthbreaker draws behind mobs (7.5), the rest in front.
  power_strike_v2: { key: 'fx.power_strike_v2', frames: 6, w: 320, h: 240, px: 90, py: 228, frameMs: 50, depth: 14 },
  earthbreaker_v2: { key: 'fx.earthbreaker_v2', frames: 8, w: 448, h: 220, px: 70, py: 200, frameMs: 55, depth: 15 }, // v0.5.33: in front of the Hero (was 7.5, behind mobs and hidden by the grass)
  root_lash_v2: { key: 'fx.root_lash_v2', frames: 7, w: 448, h: 200, px: 70, py: 190, frameMs: 55, depth: 14 },
  // v0.5.90 (issue #251): Searing Slash = the painted slash arc turned to fire (LOOKS below), played on its one target.
  // Pivot = the swing centre (FX.md), so it can be tilted into a diagonal cut without moving off the target.
  searing_slash: { key: 'fx.slash_arc', frames: 5, w: 320, h: 200, px: 128, py: 110, frameMs: 45, depth: 14 },
} as const satisfies Record<string, Sheet>;
export type SheetId = keyof typeof SHEETS;
/** The frame on which the effect "lands" (0-based): the arcs' fullest swing / the blade meeting the ground. */
export const LAND_FRAME: Partial<Record<SheetId, number>> = { slash_arc: 2, smash_arc: 3, searing_slash: 2 };

export const hasSheet = (scene: Phaser.Scene, id: SheetId): boolean => scene.textures.exists(SHEETS[id].key) && scene.textures.get(SHEETS[id].key).frameTotal > SHEETS[id].frames;

/**
 * v0.4.4 fix round 1: the painted arcs are very pale and their full ring runs over the Hero's head. Each arc sheet gets a
 * derived texture (`<key>.hot`) that keeps only the part in front of the blade (`keep`, frame px), then stacks that
 * silhouette so it turns opaque, colours it (`core`, with an `under` outline) and, for the smash, repeats the original
 * dust (rows from `dustY` down, untouched colours). The source art is not altered; this is drawn at load time.
 */
interface Look { keep: [number, number, number, number]; under: number; core: number; boost: number; dustY?: number; dustBoost?: number; hot?: number }
const LOOKS: Partial<Record<SheetId, Look>> = {
  // slash: the lower, forward half of the crescent = where the blade travels (waist to chest)
  slash_arc: { keep: [100, 70, 320, 200], under: 0x4a9be0, core: 0xeaf7ff, boost: 3 },
  // smash: the right half of the ring (the downward stroke in front); the dust puff is kept from the original
  smash_arc: { keep: [118, 0, 320, 266], under: 0xd9840a, core: 0xffd34a, boost: 3, dustY: 266, dustBoost: 2 },
  // v0.5.33: Earthbreaker's shockwave was pale and hid behind the grass: stacked to opaque, earthen brown edge, hot sand core
  earthbreaker_v2: { keep: [0, 0, 448, 220], under: 0x5a3a14, core: 0xf0c878, boost: 3, dustY: 120, dustBoost: 2 },
  // v0.5.2: Power Strike's painted smear was very pale on the meadow: whole frame, stacked to opaque with a dark orange edge, the original's hot centre drawn back on top
  power_strike_v2: { keep: [0, 0, 320, 240], under: 0xc2410c, core: 0xff9f2e, boost: 4, dustY: 0, dustBoost: 2 },
  // v0.5.90: the whole crescent of the slash arc as fire: ember-red edge, orange body, the arc's own soft centre redrawn pale gold (`hot`)
  searing_slash: { keep: [0, 0, 320, 200], under: 0xb8320c, core: 0xff9a2e, boost: 3, hot: 0xffe9a0 },
};
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** The texture key to draw `id` with: the boosted copy when the sheet has a look, else the painted sheet itself. */
function texKeyOf(scene: Phaser.Scene, id: SheetId): string {
  const s = SHEETS[id], look = LOOKS[id];
  if (!look || typeof document === 'undefined') return s.key;
  const key = s.key === `fx.${id}` ? `${s.key}.hot` : `fx.${id}.hot`; // v0.5.90: a sheet sharing another's art gets its own copy
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(s.key).getSourceImage() as CanvasImageSource;
  const mk = () => { const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; return c; };
  const out = document.createElement('canvas');
  out.width = s.w * s.frames; out.height = s.h;
  const octx = out.getContext('2d');
  if (!octx) return s.key;
  const [x0, y0, x1, y1] = look.keep;
  for (let i = 0; i < s.frames; i++) {
    const arc = mk(), actx = arc.getContext('2d')!;
    actx.drawImage(src, i * s.w, 0, s.w, s.h, 0, 0, s.w, s.h);
    actx.clearRect(0, 0, s.w, y0); actx.clearRect(0, y1, s.w, s.h - y1);
    actx.clearRect(0, 0, x0, s.h); actx.clearRect(x1, 0, s.w - x1, s.h);
    const paint = (color: number, offsets: [number, number][], boost = look.boost) => {
      const t = mk(), c = t.getContext('2d')!;
      for (const [dx, dy] of offsets) for (let n = 0; n < boost; n++) c.drawImage(arc, dx, dy);
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = css(color); c.fillRect(0, 0, s.w, s.h);
      octx.drawImage(t, i * s.w, 0);
    };
    paint(look.under, [[-2, 0], [2, 0], [0, -2], [0, 2]]);
    paint(look.core, [[0, 0]]);
    if (look.hot != null) paint(look.hot, [[0, 0]], 1); // single pass: only the dense middle of the stroke turns pale gold
    if (look.dustY != null) {
      for (let n = 0; n < (look.dustBoost ?? 1); n++) octx.drawImage(src, i * s.w, look.dustY, s.w, s.h - look.dustY, i * s.w, look.dustY, s.w, s.h - look.dustY);
    }
  }
  const tex = scene.textures.addCanvas(key, out);
  if (!tex) return s.key;
  for (let i = 0; i < s.frames; i++) tex.add(i, 0, i * s.w, 0, s.w, s.h);
  return key;
}

/**
 * Play a sheet with its pivot at (x, y). `delayMs` waits first; `onTick(elapsedMs)` is called every update on the
 * counter (elapsed includes the delay), so a caller can fire damage on the same clock. Returns false if the art is missing.
 */
export function playSheet(scene: Phaser.Scene, id: SheetId, x: number, y: number, facing: number, opts: { delayMs?: number; scale?: number; angle?: number; onTick?: (ms: number) => void } = {}): boolean {
  const s = SHEETS[id];
  if (!hasSheet(scene, id)) return false;
  const delay = opts.delayMs ?? 0;
  const dur = delay + s.frames * s.frameMs;
  const img = scene.add.image(x, y, texKeyOf(scene, id), 0).setOrigin(s.px / s.w, s.py / s.h).setScale((opts.scale ?? 1) * ART).setDepth(s.depth).setVisible(delay <= 0);
  // v0.5.2: Phaser's flipX mirrors the pixels but keeps the origin fraction, so the art stayed on the right; mirror the origin too so the pivot stays at (x, y) and the effect plays in front
  if (facing < 0) img.setFlipX(true).setOrigin(1 - s.px / s.w, s.py / s.h);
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
