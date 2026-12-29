import Phaser from 'phaser';

/**
 * v0.5.76: in-world text that never changes (mob names, the windup '!', the regen '+', 'squee!') as shared textures.
 * Every Phaser.Text owns a canvas and a GPU texture and breaks the sprite batch; Whisperwood had 20+ identical
 * "Lv5 Wisp" canvases, and the '+' / 'squee!' made a new canvas plus a texture upload mid-combat. Each distinct
 * text + style is now drawn once, by a real Text (so font, edge and the main.ts resolution rules are exactly the same),
 * copied to a texture, and shown as plain Images that batch with the rest of the world.
 *
 * The Image is placed exactly where the Text drew itself: same frame, same scale, and the Text's display origin
 * (main.ts draws Text quads from the *nominal* origin, see labels.ts `textBox`).
 */
const sizes = new Map<string, { w: number; h: number; sx: number; sy: number }>();

export function cachedText(scene: Phaser.Scene, x: number, y: number, str: string, style: Phaser.Types.GameObjects.Text.TextStyle, ox = 0, oy = 0): Phaser.GameObjects.Image {
  const key = `txt:${str}\u0001${JSON.stringify(style)}`;
  let sz = sizes.get(key);
  if (!sz || !scene.textures.exists(key)) {
    const t = scene.add.text(0, 0, str, { ...style }); // the factory patch in main.ts mutates the style it is given
    const c = document.createElement('canvas');
    c.width = t.canvas.width; c.height = t.canvas.height;
    c.getContext('2d')?.drawImage(t.canvas, 0, 0);
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.addCanvas(key, c);
    sz = { w: t.width, h: t.height, sx: t.scaleX, sy: t.scaleY };
    sizes.set(key, sz);
    t.destroy();
  }
  return scene.add.image(x, y, key).setScale(sz.sx, sz.sy).setDisplayOrigin(ox * sz.w, oy * sz.h);
}
