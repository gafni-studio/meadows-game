import Phaser from 'phaser';
import { carry, drawOrderCached, solve, Springs, type RigDef, type Xform } from './rig';
import { clipLength, eventsBetween, sample, type Clip } from './clip';
import { clipsOf, pivotOf, rigDef, rigKey } from './assets';
import { ZOOM } from '../view';
import { outfitFrame, type Worn } from './outfit';
import { heldWeaponArt } from './weapons';

/** v0.5.82: see `Puppet.pin`. */
export interface PartPin { part: string; bone: string; at: [number, number]; deg: number }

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
  private readonly wSpring: Record<string, Xform> = {};
  private readonly wDraw: Record<string, Xform> = {};
  /** v0.5.45: part -> bone, built once (was a new Map every frame per puppet) */
  private readonly boneOf = new Map<string, string>();
  /** v0.5.45: set by the host to skip posing while far off-screen */
  culled = false;
  private shown = true;
  private readonly s: number;
  private tint: { color: number; fill: boolean } | null = null;
  private drawnCbs: (() => void)[] = [];
  private drawn: { w: Record<string, { x: number; y: number; r: number }>; x: number; y: number; f: number } | null = null;
  alpha = 1;
  visible = true;
  flip = false;
  /** extra squash/stretch from the host sprite */
  mulX = 1;
  mulY = 1;
  /** v0.4.7: worn gear per slot; undefined = base look (everything but the Hero); set before update() so the first frame already shows them */
  worn: Worn | undefined;
  /** held weapon: equipped weapon item id; undefined = the rig's own weapon art (everyone but the Hero) */
  weapon: string | undefined;
  heldWeapon = false;
  /**
   * v0.5.82: re-parent a part's bone onto another bone for as long as this is set (the Hero's weapon slung on his back while he
   * climbs): its joint sits at `at` rig px in `bone`'s space and it turns `deg` relative to that bone. The bone must have no children.
   */
  pin: PartPin | null = null;

  constructor(private scene: Phaser.Scene, readonly id: string, screenHeight: number, private depth: number) {
    this.rig = rigDef(id);
    this.clips = clipsOf(id);
    this.height = screenHeight / ZOOM;
    this.s = this.height / this.rig.height; // world units per rig px
    this.springs = new Springs(this.rig);
    for (const p of this.rig.parts) this.boneOf.set(p.name, p.bone);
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

  /** v0.5.82: change the playback rate of the running clip (negative plays a loop backwards); `play()` keeps it for the same clip. */
  setSpeed(speed: number): void { this.speed = speed; }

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
    // v0.5.45: far off-screen and not mid-attack: hide and skip the solve (clip time still must not pile up events)
    if (this.culled && !this.busy) { if (this.shown) { this.parts.forEach((img) => img.setVisible(false)); this.shown = false; } return; }
    this.shown = true;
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
    // v0.5.54: two per-puppet scratch maps (springs read the first; `drawn.w` keeps the second until the next frame)
    const extra = this.rig.springs ? this.springs.step(solve(this.rig, pose, undefined, this.wSpring), Math.min(dtMs, 50) / 1000) : undefined;
    const w = solve(this.rig, pose, extra, this.wDraw);
    const pin = this.pin, pb = pin && this.boneOf.get(pin.part), to = pin && w[pin.bone];
    if (pin && pb && to && w[pb]) {
      const c = Math.cos(to.r), sn = Math.sin(to.r), [ax, ay] = pin.at, o = w[pb];
      o.x = to.x + ax * c - ay * sn; o.y = to.y + ax * sn + ay * c; o.r = to.r + pin.deg * Math.PI / 180;
    }
    const order = drawOrderCached(this.rig, pose);
    const f = this.flip ? -1 : 1;
    const sx = this.s * this.mulX, sy = this.s * this.mulY;
    this.drawn = { w, x, y, f };
    const bones = this.boneOf;
    const tex = this.scene.textures.get(rigKey(this.id));
    const show = this.visible && this.alpha > 0;
    this.parts.forEach((img) => img.setVisible(false));
    if (!show) { this.flushDrawn(); return; }
    order.forEach((name, i) => {
      const img = this.parts.get(name);
      if (!img) return;
      const t = w[bones.get(name)!];
      if (this.heldWeapon && name === 'sword' && !this.weapon) return; // v0.5.33: bare fists, no held weapon
      const want = outfitFrame(name, pose.swap?.[name], this.worn, (f) => tex.has(f));
      let frame = want && tex.has(want) ? want : name;
      let pv = pivotOf(this.id, frame);
      // held weapon art: swap the Hero's sword part for the equipped weapon's picture (own texture)
      const art = this.heldWeapon && name === 'sword' ? heldWeaponArt(this.weapon, frame) : undefined;
      if (art && this.scene.textures.exists(art.key)) {
        if (img.texture.key !== art.key) img.setTexture(art.key);
        img.setOrigin(art.pivot.x, art.pivot.y)
          .setPosition(x + f * t.x * sx, y + t.y * sy)
          .setRotation(f * t.r)
          .setScale(f * sx, sy)
          .setAlpha(this.alpha)
          .setVisible(true);
        setDepthIf(img, this.depth + i * 0.001);
        return;
      }
      if (img.texture.key !== rigKey(this.id)) img.setTexture(rigKey(this.id), frame);
      if (img.frame.name !== frame) img.setFrame(frame);
      img.setOrigin(pv.x, pv.y)
        .setPosition(x + f * t.x * sx, y + t.y * sy)
        .setRotation(f * t.r)
        .setScale(f * sx, sy)
        .setAlpha(this.alpha)
        .setVisible(true);
      setDepthIf(img, this.depth + i * 0.001);
    });
    this.flushDrawn();
  }

  /** v0.4.4 r2: run `cb` once, right after this frame's pose is drawn (so tipOf / pointAt match what is on screen). */
  onceDrawn(cb: () => void): void { this.drawnCbs.push(cb); }
  private flushDrawn(): void { const l = this.drawnCbs; if (l.length) { this.drawnCbs = []; l.forEach((cb) => cb()); } }
  /** Play time (ms) of the running clip. */
  get time(): number { return this.holdAt ?? this.t; }
  /** True once a once-clip has run to its end. */
  get finished(): boolean { return this.done; }

  /**
   * v0.4.4 r2: where a point on `bone` is at `ms` into `clip`, in world units from the feet (mirrored when flipped).
   * `frac` runs along the bone from its joint (0) to its tip (1): 1 on the sword is the blade tip. Same maths as the
   * draw, so a trail built from it sits exactly on the drawn blade, at any frame rate. Null if clip/bone is missing.
   */
  pointAt(clip: string, ms: number, bone: string, frac: number): { x: number; y: number } | null {
    const c = this.clips[clip], b = this.rig.bones[bone];
    if (!c || !b?.tip) return null;
    const w = solve(this.rig, sample(c, ms));
    const p: [number, number] = [b.at[0] + (b.tip[0] - b.at[0]) * frac, b.at[1] + (b.tip[1] - b.at[1]) * frac];
    const [cx, cy] = carry(this.rig, w, bone, p);
    const f = this.flip ? -1 : 1;
    return { x: f * cx * this.s * this.mulX, y: cy * this.s * this.mulY };
  }
  /** Where the feet were drawn last frame (the origin pointAt is relative to). */
  get feet(): { x: number; y: number } | null { return this.drawn ? { x: this.drawn.x, y: this.drawn.y } : null; }

  /** v0.4.4: world position of a bone's tip (e.g. the sword's) as last drawn, or null before the first draw. */
  tipOf(bone: string): { x: number; y: number } | null {
    const d = this.drawn, tip = this.rig.bones[bone]?.tip;
    if (!d || !tip) return null;
    const [cx, cy] = carry(this.rig, d.w, bone, tip);
    return { x: d.x + d.f * cx * this.s * this.mulX, y: d.y + cy * this.s * this.mulY };
  }

  /** v0.5.42: the part images in draw order (the Hero doll in the Character menu renders them into its own texture). */
  partImages(): Phaser.GameObjects.Image[] { return [...this.parts.values()].sort((a, b) => a.depth - b.depth); }

  setDepth(d: number): void { this.depth = d; }

  destroy(): void { this.parts.forEach((i) => i.destroy()); this.parts.clear(); }
}

/** v0.5.54: Phaser re-sorts the display list on every setDepth; only call it when the depth really changed. */
function setDepthIf(img: Phaser.GameObjects.Image, d: number): void { if (img.depth !== d) img.setDepth(d); }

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
