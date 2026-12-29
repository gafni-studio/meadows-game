import type Phaser from 'phaser';
import { fillColumn, matte, opaqueFrom, type Pixels } from './groundMatte';

/**
 * v0.5.102 (#276 review): raised steps on the organic kits (meadows, Dirt Banks, Whisperwood). Every fill now tiles
 * from one world phase, so a step's fill no longer continues its top strip's dirt and the join was a straight line of sliced
 * pebbles (and the 56 px alpha band on the tall fills ghosted the stones). Now the strip and caps lose their dirt instead
 * (groundMatte.ts) and the shared fill shows through right up to the grass: the only edge left is the lip's own.
 *  - top strip: one matte texture per kit, tiled like `ground_top`; the fill is drawn behind it from `from` down.
 *  - caps / fill caps: their dirt silhouette (rounded shoulder, ragged rim) has to stay, so each is baked once per fill phase
 *    with the shared fill clipped to the piece's own alpha and the matte on top (one quad each, like before).
 * Built from the loaded pictures on first use and kept for the session (no new art files). Solhaven and the grotto keep the
 * shared-phase drawing as it was: their bricks and stone join cleanly.
 */
const KITS = new Set(['east', 'west', 'town', 'banks', 'wood']);

type Pic = Pixels & { img: CanvasImageSource };
const pics = new Map<string, Pic | null>();
const mattes = new Map<string, HTMLCanvasElement>();
const froms = new Map<string, number | undefined>();

/** Pixels of a loaded picture (read once; null if it is missing or unreadable). */
function pic(scene: Phaser.Scene, key: string): Pic | null {
  if (pics.has(key)) return pics.get(key) ?? null;
  let out: Pic | null = null;
  try {
    const src = scene.textures.exists(key) ? (scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement) : undefined;
    if (src && src.width) {
      const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (g) { g.drawImage(src, 0, 0); out = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data, img: src }; }
    }
  } catch { out = null; }
  pics.set(key, out);
  return out;
}

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** The piece's matte as a canvas (cached by piece key). `row` maps piece rows onto fill rows. */
function matteOf(scene: Phaser.Scene, p: string, piece: string, row: (v: number) => number, from: number): HTMLCanvasElement | null {
  const key = `${p}.${piece}`, have = mattes.get(key);
  if (have) return have;
  const s = pic(scene, key), f = pic(scene, `${p}.ground_fill`);
  if (!s || !f) return null;
  const c = canvasOf(s.w, s.h), g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(s.w, s.h);
  img.data.set(matte(s, f, fillColumn(s, f, row, from), row, from));
  g.putImageData(img, 0, 0);
  mattes.set(key, c);
  return c;
}

/** Bake a canvas texture once (kept for the session, like the hit font). */
function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): string | undefined {
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, w, h);
  if (!t) return undefined;
  const g = t.getContext();
  g.imageSmoothingEnabled = false;
  draw(g);
  t.refresh();
  return key;
}

/** First strip row with the fill behind it (every strip pixel is opaque from there), or undefined: draw this kit as before. */
export function lipFrom(scene: Phaser.Scene, p: string): number | undefined {
  if (!KITS.has(p)) return undefined;
  if (froms.has(p)) return froms.get(p);
  const s = pic(scene, `${p}.ground_top`), f = pic(scene, `${p}.ground_fill`);
  let from: number | undefined;
  if (s && f && s.h === 96) {
    const fits = (n: string, h: number) => pic(scene, `${p}.${n}`)?.h === h;
    if (fits('ground_cap_left', 96) && fits('ground_cap_right', 96) && fits('ground_fill_cap_left', f.h) && fits('ground_fill_cap_right', f.h)) from = opaqueFrom(s);
  }
  froms.set(p, from);
  return from;
}

/** The top strip without its dirt (tiles like `ground_top`). */
export function lipStrip(scene: Phaser.Scene, p: string, from: number): string | undefined {
  const m = matteOf(scene, p, 'ground_top', (v) => v - 96, from);
  return m ? bake(scene, `${p}.lip_top`, m.width, m.height, (g) => g.drawImage(m, 0, 0)) : undefined;
}

/** Shared fill (column x0, row y0 at the piece's top-left), clipped to the piece's alpha, under the piece's matte. */
function baked(scene: Phaser.Scene, p: string, piece: string, row: (v: number) => number, from: number, x0: number, y0: number): string | undefined {
  const s = pic(scene, `${p}.${piece}`), f = pic(scene, `${p}.ground_fill`), m = matteOf(scene, p, piece, row, from);
  if (!s || !f || !m) return undefined;
  return bake(scene, `${p}.lip_${piece}.${x0}.${y0}`, s.w, s.h, (g) => {
    for (let y = -y0; y < s.h; y += f.h) for (let x = -x0; x < s.w; x += f.w) g.drawImage(f.img, x, y);
    g.clearRect(0, 0, s.w, from); // above `from` the piece is drawn as painted, with nothing under its grass tips
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(s.img, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(m, 0, 0);
  });
}

const mod = (a: number, n: number) => ((Math.round(a) % n) + n) % n;

/** A top cap (64x96) whose dirt is the shared fill: `fx`, `fy` = shared fill column / row (kit px, any range) at its top-left. */
export function lipCap(scene: Phaser.Scene, p: string, side: 'left' | 'right', from: number, fx: number, fy: number): string | undefined {
  const f = pic(scene, `${p}.ground_fill`);
  return f ? baked(scene, p, `ground_cap_${side}`, (v) => v - 96, from, mod(fx, f.w), mod(fy, f.h)) : undefined;
}

/** A fill cap (64 x the fill's height, tiles down in the shared phase) whose dirt is the shared fill from column `fx`. */
export function lipFillCap(scene: Phaser.Scene, p: string, side: 'left' | 'right', fx: number): string | undefined {
  const f = pic(scene, `${p}.ground_fill`);
  return f ? baked(scene, p, `ground_fill_cap_${side}`, (v) => v, 0, mod(fx, f.w), 0) : undefined;
}
