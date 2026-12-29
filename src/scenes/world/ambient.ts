/**
 * v0.3.0 area ambience (spec section 5), purely visual:
 *  - Whisperwood: layered fog in parallax, shafts of light, drifting fireflies, (v0.5.6: the painted bog replaces the stroked ripples).
 *    The Hollow Stag's phase 2 thickens the mist; its death lifts it.
 *  - Meadow East: wind in the hill grass.
 *  - Dirt Cave: drips and glints in the cave. v0.5.5: the painted river and cave art carry their own
 *    water and light, so the old glints, ceiling teeth and torches are gone.
 */
import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { Game } from '../../systems/GameState';
import { groundAt } from '../../world/surface';
import type { WorldScene } from '../WorldScene';
import { VIEW_W, VIEW_H } from '../../view';
import { washBelow } from './veilWash';


/**
 * v0.5.46: a small texture drawn once and shared. The fog, light shafts and glow were world-wide `Graphics` objects, and
 * Phaser's WebGL renderer re-triangulates every fill in a Graphics each frame (dozens of ellipses per layer, on screen or not).
 * As images they are one quad each, and off-screen ones are culled.
 */
function baked(scene: WorldScene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void): string {
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g); g.generateTexture(key, w, h); g.destroy();
  }
  return key;
}
const softEllipse = (scene: WorldScene) => baked(scene, 'amb.ellipse', 64, 32, (g) => { g.fillStyle(0xffffff, 1).fillEllipse(32, 16, 64, 32); });
/** Tween a 0..1 factor over images whose own alpha is `base[i] * factor` (what the Graphics' alpha did to its fills). */
function fade(scene: WorldScene, imgs: Phaser.GameObjects.Image[], base: number[], to: number, cfg: Partial<Phaser.Types.Tweens.TweenBuilderConfig> = {}): { m: number } {
  const o = { m: 1 };
  const apply = () => imgs.forEach((im, i) => im.setAlpha(base[i] * o.m));
  scene.tweens.add({ targets: o, m: to, onUpdate: apply, onComplete: apply, ...cfg });
  return o;
}

const petalTex = (scene: WorldScene) => baked(scene, 'amb.petal', 12, 8, (g) => { g.fillStyle(0xffffff, 1).fillEllipse(6, 4, 12, 7); });
const glowTex = (scene: WorldScene) => baked(scene, 'amb.glow', 16, 16, (g) => { g.fillStyle(0xffffff, 1).fillCircle(8, 8, 8); });

/**
 * v0.5.54: drifting motes. Each was a Circle plus two tweens (drift and flicker) that ran for the whole visit, on screen or not.
 * Now one shared baked disc per mote and a single update loop (sine drift, triangle flicker, same ranges and periods as the tweens);
 * motes outside the camera are hidden and not moved.
 */
function fireflies(scene: WorldScene, pts: { x: number; y: number }[], radius: number, color: number): void {
  const tex = glowTex(scene), TAU = Math.PI * 2;
  const ms = pts.map((p) => ({
    img: scene.add.image(p.x, p.y, tex).setDisplaySize(radius * 2, radius * 2).setTint(color).setAlpha(0.9).setDepth(13).setBlendMode(Phaser.BlendModes.ADD),
    x: p.x, y: p.y, dx: (Math.random() - 0.5) * (pts.length > 60 ? 90 : 120), dy: (Math.random() - 0.5) * (pts.length > 60 ? 40 : 60),
    drift: 4000 + Math.random() * 4000, flick: 600 + Math.random() * 900, ph: Math.random() * 8000,
  }));
  const update = () => {
    const t = scene.time.now, v = scene.cameras.main.worldView;
    for (const m of ms) {
      const near = m.x > v.x - 140 && m.x < v.right + 140; // drift is at most ~60 either side
      if (m.img.visible !== near) m.img.setVisible(near);
      if (!near) continue;
      const u = 0.5 - 0.5 * Math.cos((TAU * (t + m.ph)) / (2 * m.drift)); // yoyo Sine.easeInOut
      const f = ((t + m.ph) / m.flick) % 2, tri = f < 1 ? f : 2 - f;      // yoyo linear
      m.img.setPosition(m.x + m.dx * u, m.y + m.dy * u).setAlpha(0.9 - 0.8 * tri);
    }
  };
  scene.events.on('update', update);
  scene.events.once('shutdown', () => scene.events.off('update', update));
}

export function buildAmbient(scene: WorldScene): void {
  switch (scene.geo.ambient) {
    case 'forest': forest(scene); break;
    case 'veil': forest(scene, true); veil(scene); break; // v0.5.34: Veil Glade (was the embers of the Charred Glade)
    case 'hills': if (!scene.geo.kit) hills(scene); break; // the kit scene has its own painted grass
    case 'cave': cave(scene); break;
    case 'solhaven': solhaven(scene); break; // v0.5.37
    case 'grotto': solhaven(scene, 0xbfe8ff, false); break; // v0.5.38: cool lantern motes, no petals
  }
}

const H = (scene: WorldScene) => scene.physics.world.bounds.height;
const W = (scene: WorldScene) => scene.physics.world.bounds.width;

function forest(scene: WorldScene, scorched = false): void {
  const w = W(scene), h = H(scene);
  // Light shafts through the canopy (behind the mobs, additive, slowly breathing).
  // v0.5.86: filled as the slanted shape itself (one Graphics, four points per shaft) instead of a 170-wide picture whose transparent
  // corners were blended too: same shafts, about half the pixels. The breathing is the Graphics' alpha.
  const shafts = scene.add.graphics().setDepth(0.5).setAlpha(0.07).setBlendMode(Phaser.BlendModes.ADD);
  shafts.fillStyle(0xffffff, 1);
  for (let x = 140; x < w; x += 260 + ((x * 7) % 120)) {
    shafts.fillPoints([{ x, y: 0 }, { x: x + 70, y: 0 }, { x: x + 170, y: h }, { x: x + 60, y: h }], true);
  }
  const breath = { m: 1 };
  scene.tweens.add({ targets: breath, m: 0.55, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onUpdate: () => shafts.setAlpha(0.07 * breath.m) });

  // Fog: three layers at different parallax depths, drifting. (v0.5.46: baked ellipse images, one tween per layer.)
  const layers: { imgs: Phaser.GameObjects.Image[]; base: number[]; f: { m: number } }[] = [];
  [[0.3, 0.1, 0.5], [0.6, 0.08, 2.2], [1.15, 0.07, 14]].forEach(([sf, a, depth], i) => {
    const imgs: Phaser.GameObjects.Image[] = [];
    for (let k = 0; k < (w * sf) / 180 + 8; k++) {
      const fx = k * 180 + (i * 70), fy = h - 60 - ((k * 53 + i * 97) % (h * 0.8));
      imgs.push(scene.add.image(fx, fy, softEllipse(scene)).setDisplaySize(260 + (k % 3) * 60, 46 + (k % 2) * 18).setScrollFactor(sf, 1).setDepth(depth).setTint(0xe4efe8).setAlpha(a));
    }
    scene.tweens.add({ targets: imgs, x: `+=${120 + i * 40}`, duration: 14000 + i * 5000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    layers.push({ imgs, base: imgs.map(() => a), f: { m: 1 } });
  });
  // v0.5.60: the ~120 fog + shaft images spanned the whole world and were all batched every frame (Whisperwood is the widest forest);
  // show only those near the view, re-checked 8x a second. Parallax layers compare in their own space: eff = x + scrollX * (1 - sf).
  const cull = () => {
    const cam = scene.cameras.main, v = cam.worldView;
    layers.forEach((L, i) => {
      const sf = [0.3, 0.6, 1.15][i];
      const off = cam.scrollX * (1 - sf);
      for (const im of L.imgs) { const x = im.x + off, hw = im.displayWidth / 2; im.setVisible(x + hw > v.x && x - hw < v.right); }
    });
  };
  scene.time.addEvent({ delay: 120, loop: true, callback: cull });
  cull();
  // The Graphics alpha clamped at 1, so "thicker" mist (1.9) was the same as normal; keep that.
  const setMist = (to: number, duration: number) => {
    for (const L of layers) {
      scene.tweens.killTweensOf(L.f);
      scene.tweens.add({ targets: L.f, m: Math.min(1, to), duration, onUpdate: () => L.imgs.forEach((im, i) => im.setAlpha(L.base[i] * L.f.m)) });
    }
  };
  const onPhase = (p: number) => {
    // phase 2 thickens the mist; the death lifts it
    setMist(p === 2 ? 1.9 : p === 0 ? 0.35 : 1, 1200);
    if (p === 0) scene.time.delayedCall(6000, () => setMist(1, 3000));
  };
  Game.events.on('stag-phase', onPhase);
  scene.events.once('shutdown', () => Game.events.off('stag-phase', onPhase));

  if (scorched) return; // v0.5.34: the Veil Glade swaps fireflies for drifting spirit motes (veil() below)
  // Fireflies.
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 46; i++) pts.push({ x: Math.random() * w, y: h - 90 - Math.random() * (h - 160) });
  fireflies(scene, pts, 1.8, 0xf6ffa0);
}

/** v0.5.37: Solhaven's golden twilight: warm fireflies hovering over every terrace, and a few petals drifting down. */
function solhaven(scene: WorldScene, mote = 0xffe2a0, petals = true): void {
  const w = W(scene), gy = scene.groundY + 4;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 70; i++) { const x = Math.random() * w; pts.push({ x, y: gy - groundAt(scene.geo, x / TILE) * TILE - 16 - Math.random() * 70 }); }
  fireflies(scene, pts, 1.6, mote);
  for (let i = 0; petals && i < 36; i++) { // petals fall from above the Hero's view to the street and start again
    const x0 = Math.random() * w, top = gy - 230 - Math.random() * 60;
    // v0.5.95 (issue #272): a quad of a small baked ellipse (was an Ellipse shape: a 64-point path refilled every frame, 36 of them)
    const p = scene.add.image(x0, top, petalTex(scene)).setDisplaySize(3, 1.8).setTint(i % 3 ? 0xffc8d8 : 0xfff0c0).setAlpha(0.85).setDepth(13).setRotation(Math.random() * 3);
    const fall = () => {
      const x = Math.random() * w;
      p.setPosition(x, top).setAlpha(0.85);
      scene.tweens.add({ targets: p, x: x + 60 + Math.random() * 80, y: gy - groundAt(scene.geo, x / TILE) * TILE - 4, rotation: p.rotation + 6, alpha: 0.2, duration: 9000 + Math.random() * 6000, ease: 'Sine.easeInOut', onComplete: fall });
    };
    scene.time.delayedCall(Math.random() * 9000, fall);
  }
}

/** v0.5.34: Veil Glade (was the Charred Glade). A cool violet-teal wash over the whisperwood kit, a faint spirit glow, and pale motes drifting up through the mist. */
function veil(scene: WorldScene): void {
  const w = W(scene), h = H(scene);
  // Screen-fixed multiply wash: cools the green kit toward misty blue-violet (above the world, below mobs' UI labels).
  // v0.5.77: exactly the camera's view (+1 unit each side) instead of a 4000x3000 quad zoomed 3.2x around the screen.
  const cam = scene.cameras.main;
  // v0.5.81: under the canvas renderer (`?canvas`) the opaque MULTIPLY quad hid the climbing Hero almost entirely (only a bit of
  // his cap showed). There the haze is a plain translucent blue-violet veil instead: about the same cooling, and at 18% alpha
  // it can never cover what is under it. WebGL keeps the multiply wash.
  const canvas = scene.game.renderer.type === Phaser.CANVAS;
  // v0.5.86: WebGL folds the multiply into the tint of everything drawn below the wash (veilWash.ts): same picture, no full-screen pass.
  if (canvas) scene.add.rectangle(cam.width / 2, cam.height / 2, VIEW_W + 2, VIEW_H + 2, 0x3a4a8a, 0.18).setScrollFactor(0).setDepth(14.5);
  else washBelow(scene, 0xc4d2ee, 14.5);
  const glows: Phaser.GameObjects.Image[] = [];
  for (let x = 90; x < w; x += 300 + ((x * 11) % 140)) glows.push(scene.add.image(x, h - 20, softEllipse(scene)).setDisplaySize(340, 120).setTint(0x8ab8ff).setAlpha(0.05).setDepth(0.6).setBlendMode(Phaser.BlendModes.ADD));
  fade(scene, glows, glows.map(() => 0.05), 0.4, { duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  // v0.5.77: the 60 rising motes were Arcs with a tween each, restarted forever. Now baked discs on one update loop (same rise,
  // drift, fade and Sine.easeOut timing); motes off screen are hidden and not moved.
  const tex = glowTex(scene);
  const ease = (u: number) => Math.sin((u * Math.PI) / 2);
  const motes = Array.from({ length: 60 }, () => {
    const x = Math.random() * w, y0 = h - 20 - Math.random() * (h - 60), r = 1 + Math.random() * 1.2;
    const img = scene.add.image(x, y0, tex).setDisplaySize(r * 2, r * 2).setTint(Math.random() < 0.5 ? 0xbfe4ff : 0xe0c8ff).setAlpha(0.85).setDepth(13).setBlendMode(Phaser.BlendModes.ADD);
    // the first rise starts where the mote was placed; later ones from the glade floor
    return { img, home: x, x0: x, y0, x1: x, y1: 10, t0: scene.time.now, dur: ((y0 - 10) / h) * 10000 + 800 };
  });
  const update = () => {
    const t = scene.time.now, v = scene.cameras.main.worldView;
    for (const m of motes) {
      let u = (t - m.t0) / m.dur;
      if (u >= 1) {
        const x = m.home + (Math.random() - 0.5) * 60;
        Object.assign(m, { x0: x, y0: h - 10, x1: x + (Math.random() - 0.5) * 90, y1: 10 + Math.random() * 80, t0: t, dur: 7000 + Math.random() * 6000 });
        u = 0;
      }
      const near = Math.max(m.x0, m.x1) > v.x - 10 && Math.min(m.x0, m.x1) < v.right + 10;
      if (m.img.visible !== near) m.img.setVisible(near);
      if (!near) continue;
      const k = ease(u);
      m.img.setPosition(m.x0 + (m.x1 - m.x0) * k, m.y0 + (m.y1 - m.y0) * k).setAlpha(0.85 * (1 - k));
    }
  };
  scene.events.on('update', update);
  scene.events.once('shutdown', () => scene.events.off('update', update));
}

/** Grass tufts along the ground and hill tops that lean with gusts of wind. */
function hills(scene: WorldScene): void {
  const gy = scene.groundY + 4;
  const tufts: { x: number; y: number; h: number }[] = [];
  for (let x = 8; x < W(scene); x += 22 + ((x * 13) % 17)) tufts.push({ x, y: gy - groundAt(scene.geo, x / TILE) * TILE, h: 7 + ((x * 7) % 6) });
  for (const p of scene.geo.platforms) for (let x = p.x * TILE + 10; x < (p.x + p.w) * TILE - 6; x += 26) tufts.push({ x, y: gy - p.y * TILE - 4, h: 6 + ((x * 5) % 5) });
  const g = scene.add.graphics().setDepth(3);
  const draw = () => {
    const t = scene.time.now / 1000;
    g.clear();
    const view = scene.cameras.main.worldView; // v0.5.46: only the tufts on screen (the whole world's were redrawn every 70 ms)
    for (const k of tufts) {
      if (k.x < view.x - 40 || k.x > view.right + 40) continue;
      const gust = Math.sin(t * 1.3 + k.x * 0.004) * 0.5 + Math.sin(t * 3.1 + k.x * 0.02) * 0.2;
      const lean = gust * k.h * 0.9;
      g.lineStyle(2, 0x4f9a3f, 1).lineBetween(k.x, k.y, k.x + lean, k.y - k.h);
      g.lineStyle(2, 0x6fbf55, 1).lineBetween(k.x + 4, k.y, k.x + 4 + lean * 1.2, k.y - k.h * 0.8);
    }
  };
  draw();
  scene.time.addEvent({ delay: 70, loop: true, callback: draw });
}

function cave(scene: WorldScene): void {
  const w = W(scene);
  const top = 0; // the top of the world
  // drips
  scene.time.addEvent({
    delay: 380, loop: true, callback: () => {
      const x = Math.random() * w;
      const yTop = top + 40;
      const floor = scene.groundY + 4 - groundAt(scene.geo, x / TILE) * TILE;
      const d = scene.add.rectangle(x, yTop, 2, 5, 0x9ad0f0, 0.9).setDepth(9);
      scene.tweens.add({
        targets: d, y: floor - 2, duration: Math.sqrt((floor - yTop) / 650) * 1000, ease: 'Quad.easeIn',
        onComplete: () => {
          d.destroy();
          for (const s of [-1, 1]) {
            const p = scene.add.circle(x, floor - 3, 1.5, 0x9ad0f0, 0.9).setDepth(9);
            scene.tweens.add({ targets: p, x: x + s * 8, y: floor - 9, alpha: 0, duration: 260, onComplete: () => p.destroy() });
          }
        },
      });
    },
  });
  // glints in the walls
  for (let i = 0; i < 30; i++) {
    const s = scene.add.star(Math.random() * w, top + 60 + Math.random() * (scene.groundY - top - 80), 4, 1, 3, 0xfff0b0, 0.8).setDepth(0.6);
    s.setAlpha(0);
    scene.tweens.add({ targets: s, alpha: 0.9, duration: 500, yoyo: true, repeat: -1, delay: Math.random() * 4000, repeatDelay: 1500 + Math.random() * 3000 });
  }
}
