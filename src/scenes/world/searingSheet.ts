/**
 * v0.5.90 fix round (PR #252): Searing Slash's own fire slash sheet, painted in code at load time. The recoloured
 * `slash_arc` read as a thin orange wire, so this draws a bold diagonal cut instead: ember-red edge, soft orange glow,
 * orange body, pale gold hot core along the leading edge, flame licks off the outer rim and embers drifting up.
 * 6 frames of 256x256 art px, one row, facing right; the pivot is the frame centre, which sits on the target's body.
 * Frames: 0-1 the blade sweeps in (upper back to lower front), 2 the full cut (the hit), 3-5 it burns off into embers.
 */
import type Phaser from 'phaser';

export const SEARING_KEY = 'fx.searing_slash';
export const SEARING_FRAMES = 6;
export const SEARING_W = 256;

// The cut is an arc of a circle centred low and behind, so it bulges up and forward: from (60,50) down to (200,200).
const C: [number, number] = [40, 210];
const R = 160;
const A0 = Math.atan2(50 - C[1], 60 - C[0]); // upper back end
const A1 = Math.atan2(200 - C[1], 200 - C[0]); // lower front end
const W = 40; // the body's thickest width, art px (~12 world units: bold, not a wire)

/** Visible part of the cut per frame: [tail, head] along the arc (0..1), plus overall alpha and how far the embers rose. */
const FRAMES: { tail: number; head: number; alpha: number; rise: number }[] = [
  { tail: 0, head: 0.4, alpha: 1, rise: 0 },
  { tail: 0, head: 0.75, alpha: 1, rise: 0.1 },
  { tail: 0.02, head: 1, alpha: 1, rise: 0.25 },
  { tail: 0.2, head: 1, alpha: 0.92, rise: 0.45 },
  { tail: 0.45, head: 1, alpha: 0.7, rise: 0.7 },
  { tail: 0.7, head: 1, alpha: 0.4, rise: 1 },
];

/** Fixed flame licks along the outer rim (t on the arc, size, lean) and embers (t, sideways drift, size), so frames agree. */
const LICKS: [number, number, number][] = [[0.18, 0.7, -0.3], [0.32, 1, 0.2], [0.46, 0.85, -0.1], [0.58, 1.1, 0.3], [0.7, 0.9, -0.2], [0.82, 0.75, 0.1], [0.92, 0.55, 0]];
const EMBERS: [number, number, number][] = [[0.15, -6, 3], [0.27, 8, 2.2], [0.4, -2, 3.4], [0.5, 10, 2], [0.62, -8, 2.8], [0.73, 4, 3.2], [0.85, -4, 2.4], [0.95, 6, 2]];

/** Local width of the cut at t: tapers to points at both ends of the whole arc and of the visible piece. */
function widthAt(t: number, tail: number, head: number): number {
  const whole = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.6);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const hk = head >= 1 ? 1 : clamp((head - t) / 0.15); // the sweeping tip comes to a point
  const tk = tail <= 0 ? 1 : clamp((t - tail) / 0.25); // the burnt-off end thins out
  return W * whole * Math.max(0.12, Math.sqrt(hk * tk));
}

const ang = (t: number) => A0 + (A1 - A0) * t;
const pt = (t: number, r: number, ox: number): [number, number] => [ox + C[0] + Math.cos(ang(t)) * r, C[1] + Math.sin(ang(t)) * r];

/** Crescent path between tail and head; `k` scales its width, `lift` pushes it toward the outer (leading) rim. */
function crescent(ctx: CanvasRenderingContext2D, ox: number, tail: number, head: number, k: number, lift = 0): void {
  const n = 36;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const t = tail + (head - tail) * (i / n), w = widthAt(t, tail, head) * k;
    const [x, y] = pt(t, R + w * 0.6 + lift * W, ox);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const t = tail + (head - tail) * (i / n), w = widthAt(t, tail, head) * k;
    const [x, y] = pt(t, R - w * 0.4 + lift * W, ox);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** A teardrop flame at (x, y) pointing along `dir` (radians), `h` long. */
function flame(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, h: number, fill: string): void {
  const wv = h * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir);
  ctx.beginPath();
  ctx.moveTo(0, -wv);
  ctx.quadraticCurveTo(h * 0.55, -wv * 0.9, h, 0);
  ctx.quadraticCurveTo(h * 0.55, wv * 0.9, 0, wv);
  ctx.arc(0, 0, wv, Math.PI / 2, -Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function paintFrame(ctx: CanvasRenderingContext2D, i: number): void {
  const f = FRAMES[i], ox = i * SEARING_W;
  ctx.save();
  ctx.beginPath(); ctx.rect(ox, 0, SEARING_W, SEARING_W); ctx.clip();
  ctx.globalAlpha = f.alpha;
  // soft heat glow around the whole cut
  ctx.shadowColor = 'rgba(255,110,20,0.95)'; ctx.shadowBlur = 26;
  crescent(ctx, ox, f.tail, f.head, 1.7); ctx.fillStyle = 'rgba(232,80,18,0.45)'; ctx.fill();
  ctx.shadowBlur = 0;
  // flame licks off the outer rim (behind the body so they grow out of it)
  for (const [t, s, lean] of LICKS) {
    if (t < f.tail + 0.04 || t > f.head - 0.02) continue;
    const w = widthAt(t, f.tail, f.head), flick = 0.75 + 0.35 * Math.abs(Math.sin((i + 1) * 1.7 + t * 9));
    const h = w * 1.25 * s * flick * (1 - 0.35 * f.rise);
    const [x, y] = pt(t, R + w * 0.45, ox);
    const dir = ang(t) * 0.5 + (-Math.PI / 2) * 0.5 + lean; // halfway between the rim's outward normal and straight up
    flame(ctx, x, y, dir, h, '#e2451a');
    flame(ctx, x, y, dir, h * 0.68, '#ff9a2e');
    flame(ctx, x, y, dir, h * 0.36, '#ffe08a');
  }
  // ember-red edge, orange body, gold hot core on the leading edge, a near-white streak along it
  crescent(ctx, ox, f.tail, f.head, 1.22); ctx.fillStyle = '#b8320c'; ctx.fill();
  crescent(ctx, ox, f.tail, f.head, 1); ctx.fillStyle = '#ff7f1e'; ctx.fill();
  crescent(ctx, ox, f.tail, f.head, 0.55, 0.12); ctx.fillStyle = '#ffc04a'; ctx.fill();
  ctx.shadowColor = 'rgba(255,240,180,0.9)'; ctx.shadowBlur = 8;
  crescent(ctx, ox, f.tail, f.head, 0.22, 0.2); ctx.fillStyle = '#fff4cf'; ctx.fill();
  ctx.shadowBlur = 0;
  // embers: rise up and drift off the burnt part of the cut
  for (const [t, drift, r] of EMBERS) {
    if (t > f.head || f.rise <= 0) continue;
    const [x, y] = pt(t, R + 6, ox);
    const ex = x + drift * f.rise * 2, ey = y - 46 * f.rise - 8 * t;
    const rr = r * (1 - 0.45 * f.rise);
    ctx.shadowColor = 'rgba(255,140,30,0.9)'; ctx.shadowBlur = 6;
    ctx.fillStyle = '#ff9a2e'; ctx.beginPath(); ctx.arc(ex, ey, rr, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(ex, ey, rr * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Make the sheet texture once per game (no art file; the source art is untouched). False without a canvas. */
export function ensureSearingSheet(scene: Phaser.Scene): boolean {
  if (scene.textures.exists(SEARING_KEY)) return true;
  if (typeof document === 'undefined') return false;
  const out = document.createElement('canvas');
  out.width = SEARING_W * SEARING_FRAMES; out.height = SEARING_W;
  const ctx = out.getContext('2d');
  if (!ctx) return false;
  for (let i = 0; i < SEARING_FRAMES; i++) paintFrame(ctx, i);
  const tex = scene.textures.addCanvas(SEARING_KEY, out);
  if (!tex) return false;
  for (let i = 0; i < SEARING_FRAMES; i++) tex.add(i, 0, i * SEARING_W, 0, SEARING_W, SEARING_W);
  return true;
}
