/**
 * v0.5.77: adaptive WebGL back buffer. The game is laid out in a fixed 1920x1080 frame (`SCREEN_W/H`, camera `ZOOM`, every
 * screen-px number), but the canvas is shown much smaller on most screens and in itch.io's embed (960x540 CSS). Phaser has no
 * render resolution, so the back buffer was always 1920x1080 and the browser scaled it down afterwards: the GPU filled and the
 * compositor copied up to 4x the pixels anyone saw (profiled: -35% frame time at 1280x720, +54% in a cross-origin iframe).
 *
 * The fix stays below Phaser: Phaser keeps drawing in its 1920x1080 coordinates (projection, cameras, input, `fitUi()`), the
 * canvas' drawing buffer is the size it is actually displayed at (device px, never above 1080p), and `gl.viewport`/`gl.scissor`
 * on the default framebuffer are scaled to it. Off-screen framebuffers (DynamicTexture for the Hero doll) are untouched.
 *
 * Also creates the context without depth / stencil buffers: Phaser always asks for both, the game has no masks, and they cost
 * two more full-size buffers.
 */
import { SCREEN_W, SCREEN_H } from './view';

/** Embedded (itch.io iframe): cap the buffer at 1280x720; the OOPIF copy of a 1080p canvas was the single worst cost. */
const EMBED_MAX = 2 / 3;
/** Below this the art reads as blurry; the buffer never goes smaller. */
const MIN = 0.4;

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

/** v0.5.91: the "Half resolution" A/B switch's floor (it is a test, so it may look soft). */
const HALF_MIN = 0.25;

/**
 * Pure: back-buffer scale for a canvas shown `cssW` CSS px wide at `dpr`. `full` (`?res=full`) keeps 1080p. Snapped to 1/20 so
 * window drags do not reallocate every px. v0.5.91: `half` (Settings > Performance) halves it, for an A/B test of GPU fill cost.
 */
export function bufferScale(cssW: number, dpr: number, embedded: boolean, full = false, half = false): number {
  if (!(cssW > 0)) return 1;
  const want = full ? 1 : Math.min(1, embedded ? EMBED_MAX : 1, (cssW * Math.max(1, dpr)) / SCREEN_W);
  if (half) return Math.max(HALF_MIN, Math.ceil(want * 10) / 20);
  if (full) return 1;
  return Math.max(MIN, Math.ceil(want * 20) / 20);
}

let scale = 1, half = false, reapply: (() => void) | null = null;
export const renderScale = (): number => scale;
/** v0.5.91: A/B switch, applied at once (the canvas buffer is resized). */
export function setHalfRes(v: boolean): void { half = v; reapply?.(); }
export const halfRes = (): boolean => half;

/** WebGL context for the game canvas, as Phaser would make it but with no depth / stencil buffer. Null when WebGL is off or missing. */
export function makeContext(canvas: HTMLCanvasElement, attrs: WebGLContextAttributes): WebGLRenderingContext | null {
  if (params.has('canvas')) return null;
  try {
    return (canvas.getContext('webgl', { ...attrs, depth: false, stencil: false }) as WebGLRenderingContext | null)
      ?? (canvas.getContext('experimental-webgl', { ...attrs, depth: false, stencil: false }) as WebGLRenderingContext | null);
  } catch { return null; }
}

/**
 * Install the scaled back buffer on `gl` (the game's context, drawing to `canvas`). Phaser's projection stays SCREEN_W x SCREEN_H;
 * viewport and scissor rects aimed at the canvas are multiplied by the current scale, and `drawingBufferWidth/Height` report the
 * logical size so Phaser's scissor y-flip stays in its own coordinates.
 */
export function installRenderScale(canvas: HTMLCanvasElement, gl: WebGLRenderingContext, onChange: () => void): void {
  const full = params.get('res') === 'full';
  const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
  let onCanvas = true;
  const bind = gl.bindFramebuffer.bind(gl), viewport = gl.viewport.bind(gl), scissor = gl.scissor.bind(gl);
  gl.bindFramebuffer = (target: number, fb: WebGLFramebuffer | null) => { onCanvas = !fb; bind(target, fb); };
  const sx = () => canvas.width / SCREEN_W, sy = () => canvas.height / SCREEN_H;
  // Rounding outward keeps full-screen rects full-screen after scaling.
  gl.viewport = (x: number, y: number, w: number, h: number) => {
    if (!onCanvas) return viewport(x, y, w, h);
    const a = sx(), b = sy();
    viewport(Math.round(x * a), Math.round(y * b), Math.round(w * a), Math.round(h * b));
  };
  gl.scissor = (x: number, y: number, w: number, h: number) => {
    if (!onCanvas) return scissor(x, y, w, h);
    const a = sx(), b = sy(), x0 = Math.floor(x * a), y0 = Math.floor(y * b);
    scissor(x0, y0, Math.ceil((x + w) * a) - x0, Math.ceil((y + h) * b) - y0);
  };
  Object.defineProperty(gl, 'drawingBufferWidth', { get: () => SCREEN_W });
  Object.defineProperty(gl, 'drawingBufferHeight', { get: () => SCREEN_H });

  const apply = () => {
    const css = canvas.getBoundingClientRect().width || canvas.clientWidth;
    const s = bufferScale(css, window.devicePixelRatio || 1, embedded, full, half);
    const w = Math.round(SCREEN_W * s), h = Math.round(SCREEN_H * s);
    scale = s;
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w; canvas.height = h; // resizing clears the buffer and resets GL viewport state
    onChange();
  };
  reapply = apply;
  // Phaser's Scale Manager sets the CSS size (FIT) on resize; measure after it has.
  const later = () => requestAnimationFrame(apply);
  window.addEventListener('resize', later);
  window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener?.('change', later);
  document.addEventListener('fullscreenchange', later);
  apply();
  later();
}
