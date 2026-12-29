import Phaser from 'phaser';
import { perfEvent } from '../../systems/Perf';

/**
 * v0.5.45: the 1920x1080 sky / far / near pictures (about 55 of the 91 Mpx the game kept on the GPU, ~200 MB) used to load for
 * every area at boot. Now they register here and load per area: the current area's three in `WorldScene.preload`, its
 * neighbours' in the background once the Hero stands idle (`ensureBackdrops`). Small tile pieces still load at boot.
 */
const FILES = new Map<string, string>();
/** Boot: remember a backdrop picture instead of loading it. */
export const deferBackdrop = (key: string, file: string): void => { FILES.set(key, file); };

/** Queue missing backdrops on the scene's loader (from `preload`). */
export function queueBackdrops(scene: Phaser.Scene, keys: Iterable<string>): void {
  for (const k of keys) { const f = FILES.get(k); if (f && !scene.textures.exists(k)) scene.load.image(k, f); }
}

let chain: Promise<void> = Promise.resolve();
/** Load backdrops while the scene runs, one batch at a time; resolves when done (or the scene shut down). */
export function ensureBackdrops(scene: Phaser.Scene, keys: Iterable<string>): Promise<void> {
  const want = [...new Set(keys)].filter((k) => FILES.has(k) && !scene.textures.exists(k));
  if (!want.length) return Promise.resolve();
  chain = chain.then(() => new Promise<void>((done) => {
    const todo = want.filter((k) => !scene.textures.exists(k));
    if (!scene.sys?.isActive() || !todo.length) { done(); return; }
    perfEvent(`backdrop-load:${todo.join(',')}`);
    for (const k of todo) scene.load.image(k, FILES.get(k)!);
    const fin = () => { scene.load.off('complete', fin); scene.events.off('shutdown', fin); done(); };
    scene.load.once('complete', fin);
    scene.events.once('shutdown', fin);
    scene.load.start();
  }));
  return chain;
}

/** Free backdrops outside `keep` from the GPU (call while the scene is not drawing them, i.e. in `preload`). */
export function evictBackdrops(scene: Phaser.Scene, keep: Iterable<string>): void {
  const k = new Set(keep);
  for (const key of FILES.keys()) if (!k.has(key) && scene.textures.exists(key)) scene.textures.remove(key);
}

/**
 * v0.5.76: the far / near hill pictures are 1920x1080 but their top half (and some bottoms) are fully transparent; the GPU still
 * blended every one of those pixels, twice per frame (the biggest share of Whisperwood's 4.8x overdraw). This adds a `trim`
 * frame holding only the rows with any alpha, found once per picture on a 1/8 scale copy, padded by 16 px so soft edges stay.
 * Returns the frame name and its top row (texture px), or the full picture if it cannot be read.
 */
const bands = new Map<string, [number, number]>();
export function trimmedFrame(scene: Phaser.Scene, key: string): { frame: string | undefined; top: number } {
  const tex = scene.textures.get(key);
  const src = tex?.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!src || !src.width) return { frame: undefined, top: 0 };
  const W = src.width, H = src.height;
  let band = bands.get(key);
  if (!band) {
    band = [0, H];
    try {
      const k = 8, w = Math.ceil(W / k), h = Math.ceil(H / k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (g) {
        g.drawImage(src, 0, 0, w, h);
        const a = g.getImageData(0, 0, w, h).data;
        const rowHas = (y: number) => { for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3]) return true; return false; };
        let t = 0; while (t < h && !rowHas(t)) t++;
        let b = h - 1; while (b > t && !rowHas(b)) b--;
        if (t < h) band = [Math.max(0, (t - 2) * k), Math.min(H, (b + 3) * k)];
      }
    } catch { /* tainted or unreadable: draw it whole */ }
    bands.set(key, band);
  }
  const [t, b] = band;
  if (t === 0 && b === H) return { frame: undefined, top: 0 };
  if (!tex.has('trim')) tex.add('trim', 0, 0, t, W, b - t);
  return { frame: 'trim', top: t };
}
