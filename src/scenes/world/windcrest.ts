import Phaser from 'phaser';
import { ART } from '../../view';
import { TILE } from '../../data/assumptions';
import { Game } from '../../systems/GameState';
import { WINDCREST, beaconLit, emberLit, elderAwake, shelterLit, tomasAtShelter } from '../../systems/windcrest';
import { put } from './kitProps';
import { GLOOM_TINT } from './kit';
import { warmBackdrop } from './backdrops';
import { buildNpc } from './npcs';
import { burst } from '../../entities/mobs/looks';
import { STRIPS, stripAnim } from './windcrestFx';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.104: Windcrest Ruins' painted props (public/art/windcrest: bottom-centre, native size, 1 px = 1 screen px) and the
 * beacon's states: the Watchman's Shelter (lit once Keeper Tomas keeps it), the journal, the summit brazier (cold, the pale
 * ember, then the lit beacon with fire and glow), the gloom (sky_gloom + a cool wash on the hills, kit.ts) lifting when the
 * beacon burns, the Elder Cairn waking, and a little wind. Loads only in Windcrest Ruins. The rules live in systems/windcrest.ts.
 */
const DIR = 'art/windcrest/';
const PROPS = ['watch_shelter', 'watch_shelter_lit', 'watch_journal', 'broken_tower', 'beacon_brazier', 'beacon_brazier_lit', 'broken_column', 'ruin_wall', 'bent_pine', 'cairn_stack', 'summit_rocks', 'beacon_glow'];
/** Fire and ember sit this many art px below the top of the brazier picture, centred. */
const SEAT_PX = 30;

/**
 * Layout (x in tiles, h = the terrace height under the prop). Every base sits whole on one terrace; clear of the chains
 * (30.5, 73.5), the portal (1.5), Keeper Tomas (18.2), the ledges over the shelter, tower and pine (none), and of each other.
 * Widths in tiles: shelter 5.5, tower 4.2, pine 4.8, wall 2.5, column 1.8, rocks 1.6, cairn 1.1, brazier 2.2, journal 1.
 */
export const WC_LAYOUT: [name: string, x: number, h: number][] = [
  ['cairn_stack', 5.5, 0], ['watch_shelter', 11.5, 0], ['watch_journal', 15.6, 0],
  ['broken_column', 23, 0.5], ['ruin_wall', 34, 1], ['cairn_stack', 40.5, 1], ['bent_pine', 46, 1],
  ['broken_column', 53, 1.5], ['broken_tower', 63, 2], ['ruin_wall', 68.5, 2], ['cairn_stack', 78.5, 2],
  ['summit_rocks', 85.5, 2.5], ['beacon_brazier', 100, 2.5], ['summit_rocks', 103.6, 2.5],
];
/** Back-to-front: the big ruins behind the small dressing. */
const DEPTH: Record<string, number> = { watch_shelter: 1.5, broken_tower: 1.5, bent_pine: 1.52, ruin_wall: 1.55, beacon_brazier: 1.62, watch_journal: 1.65 };
const SHADOW = new Set(['watch_shelter', 'broken_tower', 'bent_pine', 'ruin_wall', 'beacon_brazier', 'broken_column', 'summit_rocks']);

export function preloadWindcrest(scene: Phaser.Scene, areaId: string): void {
  if (areaId !== WINDCREST) return;
  for (const n of PROPS) if (!scene.textures.exists(`decor.${n}`)) scene.load.image(`decor.${n}`, `${DIR}${n}.png`);
  for (const [n, s] of Object.entries(STRIPS)) if (!scene.textures.exists(`wc.${n}`)) scene.load.spritesheet(`wc.${n}`, `${DIR}${n}.png`, { frameWidth: s.w, frameHeight: s.h });
}

interface WcState { shelter?: Phaser.GameObjects.Image; brazier?: Phaser.GameObjects.Image; flame?: Phaser.GameObjects.GameObject[]; lit: boolean; ember: boolean }
const states = new WeakMap<WorldScene, WcState>();

/** Place the props on their terraces (`physTop` = the walking line) and draw the beacon in its saved state. */
export function placeWindcrest(scene: WorldScene, physTop: number): void {
  if (scene.areaId !== WINDCREST) return;
  const p = Game.player, st: WcState = { lit: false, ember: false };
  states.set(scene, st);
  for (const [name, x, h] of WC_LAYOUT) {
    const tex = name === 'watch_shelter' && shelterLit(p) ? 'watch_shelter_lit' : name === 'beacon_brazier' && beaconLit(p) ? 'beacon_brazier_lit' : name;
    if (!scene.textures.exists(`decor.${tex}`)) continue; // a failed load leaves the spot bare, never a missing-texture box
    const img = put(scene, tex, x * TILE, physTop - h * TILE, DEPTH[name] ?? 1.6);
    if (SHADOW.has(name)) scene.add.ellipse(img.x, img.y - 3, img.displayWidth * 0.62, Math.max(4, img.displayHeight * 0.045), 0x000000, 0.16).setDepth(1.45);
    if (name === 'watch_shelter') st.shelter = img;
    if (name === 'beacon_brazier') st.brazier = img;
  }
  drawFlame(scene, st, false);
}

/** The brazier's fire: nothing (cold), the pale ember, or the beacon fire with its halo. */
function drawFlame(scene: WorldScene, st: WcState, animate: boolean): void {
  const p = Game.player, b = st.brazier;
  if (!b) return;
  const lit = beaconLit(p), ember = !lit && emberLit(p);
  if (lit === st.lit && ember === st.ember && st.flame) return;
  st.flame?.forEach((o) => o.destroy());
  st.flame = [];
  st.lit = lit; st.ember = ember;
  if (lit && b.texture.key !== 'decor.beacon_brazier_lit' && scene.textures.exists('decor.beacon_brazier_lit')) b.setTexture('decor.beacon_brazier_lit');
  if (!lit && !ember) return;
  const seat = b.y - b.displayHeight + SEAT_PX * ART;
  const name = lit ? 'beacon_fire_strip' : 'beacon_ember_strip';
  if (!scene.textures.exists(`wc.${name}`)) return;
  const fire = scene.add.sprite(b.x, seat, `wc.${name}`, 0).setOrigin(0.5, 1).setScale(ART).setDepth(b.depth + 0.01).play(stripAnim(scene, name));
  const midY = seat - (STRIPS[name].h * ART) * 0.45;
  const glow = scene.add.image(b.x, midY, 'decor.beacon_glow').setScale(ART * (lit ? 2.6 : 0.9)).setDepth(b.depth - 0.02)
    .setBlendMode(Phaser.BlendModes.ADD).setAlpha(lit ? 0.75 : 0.45);
  if (!lit) glow.setTint(0xcfe4ff); // the pale ember
  scene.tweens.add({ targets: glow, alpha: glow.alpha * 0.7, scale: glow.scale * 1.06, yoyo: true, repeat: -1, duration: lit ? 700 : 1300, ease: 'Sine.easeInOut' });
  st.flame.push(fire, glow);
  if (animate) {
    for (const o of [fire, glow]) { const a = o.alpha; o.setAlpha(0); scene.tweens.add({ targets: o, alpha: a, duration: 900 }); }
    burst(scene, b.x, midY, lit ? 24 : 10, lit ? 0xffc862 : 0xd8ecff, { size: 2.4, spread: lit ? 70 : 30, up: 50, ms: 1400, add: true, depth: 9 });
  }
}

/** Live changes while the Hero is here: Tomas arrives and the shelter lights, the ember / beacon, the Elder Cairn wakes. */
export function initWindcrest(scene: WorldScene, physTop: number): void {
  if (scene.areaId !== WINDCREST) return;
  const st = states.get(scene);
  wind(scene);
  const check = () => {
    const p = Game.player;
    if (st?.shelter && shelterLit(p) && st.shelter.texture.key !== 'decor.watch_shelter_lit' && scene.textures.exists('decor.watch_shelter_lit')) {
      st.shelter.setTexture('decor.watch_shelter_lit').setAlpha(0.4);
      scene.tweens.add({ targets: st.shelter, alpha: 1, duration: 800 });
    }
    if (tomasAtShelter(p) && !scene.npcs.some((n) => n.id === 'keeper_tomas')) {
      const n = scene.geo.npcs.find((x) => x.id === 'keeper_tomas');
      if (n) buildNpc(scene, n, physTop);
    }
    if (elderAwake(p) && !scene.monsters.some((m) => m.def.id === 'elder_cairn')) wakeElder(scene);
    if (st) drawFlame(scene, st, true);
  };
  const timer = scene.time.addEvent({ delay: 400, loop: true, callback: check });
  const onBeacon = () => { if (st) drawFlame(scene, st, true); liftGloom(scene); };
  Game.events.on('wc-beacon', onBeacon);
  scene.events.once('shutdown', () => { timer.remove(false); Game.events.off('wc-beacon', onBeacon); });
}

/** The Elder Cairn wakes beside the ember (no screen shake: dust and a low ring along the summit floor). */
function wakeElder(scene: WorldScene): void {
  const zone = scene.geo.spawnZones.elder_cairn?.[0];
  if (!zone || scene.children.getByName('wc_waking')) return;
  const x = ((zone.x[0] + zone.x[1]) / 2) * TILE;
  scene.add.zone(0, 0, 1, 1).setName('wc_waking'); // one wake at a time
  Game.toast('The summit stones grind together. The Elder Cairn wakes.', 'rare');
  const floor = scene.groundY - 2.5 * TILE;
  burst(scene, x, floor, 26, 0x9a9484, { size: 4, spread: 90, up: 24, ms: 900 });
  void scene.spawnReady('elder_cairn', x).then(() => (scene.children.getByName('wc_waking') as Phaser.GameObjects.Zone | null)?.destroy());
}

/** The gloom lifts: the clear sky fades in over sky_gloom and the hills lose their cool wash. */
function liftGloom(scene: WorldScene): void {
  const hills = scene.children.list.filter((o) => o.name === 'kit.hills') as Phaser.GameObjects.Image[];
  const c0 = Phaser.Display.Color.IntegerToColor(GLOOM_TINT), o = { t: 0 };
  scene.tweens.add({
    targets: o, t: 1, duration: 2400, ease: 'Sine.easeInOut',
    onUpdate: () => {
      const k = o.t, mix = (a: number) => Math.round(a + (255 - a) * k);
      const tint = Phaser.Display.Color.GetColor(mix(c0.red), mix(c0.green), mix(c0.blue));
      for (const h of hills) h.setTint(tint);
    },
    onComplete: () => hills.forEach((h) => h.clearTint()),
  });
  const gloom = scene.children.getByName('kit.sky') as Phaser.GameObjects.Image | null;
  void warmBackdrop(scene, 'windcrest.sky').then((ok) => {
    if (!ok || !gloom?.active) return;
    const clear = scene.add.image(gloom.x, gloom.y, 'windcrest.sky').setOrigin(0, 0).setScale(gloom.scaleX).setScrollFactor(0).setDepth(gloom.depth + 0.01).setAlpha(0);
    scene.tweens.add({ targets: clear, alpha: 1, duration: 2400, ease: 'Sine.easeInOut', onComplete: () => { gloom.destroy(); clear.setName('kit.sky'); } });
  });
}

/** Subtle wind: a few pale streaks blowing west across the view (one shared baked line; hidden off camera). */
function wind(scene: WorldScene): void {
  const key = 'wc.wind';
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    for (let i = 0; i < 8; i++) { g.fillStyle(0xffffff, (i + 1) / 10); g.fillRect(i * 6, 1, 6, 1); g.fillRect(48 + i * 4, 1, 4, 1); }
    g.generateTexture(key, 80, 3); g.destroy();
  }
  const N = 9, streaks = Array.from({ length: N }, (_, i) => ({
    img: scene.add.image(0, 0, key).setDepth(12).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD),
    u: i / N + Math.random() * 0.08, v: Math.random(), speed: 0.09 + Math.random() * 0.06, len: 0.6 + Math.random() * 0.7, ph: Math.random() * 6,
  }));
  const update = (_t: number, dt: number) => {
    const v = scene.cameras.main.worldView, t = scene.time.now / 1000, calm = beaconLit(Game.player) ? 0.6 : 1;
    for (const s of streaks) {
      s.u -= (s.speed * dt) / 1000;
      if (s.u < -0.2) { s.u = 1.1 + Math.random() * 0.2; s.v = 0.1 + Math.random() * 0.75; }
      const fade = Math.max(0, Math.min(1, (1.1 - s.u) * 3, (s.u + 0.2) * 3));
      s.img.setPosition(v.x + s.u * v.width, v.y + s.v * v.height + Math.sin(t * 1.3 + s.ph) * 3).setScale(s.len, 1).setAlpha(0.22 * fade * calm);
    }
  };
  scene.events.on('update', update);
  scene.events.once('shutdown', () => scene.events.off('update', update));
}
