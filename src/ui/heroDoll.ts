/** v0.5.42: the live Hero for the Character sheet. A spare Puppet of the in-game hero rig, posed in `stand` and dressed from the
 *  equipped gear, is drawn into an off-screen texture and copied onto the doll's transparent <canvas>: equip a piece and the doll changes. */
import Phaser from 'phaser';
import { Puppet } from '../anim/Puppet';
import { HERO_CLIPS } from '../anim/clipMap';
import { outfitWorn } from '../anim/outfit';
import { rigReady } from '../anim/assets';
import { ZOOM } from '../view';
import { Game } from '../systems/GameState';

export const DOLL_W = 240, DOLL_H = 300;
const KEY = '__hero_doll';
const HERO_PX = 272; // drawn height inside the canvas

let cached: { scene: Phaser.Scene; pup: Puppet; tex: Phaser.Textures.DynamicTexture } | null = null;

function parts(scene: Phaser.Scene) {
  if (cached && cached.scene === scene && cached.pup.partImages().every((i) => i.scene)) return cached;
  if (scene.textures.exists(KEY)) scene.textures.remove(KEY);
  const tex = scene.textures.addDynamicTexture(KEY, DOLL_W, DOLL_H);
  if (!tex) return null;
  const pup = new Puppet(scene, 'hero', HERO_PX * ZOOM, 0);
  pup.heldWeapon = true;
  pup.play(HERO_CLIPS.stand, { holdAt: 0 });
  cached = { scene, pup, tex };
  return cached;
}

/** Draw the equipped Hero onto `canvas` (no-op without a running world scene or loaded hero rig). */
export function paintHeroDoll(scene: Phaser.Scene | null, canvas: HTMLCanvasElement | null): void {
  if (!scene || !canvas || !rigReady(scene, 'hero')) return;
  const c = parts(scene);
  if (!c) return;
  const eq = Game.player?.equipment, gi = Game.player?.gearItems;
  const ids = eq ? Object.values(eq).map((u) => (u ? gi?.[u]?.itemId : undefined)) : [];
  c.pup.worn = outfitWorn(ids);
  c.pup.weapon = eq?.weapon && gi ? gi[eq.weapon]?.itemId : undefined;
  c.pup.update(0, DOLL_W / 2, DOLL_H - 10);
  const imgs = c.pup.partImages().filter((i) => i.visible);
  c.tex.clear();
  c.tex.draw(imgs);
  imgs.forEach((i) => i.setVisible(false)); // same tick, so the world never renders them
  c.tex.snapshot((snap) => {
    const img = snap as HTMLImageElement;
    const done = () => { if (canvas.isConnected) { const g = canvas.getContext('2d'); g?.clearRect(0, 0, DOLL_W, DOLL_H); g?.drawImage(img, 0, 0, DOLL_W, DOLL_H); } };
    if (img.complete && img.naturalWidth) done(); else img.onload = done;
  });
}
