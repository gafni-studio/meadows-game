import type Phaser from 'phaser';
import { perfEvent } from '../../systems/Perf';
import { entryWarm } from '../../systems/perfSignals';
import { loadImage, resetClaims, isClaimed } from './loadClaims';

/**
 * v0.5.45: the 1920x1080 sky / far / near pictures (about 55 of the 91 Mpx the game kept on the GPU, ~200 MB) used to load for
 * every area at boot. Now they register here and load per area: the current area's three in `WorldScene.preload`, its
 * neighbours' in the background after entry (`warmBackdrop`, v0.5.86: the areas behind this one's portals). Small tile pieces still load at boot.
 */
const FILES = new Map<string, string>();
/** Boot: remember a backdrop picture instead of loading it. */
export const deferBackdrop = (key: string, file: string): void => { FILES.set(key, file); };

/** Queue missing backdrops on the scene's loader (from `preload`). */
export function queueBackdrops(scene: Phaser.Scene, keys: Iterable<string>): void {
  resetClaims();
  for (const k of keys) { const f = FILES.get(k); if (f && !scene.textures.exists(k)) loadImage(scene, k, f); }
}

/** v0.5.95: the warm may add `key` (not there yet, and not being fetched by the zone's loader). */
const free = (scene: { textures: Phaser.Textures.TextureManager }, key: string) => !scene.textures.exists(key) && !isClaimed(key);

/**
 * v0.5.86: load one backdrop picture in the background without a hitch: fetched and decoded off the main thread
 * (`createImageBitmap`), so the only work left on it is the GPU upload of an already decoded picture. Phaser's loader decoded
 * the PNG synchronously at upload time, a 40-100 ms stall in the middle of play. Resolves true once the texture exists.
 */
export async function warmBackdrop(scene: Phaser.Scene, key: string): Promise<boolean> {
  const file = FILES.get(key);
  return file ? warmImage(scene, key, file) : false;
}

/**
 * v0.5.95 (issue #272): the most pixels one frame sends to the GPU while warming (~1 MB). A whole 1920x1080 picture (8.3 MB) in one
 * `texImage2D` returned at once in JS but kept the browser's GPU process busy for the next frames: the stall right after
 * entering a zone, Hero standing still (the warm-up's cue to start), with almost no JS time in the frame.
 */
const STRIP_PX = 1 << 18;
/** Phaser.WEBGL and Phaser.Core.Events.POST_STEP, spelled out: this file is imported by modules the tests load without Phaser. */
const WEBGL = 2, POST_STEP = 'poststep';
/** Strip uploads in flight (key -> done), so two scenes never upload the same picture twice. */
const uploading = new Map<string, Promise<boolean>>();

/** v0.5.91: the same off-thread load for any picture (Solhaven / pilgrim decor of the next zone, issue #266). */
export async function warmImage(scene: Phaser.Scene, key: string, file: string): Promise<boolean> {
  if (scene.textures.exists(key)) return true;
  if (isClaimed(key)) return false;
  const busy = uploading.get(key);
  if (busy) return busy;
  if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return false;
  try {
    const res = await fetch(file);
    if (!res.ok) return false;
    const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'premultiply' }); // as Phaser uploads images
    if (!free(scene, key) || uploading.has(key)) { bmp.close(); return uploading.get(key) ?? scene.textures.exists(key); }
    const r = scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (r.type !== WEBGL || !r.gl || bmp.width * bmp.height <= STRIP_PX) {
      perfEvent(`warm:${key}`);
      scene.textures.addImage(key, bmp as unknown as HTMLImageElement);
      return true;
    }
    const job = uploadInStrips(scene.game, r, key, bmp).finally(() => uploading.delete(key));
    uploading.set(key, job);
    return await job;
  } catch { return false; }
}

/**
 * v0.5.95: a big picture goes to the GPU a strip per game step: the texture is allocated empty, each step copies about `STRIP_PX`
 * pixels into it, and only the finished texture is registered under `key` (nothing can draw it half done). Runs on the game's
 * step, so a zone change does not cut it off; if the key appears meanwhile (the new zone's loader was faster), it is dropped.
 */
function uploadInStrips(game: Phaser.Game, r: Phaser.Renderer.WebGL.WebGLRenderer, key: string, bmp: ImageBitmap): Promise<boolean> {
  const gl = r.gl, W = bmp.width, H = bmp.height, rows = Math.max(1, Math.floor(STRIP_PX / W));
  // what addImage makes for this picture (linear, clamped: never a power of two this big), allocated empty
  const tex = r.createTexture2D(0, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, null as unknown as object, W, H);
  let y = 0, part: Promise<ImageBitmap> | null = null;
  return new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      game.events.off(POST_STEP, step);
      if (ok && free(game, key)) {
        tex.pixels = bmp; // a lost-and-restored WebGL context re-uploads the whole picture from here
        perfEvent(`warm:${key}`);
        game.textures.addGLTexture(key, tex);
      } else { r.deleteTexture(tex); bmp.close(); }
      resolve(ok || game.textures.exists(key));
    };
    const step = () => {
      if (!part) { // crop the next strip off the main thread; it uploads on a later step
        if (!free(game, key) || gl.isContextLost()) { done(false); return; }
        if (y >= H) { done(true); return; }
        const h = Math.min(rows, H - y);
        const at = y;
        part = createImageBitmap(bmp, 0, at, W, h);
        void part.then((p) => {
          if (!tex.webGLTexture || gl.isContextLost()) { p.close(); return; }
          gl.activeTexture(gl.TEXTURE0); // as Phaser's own texture updates do
          const cur = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
          gl.bindTexture(gl.TEXTURE_2D, tex.webGLTexture);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, at, gl.RGBA, gl.UNSIGNED_BYTE, p);
          gl.bindTexture(gl.TEXTURE_2D, cur);
          p.close();
          perfEvent('warm-strip'); entryWarm();
          y = at + h; part = null;
        }, () => { done(false); });
      }
    };
    game.events.on(POST_STEP, step);
  });
}

/** v0.5.95: rows cut off the top of a hill picture (its empty sky part, see `docs/v0.5.95.md`): the file is shorter than 1080. */
export function backdropTop(scene: Phaser.Scene, key: string): number {
  const h = scene.textures.get(key)?.source[0]?.height ?? 1080;
  return Math.max(0, 1080 - h);
}

/** Free backdrops outside `keep` from the GPU (call while the scene is not drawing them, i.e. in `preload`). */
export function evictBackdrops(scene: Phaser.Scene, keep: Iterable<string>): void {
  const k = new Set(keep);
  for (const key of FILES.keys()) {
    if (k.has(key) || !scene.textures.exists(key)) continue;
    const src = scene.textures.get(key).getSourceImage() as unknown;
    // v0.5.95: a strip-uploaded picture's source is the GL texture wrapper, which keeps its decoded copy in `pixels`
    const bmp = src && typeof src === 'object' && 'webGLTexture' in src ? (src as Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper).pixels : src;
    scene.textures.remove(key);
    // v0.5.91: a warmed backdrop is an ImageBitmap; Phaser drops the GL texture but not the decoded copy, which close() frees now
    if (typeof ImageBitmap !== 'undefined' && bmp instanceof ImageBitmap) bmp.close();
  }
}
