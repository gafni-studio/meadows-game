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
