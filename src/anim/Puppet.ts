import Phaser from 'phaser';
import { carry, drawOrder, solve, Springs, type RigDef } from './rig';
import { clipLength, eventsBetween, sample, type Clip } from './clip';
import { clipsOf, pivotOf, rigDef, rigKey } from './assets';
import { ZOOM } from '../view';

export interface PlayOpts {
  speed?: number;
  /** restart even if this clip is already playing */
  restart?: boolean;
  /** play once and hold the last pose (default: the clip's own loop flag) */
  once?: boolean;
  /** v0.4.1: loop even if the clip's own flag says no (the debug clip viewer) */
  loop?: boolean;
  onEvent?: (name: string) => void;
  onDone?: () => void;
  /** freeze at this time (ms) */
  holdAt?: number;
}

/**
 * v0.4.0: a rigged character in the world. Draws a rig's parts as images, posed from a Studio clip each frame
 * (rig FK, per-key part pictures, draw order, spring bones). Feet are at (x, y); the art faces right and flips.
 * Gameplay never reads it: the physics sprite stays the truth and the puppet follows it.
 */
export class Puppet {
  readonly rig: RigDef;
  readonly clips: Record<string, Clip>;
  /** display height in world units */
  readonly height: number;
  name = '';
  private clip: Clip | null = null;
  private t = 0;
  private speed = 1;
  private done = false;
  private loop = true;
  private holdAt: number | null = null;
  private onEvent?: (name: string) => void;
  private onDone?: () => void;
  private readonly parts = new Map<string, Phaser.GameObjects.Image>();
  private readonly springs: Springs;
  private readonly s: number;
  private tint: { color: number; fill: boolean } | null = null;
  private drawn: { w: Record<string, { x: number; y: number; r: number }>; x: number; y: number; f: number } | null = null;
  alpha = 1;
  visible = true;
  flip = false;
  /** extra squash/stretch from the host sprite */
  mulX = 1;
  mulY = 1;

  constructor(private scene: Phaser.Scene, readonly id: string, screenHeight: number, private depth: number) {
    this.rig = rigDef(id);
    this.clips = clipsOf(id);
    this.height = screenHeight / ZOOM;
    this.s = this.height / this.rig.height; // world units per rig px
    this.springs = new Springs(this.rig);
    for (const p of this.rig.parts) this.parts.set(p.name, scene.add.image(0, 0, rigKey(id), p.name).setVisible(false));
  }

  has(clip: string): boolean { return !!this.clips[clip]; }

  /** Start a clip (missing clips are ignored). Same clip again does nothing unless `restart`. */
  play(name: string | undefined, o: PlayOpts = {}): void {
    if (!name || !this.clips[name]) return;
    if (name === this.name && !o.restart && this.holdAt == null && o.holdAt == null) { this.onEvent = o.onEvent ?? this.onEvent; return; }
    this.name = name;
    this.clip = this.clips[name];
    this.t = o.holdAt ?? 0;
    this.speed = o.speed ?? 1;
    this.loop = o.once ? false : o.loop ?? this.clip.loop;
    this.done = false;
    this.holdAt = o.holdAt ?? null;
    this.onEvent = o.onEvent;
    this.onDone = o.onDone;
  }

  /** True while a once-clip is still running. */
  get busy(): boolean { return !!this.clip && !this.loop && !this.done; }
  /** ms of play time at which the clip first fires `event`, or -1. */
  eventAt(clip: string, event: string): number {
    const c = this.clips[clip];
    if (!c) return -1;
    let t = 0;
    for (const k of c.keys) { if (k.event === event) return t; t += k.ms; }
    return -1;
  }
  lengthOf(clip: string): number { return this.clips[clip] ? clipLength(this.clips[clip]) : 0; }

  setTint(color: number | null, fill = false): void {
    if (color == null) { if (this.tint) { this.tint = null; this.parts.forEach((i) => i.clearTint()); } return; }
    if (this.tint?.color === color && this.tint.fill === fill) return;
    this.tint = { color, fill };
    this.parts.forEach((i) => (fill ? i.setTintFill(color) : i.setTint(color)));
  }

  /** Advance the clip by dtMs and draw it with feet at (x, y). */
  update(dtMs: number, x: number, y: number): void {
    const clip = this.clip;
    if (!clip) return;
    if (this.holdAt == null && !this.done) {
      const prev = this.t;
      this.t += dtMs * this.speed;
      const len = clipLength(clip);
      if (this.onEvent) {
        if (this.loop && this.t >= len) { for (const e of eventsBetween(clip, prev, len)) this.onEvent(e); for (const e of eventsBetween(clip, -1, this.t - len)) this.onEvent(e); }
        else for (const e of eventsBetween(clip, prev, Math.min(this.t, len))) this.onEvent(e);
      }
      if (!this.loop && this.t >= len) {
        this.t = len; this.done = true;
        const cb = this.onDone; this.onDone = undefined; cb?.();
      }
    }
    const pose = sample(clip, this.holdAt ?? this.t);
    const extra = this.rig.springs ? this.springs.step(solve(this.rig, pose), Math.min(dtMs, 50) / 1000) : undefined;
    const w = solve(this.rig, pose, extra);
    const order = drawOrder(this.rig, pose);
    const f = this.flip ? -1 : 1;
    const sx = this.s * this.mulX, sy = this.s * this.mulY;
    this.drawn = { w, x, y, f };
    const bones = new Map(this.rig.parts.map((p) => [p.name, p.bone]));
    const show = this.visible && this.alpha > 0;
    this.parts.forEach((img) => img.setVisible(false));
    if (!show) return;
    order.forEach((name, i) => {
      const img = this.parts.get(name);
      if (!img) return;
      const t = w[bones.get(name)!];
      const frame = pose.swap?.[name] && this.scene.textures.get(rigKey(this.id)).has(pose.swap[name]) ? pose.swap[name] : name;
      if (img.frame.name !== frame) img.setFrame(frame);
      const pv = pivotOf(this.id, frame);
      img.setOrigin(pv.x, pv.y)
        .setPosition(x + f * t.x * sx, y + t.y * sy)
        .setRotation(f * t.r)
        .setScale(f * sx, sy)
        .setAlpha(this.alpha)
        .setDepth(this.depth + i * 0.001)
        .setVisible(true);
    });
  }

  /** v0.4.4: world position of a bone's tip (e.g. the sword's) as last drawn, or null before the first draw. */
  tipOf(bone: string): { x: number; y: number } | null {
    const d = this.drawn, tip = this.rig.bones[bone]?.tip;
    if (!d || !tip) return null;
    const [cx, cy] = carry(this.rig, d.w, bone, tip);
    return { x: d.x + d.f * cx * this.s * this.mulX, y: d.y + cy * this.s * this.mulY };
  }

  setDepth(d: number): void { this.depth = d; }

  destroy(): void { this.parts.forEach((i) => i.destroy()); this.parts.clear(); }
}

/** Stop a game object drawing itself while it keeps its position, body, alpha and tweens (the puppet draws instead). */
export function hideHost(go: Phaser.GameObjects.GameObject): void {
  const noop = () => undefined;
  (go as unknown as { renderWebGL: () => void; renderCanvas: () => void }).renderWebGL = noop;
  (go as unknown as { renderCanvas: () => void }).renderCanvas = noop;
}

/** Mirror the host sprite's look (flip, flicker, rage tint, squash) onto a puppet. */
export function mirror(p: Puppet, host: Phaser.GameObjects.Sprite, base?: { x: number; y: number }): void {
  p.flip = host.flipX;
  p.alpha = host.alpha;
  p.visible = host.visible;
  if (host.isTinted) p.setTint(host.tintTopLeft, host.tintFill); else p.setTint(null);
  if (base) { p.mulX = host.scaleX / base.x; p.mulY = host.scaleY / base.y; }
}
