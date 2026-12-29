import type Phaser from 'phaser'; // type only: the pure tint rule stays loadable in tests

/**
 * v0.5.86: Veil Glade's cool wash without the full-screen quad. The glade was drawn as usual, then a view-sized rectangle in
 * MULTIPLY blend multiplied every pixel by one colour: a whole extra screen of blending each frame (1.0 of its 7.2 overdraw).
 *
 * Multiplying the finished image by a colour c is the same as multiplying the colour of every quad drawn under it by c (for
 * normal and additive blending: c * (src + dst * k) = c * src + (c * dst) * k), and a quad's colour is its vertex tint. So while
 * the camera draws everything below the wash depth, the WebGL batch multiplies each vertex tint by c; two marker objects in the
 * display list switch that on (lowest depth) and off (the wash depth). Same picture, no extra pass.
 * WebGL only: `?canvas` keeps its translucent veil (ambient.ts).
 */
type Quad = (go: unknown, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number,
  u0: number, v0: number, u1: number, v1: number, tl: number, tr: number, bl: number, br: number, fx: number, tex: unknown, unit: number) => boolean;
type Tri = (go: unknown, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number,
  u0: number, v0: number, u1: number, v1: number, tl: number, tr: number, bl: number, fx: number, tex: unknown, unit: number) => boolean;
interface Batch { batchQuad: Quad; batchTri: Tri }

let on = false;
let kr = 1, kg = 1, kb = 1;

/** Pure: multiply a packed vertex tint (0xAARRGGBB, alpha kept) by the wash factors. */
export function washTint(t: number, r: number, g: number, b: number): number {
  return ((t & 0xff000000) | (Math.round(((t >>> 16) & 255) * r) << 16) | (Math.round(((t >>> 8) & 255) * g) << 8) | Math.round((t & 255) * b)) >>> 0;
}
const w = (t: number) => washTint(t, kr, kg, kb);

/** Tint everything this scene's camera draws below `depth` by `color`, for the rest of the scene run. */
export function washBelow(scene: Phaser.Scene, color: number, depth: number): void {
  const renderer = scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const pipe = renderer.pipelines?.MULTI_PIPELINE as unknown as Batch | undefined;
  if (!pipe) return;
  kr = ((color >> 16) & 255) / 255; kg = ((color >> 8) & 255) / 255; kb = (color & 255) / 255;
  const own = Object.prototype.hasOwnProperty.call(pipe, 'batchQuad');
  const quad = pipe.batchQuad, tri = pipe.batchTri;
  pipe.batchQuad = function (go, x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, tl, tr, bl, br, fx, tex, unit) {
    if (on) { tl = w(tl); tr = w(tr); bl = w(bl); br = w(br); }
    return quad.call(this, go, x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, tl, tr, bl, br, fx, tex, unit);
  };
  pipe.batchTri = function (go, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, tl, tr, bl, fx, tex, unit) {
    if (on) { tl = w(tl); tr = w(tr); bl = w(bl); }
    return tri.call(this, go, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, tl, tr, bl, fx, tex, unit);
  };
  const marker = (d: number, state: boolean) => {
    const m = scene.add.extern().setDepth(d) as unknown as { renderWebGL: () => void; blendMode: number };
    m.renderWebGL = () => { on = state; };
    // never force a blend-mode switch (and a batch flush) just for the marker
    Object.defineProperty(m, 'blendMode', { get: () => renderer.currentBlendMode, set: () => undefined, configurable: true });
    return m;
  };
  marker(-1e9, true);
  marker(depth, false);
  const off = () => { on = false; };
  scene.game.events.on('postrender', off); // a frame that ends early never leaves it on
  scene.events.once('shutdown', () => {
    on = false;
    scene.game.events.off('postrender', off);
    if (own) { pipe.batchQuad = quad; pipe.batchTri = tri; } else { delete (pipe as Partial<Batch>).batchQuad; delete (pipe as Partial<Batch>).batchTri; }
  });
}
