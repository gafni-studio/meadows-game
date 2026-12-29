import type Phaser from 'phaser';

/**
 * v0.5.95 (issue #272): keys the entering zone's loader is fetching. A background warm of the same picture (`backdrops.ts`) that
 * finishes first steps aside, as Phaser's loader would otherwise find the key taken and log an error. No Phaser at runtime here:
 * `kitProps.ts` (and the tests that import it) use it.
 */
const claimed = new Set<string>();

/** A new zone's preload starts: last zone's claims are done (loaded or not wanted). */
export const resetClaims = (): void => { claimed.clear(); };
export const isClaimed = (key: string): boolean => claimed.has(key);

/** Queue a picture on the scene's loader (from `preload`), claimed against the background warm. */
export function loadImage(scene: Phaser.Scene, key: string, file: string): void {
  claimed.add(key);
  scene.load.image(key, file);
}
