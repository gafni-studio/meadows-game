/**
 * v0.5.102 (#276 review): lift a ground piece's lip (grass, crust, rim) off the dirt it was painted on.
 *
 * Every organic kit paints its top strip, caps and fill caps on a slice of its own `ground_fill`: below the grass the
 * pixels are the fill itself, and the soft band under the lip is the fill darkened. So against the fill each pixel is
 * one of three things: the fill (lift it off: the shared fill shows instead), the fill darkened (keep only a black shade
 * of that strength), or paint (keep it as is). The edge of what is left is the grass's own ragged edge, never a cut.
 * Pure (no Phaser, no DOM); `groundLip.ts` reads the pixels and bakes the textures.
 */
export type Pixels = { w: number; h: number; d: ArrayLike<number> };

/** Max channel difference that still counts as the fill itself (the art is lossless; this only absorbs rounding). */
const MATCH = 6;
/** Max channel residual from a pure darkening of the fill. */
const SHADE = 10;
/** A fill pixel at least this opaque can stand behind the piece. */
const SOLID = 250;

/** Pixel `i` of the piece over pixel `j` of the fill: 0 = the fill itself, -1 = paint (keep), else a shade alpha in (0, 1]. */
export function classify(s: ArrayLike<number>, i: number, f: ArrayLike<number>, j: number): number {
  let d = 0;
  for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(s[i + c] - f[j + c]));
  if (d <= MATCH) return 0;
  const ff = f[j] * f[j] + f[j + 1] * f[j + 1] + f[j + 2] * f[j + 2];
  if (ff < 300) return -1; // near-black fill: a scale says nothing
  const k = (s[i] * f[j] + s[i + 1] * f[j + 1] + s[i + 2] * f[j + 2]) / ff;
  if (k >= 1) return -1;
  for (let c = 0; c < 3; c++) if (Math.abs(s[i + c] - k * f[j + c]) > SHADE) return -1;
  return 1 - Math.max(0, k);
}

/** First row from which every pixel of the piece is opaque: the fill can go behind the piece from there down. */
export function opaqueFrom(p: Pixels): number {
  let r = p.h;
  while (r > 0) {
    let solid = true;
    for (let x = 0; x < p.w && solid; x++) solid = p.d[((r - 1) * p.w + x) * 4 + 3] >= SOLID;
    if (!solid) break;
    r--;
  }
  return r;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Which fill column sits under column 0 of the piece: 0 or `fill.w - piece.w` (caps and fill caps are the fill's first or
 *  last 64 columns, and kits differ in which), whichever leaves fewer pixels that are not the fill. */
export function fillColumn(piece: Pixels, fill: Pixels, row: (v: number) => number, from: number): number {
  let best = 0, bestMiss = Infinity;
  for (const dx of [0, fill.w - piece.w]) {
    let miss = 0;
    for (let v = from; v < piece.h; v++) for (let x = 0; x < piece.w; x++) {
      const i = (v * piece.w + x) * 4, j = (mod(row(v), fill.h) * fill.w + mod(x + dx, fill.w)) * 4;
      if (piece.d[i + 3] && fill.d[j + 3] >= SOLID && classify(piece.d, i, fill.d, j) !== 0) miss++;
    }
    if (miss < bestMiss) { best = dx; bestMiss = miss; }
  }
  return best;
}

/** The piece with the fill lifted off rows `from` and below. Piece row v lies on fill row `row(v)`, column x on `x + dx`. */
export function matte(piece: Pixels, fill: Pixels, dx: number, row: (v: number) => number, from: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(piece.w * piece.h * 4);
  for (let v = 0; v < piece.h; v++) for (let x = 0; x < piece.w; x++) {
    const i = (v * piece.w + x) * 4, j = (mod(row(v), fill.h) * fill.w + mod(x + dx, fill.w)) * 4;
    const sa = piece.d[i + 3];
    const cls = v < from || !sa || fill.d[j + 3] < SOLID ? -1 : classify(piece.d, i, fill.d, j);
    if (cls === 0) continue;
    if (cls > 0) { out[i + 3] = Math.round(cls * sa); continue; } // black shade (rgb stays 0)
    for (let c = 0; c < 4; c++) out[i + c] = piece.d[i + c];
  }
  return out;
}
