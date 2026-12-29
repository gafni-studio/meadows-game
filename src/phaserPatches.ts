/**
 * v0.5.77: Phaser hot-path patches (issue #199 profile).
 *
 * Depth sort: any depth write or any object added / removed flags the scene's display list, and the next render re-sorts all
 * ~450 children with a merge sort that allocates. Puppets re-layer parts as clips swap draw order and combat FX come and go, so
 * that happened nearly every frame (`sortByDepth` was a top-3 CPU hotspot). The list is almost always still sorted, or off by
 * one or two objects, so: one linear pass to check, a stable insertion sort when only a few are out of place, and Phaser's own
 * sort only for a real shuffle (scene build).
 *
 * v0.5.86 (issue #229), zone entry and fill:
 *  - TileSprite (WebGL): Phaser gave every TileSprite a canvas the size of the sprite plus a CanvasTexture on it (a blank GPU
 *    texture up to 5824 px wide and a synchronous `getImageData` readback) that only the canvas renderer ever draws, and its own
 *    copy of the tile picture as the fill pattern. Every zone entry rebuilt 20-130 of them. Now the unused canvas stays 1x1 and
 *    all TileSprites of one tile picture share one fill pattern for the whole session. The canvas renderer is unchanged.
 *  - Text / TileSprite canvas textures skip the pixel readback Phaser does on creation (they never read those pixels).
 *  - Camera fade: once a fade-in has finished Phaser keeps the effect `isComplete` and draws its fully transparent full-screen
 *    quad every frame for the rest of the visit. A finished fade-in is now reset.
 */
import type PhaserNS from 'phaser'; // type only: the module stays loadable in tests

type Obj = { _depth: number };
/** Pure: stable in-place insertion sort by `_depth` if `list` has at most `maxOut` descents; true if it sorted, false if it gave up (list untouched). */
export function sortNearlySorted(list: Obj[], maxOut = 24): boolean {
  let out = 0;
  for (let i = 1; i < list.length; i++) if (list[i - 1]._depth > list[i]._depth && ++out > maxOut) return false;
  if (!out) return true;
  for (let i = 1; i < list.length; i++) {
    const o = list[i], d = o._depth;
    if (list[i - 1]._depth <= d) continue;
    let j = i - 1;
    while (j >= 0 && list[j]._depth > d) { list[j + 1] = list[j]; j--; }
    list[j + 1] = o;
  }
  return true;
}

export function installPhaserPatches(Phaser: typeof PhaserNS): void {
  const DL = Phaser.GameObjects.DisplayList.prototype as unknown as { depthSort: () => void; sortChildrenFlag: boolean; list: Obj[] };
  const full = DL.depthSort;
  DL.depthSort = function (this: typeof DL) {
    if (!this.sortChildrenFlag) return;
    if (sortNearlySorted(this.list)) this.sortChildrenFlag = false;
    else full.call(this);
  };
  patchTileSprite(Phaser);
  patchCanvasTexture(Phaser);
  patchFade(Phaser);
}

type TS = {
  renderer?: { gl?: unknown; canvasToTexture: (...a: unknown[]) => unknown; deleteTexture: (t: unknown) => void };
  displayFrame: { name: string | number; texture: { key: string } };
  fillPattern: unknown; dirty: boolean; width: number; height: number;
  frame: { setSize: (w: number, h: number) => void }; updateDisplayOrigin: () => void;
  updateCanvas: () => void; _szW?: number; _szH?: number;
};

/** Shared TileSprite fill patterns (WebGL textures), by tile picture key + frame. Kept for the session; dropped with their texture. */
const patterns = new Map<string, unknown>();
const shared = new Set<unknown>();

function patchTileSprite(Phaser: typeof PhaserNS): void {
  const P = Phaser.GameObjects.TileSprite.prototype as unknown as { updateCanvas: () => void; updateTileTexture: () => void; preDestroy: () => void };
  const isGL = (t: TS) => !!t.renderer?.gl;
  const updateCanvas = P.updateCanvas;
  P.updateCanvas = function (this: TS) {
    if (!isGL(this)) return updateCanvas.call(this);
    // the frame size is what bounds and origin read; the canvas itself is never drawn in WebGL, so it stays 1x1
    if (this._szW !== this.width || this._szH !== this.height) {
      this._szW = this.width; this._szH = this.height;
      this.frame.setSize(this.width, this.height);
      this.updateDisplayOrigin();
    }
    this.dirty = false;
  };
  const updateTile = P.updateTileTexture;
  P.updateTileTexture = function (this: TS) {
    if (!this.dirty || !isGL(this)) return updateTile.call(this);
    const key = `${this.displayFrame.texture.key}\u0001${this.displayFrame.name}`;
    const have = patterns.get(key);
    if (have) {
      if (this.fillPattern && !shared.has(this.fillPattern)) this.renderer!.deleteTexture(this.fillPattern);
      this.fillPattern = have;
      this.updateCanvas();
      this.dirty = false;
      return;
    }
    if (shared.has(this.fillPattern)) this.fillPattern = null; // never re-upload into a texture other sprites draw with
    updateTile.call(this);
    if (this.fillPattern) { patterns.set(key, this.fillPattern); shared.add(this.fillPattern); }
  };
  const preDestroy = P.preDestroy;
  P.preDestroy = function (this: TS) {
    if (shared.has(this.fillPattern)) this.fillPattern = null;
    preDestroy.call(this);
  };
  // Construct at 1x1 (the constructor sizes the unused canvas and its CanvasTexture from width / height), then take the real size.
  const F = Phaser.GameObjects.GameObjectFactory.prototype as unknown as { tileSprite: (...a: unknown[]) => PhaserNS.GameObjects.TileSprite; scene: PhaserNS.Scene };
  const make = F.tileSprite;
  F.tileSprite = function (this: typeof F, ...a: unknown[]) {
    const [x, y, width, height, ...rest] = a as [unknown, unknown, number | undefined, number | undefined, ...unknown[]];
    if (!this.scene.sys.game.renderer || this.scene.sys.game.renderer.type !== Phaser.WEBGL || !width || !height) return make.call(this, x, y, width, height, ...rest);
    return make.call(this, x, y, 1, 1, ...rest).setSize(Math.floor(width), Math.floor(height));
  };
}

/** Free shared patterns whose tile picture was removed (call once the game has booted). */
export function dropPatternsWith(key: string, renderer: { deleteTexture: (t: unknown) => void }): void {
  for (const [k, t] of patterns) if (k.startsWith(`${key}\u0001`)) { patterns.delete(k); shared.delete(t); renderer.deleteTexture(t); }
}

/**
 * A CanvasTexture reads its canvas back (`getImageData`) when it is made, to cache pixels for `getPixel` and friends. Text and
 * TileSprite only ever upload or draw their canvas and never read those pixels, but each one paid a synchronous readback (a GPU
 * flush when the canvas is accelerated) on creation: dozens per zone entry. Those two skip it; `refresh()` still reads for real.
 */
function patchCanvasTexture(Phaser: typeof PhaserNS): void {
  const TM = Phaser.Textures.TextureManager.prototype as unknown as { addCanvas: (key: string | null, source: HTMLCanvasElement, skipCache?: boolean) => unknown };
  const pool = (Phaser.Display.Canvas.CanvasPool as unknown as { pool: { parent: unknown; canvas: HTMLCanvasElement }[] }).pool;
  const { Text, TileSprite } = Phaser.GameObjects;
  const add = TM.addCanvas;
  TM.addCanvas = function (this: typeof TM, key, source, skipCache) {
    // Text and TileSprite take their canvas from the pool, which remembers its owner
    const owner = source ? pool.find((c) => c.canvas === source)?.parent : undefined;
    if (!(owner instanceof Text || owner instanceof TileSprite) || !source.getContext) return add.call(this, key, source, skipCache);
    const ctx = source.getContext('2d') as (CanvasRenderingContext2D & { getImageData: unknown }) | null;
    if (!ctx) return add.call(this, key, source, skipCache);
    ctx.getImageData = () => new ImageData(1, 1);
    try { return add.call(this, key, source, skipCache); } finally { delete (ctx as { getImageData?: unknown }).getImageData; }
  };
}

function patchFade(Phaser: typeof PhaserNS): void {
  const P = Phaser.Cameras.Scene2D.Effects.Fade.prototype as unknown as { effectComplete: () => void; direction: boolean; reset: () => void };
  const done = P.effectComplete;
  P.effectComplete = function (this: typeof P) {
    done.call(this);
    if (!this.direction) this.reset(); // fade-in over: nothing left to draw (a fade-out stays, it holds the screen black)
  };
}
