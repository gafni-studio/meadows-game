import Phaser from 'phaser';
import { ZOOM } from '../../view';
import { textBox } from './labels';

/**
 * v0.5.9: the dark rounded tag behind the interaction prompt ("E  talk to Orion"), plus a key-cap behind the leading "E".
 * v0.5.95 (issue #272): moved out of WorldScene and baked. It was a Graphics cleared and redrawn every frame the prompt showed,
 * and Phaser's WebGL renderer re-triangulates every rounded rect of a Graphics each frame (earcut + line quads): about 0.5 MB of
 * garbage per frame while the Hero stood next to an NPC, arch, chest or portal, which in Solhaven is most of the time. Now each
 * tag size is drawn once into a small texture (at ZOOM resolution, so it stays crisp) and the tag is a plain image.
 */
const PX = 4, PY = 2.5, M = 1; // padding round the text, margin for the stroke (world units)
const MAX_KEEP = 24;
const made: string[] = []; // baked tag textures, oldest first

/** The tag image (depth 29, under the prompt text at 30). */
export const makePromptTag = (scene: Phaser.Scene): Phaser.GameObjects.Image =>
  scene.add.image(0, 0, '__WHITE').setOrigin(0, 0).setScale(1 / ZOOM).setDepth(29).setVisible(false);

/** Show / hide the tag behind `prompt` (only bakes when the size or key-cap changes). */
export function placePromptTag(tag: Phaser.GameObjects.Image, prompt: Phaser.GameObjects.Text, show: boolean, keyed: boolean): void {
  if (!show) { if (tag.visible) tag.setVisible(false); return; }
  const b = textBox(prompt), k = prompt.scaleX * ZOOM, pad = (prompt.style.strokeThickness / 2) * k;
  const cw = keyed ? (b.width - pad * 2) / prompt.text.length : 0;
  const r = (v: number) => Math.round(v * 20) / 20;
  const key = `prompt.tag:${r(b.width)}x${r(b.height)}:${keyed ? `${r(cw)}:${r(pad)}` : '-'}`;
  if (!tag.scene.textures.exists(key)) bake(tag.scene, key, b.width, b.height, cw, pad, keyed, tag.texture.key);
  if (tag.texture.key !== key) tag.setTexture(key).setOrigin(0, 0);
  tag.setPosition(b.x - PX - M, b.y - PY - M);
  if (!tag.visible) tag.setVisible(true);
}

function bake(scene: Phaser.Scene, key: string, bw: number, bh: number, cw: number, pad: number, keyed: boolean, inUse: string): void {
  const Z = ZOOM, w = bw + PX * 2, h = bh + PY * 2;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const o = M * Z; // everything below in texture px (world units x ZOOM)
  g.fillStyle(0x2b1a0e, 0.88).fillRoundedRect(o, o, w * Z, h * Z, 4 * Z);
  g.lineStyle(0.8 * Z, 0xd9b36a, 0.9).strokeRoundedRect(o, o, w * Z, h * Z, 4 * Z);
  if (keyed) {
    // the canvas holds the glyphs inset by half the stroke; the key-cap wraps the first monospace cell ("E") exactly
    const x = o + (PX + pad - 0.5) * Z, y = o + (PY + pad * 0.6) * Z, kw = (cw + 1) * Z, kh = (bh - pad * 1.2) * Z;
    g.fillStyle(0x6b4524, 1).fillRoundedRect(x, y, kw, kh, 2.5 * Z);
    g.lineStyle(0.7 * Z, 0xfff6c2, 0.9).strokeRoundedRect(x, y, kw, kh, 2.5 * Z);
  }
  g.generateTexture(key, Math.ceil((w + M * 2) * Z), Math.ceil((h + M * 2) * Z));
  g.destroy();
  made.push(key);
  // a few NPC names make a few sizes; keep the newest, never the one on screen
  while (made.length > MAX_KEEP) {
    const i = made.findIndex((k) => k !== inUse && k !== key);
    if (i < 0) break;
    const [old] = made.splice(i, 1);
    if (scene.textures.exists(old)) scene.textures.remove(old);
  }
}
