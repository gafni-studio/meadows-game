import Phaser from 'phaser';

/**
 * v0.5.60: floating combat numbers drawn from ONE pre-baked bitmap font (white fill + black outline on a single
 * canvas texture, uploaded once). Colour is a tint, size is scale, so a hit changes text/tint only: no canvas redraw,
 * no GPU texture upload (the old pooled Phaser.Text re-rendered and re-uploaded a 3.2x-resolution canvas per hit).
 */
const KEY = 'hitfont';
const CHARS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';
const CW = 30, CH = 52, PER_ROW = 16, BAKE_PX = 40;
/** Glyphs are baked at BAKE_PX; sizes in world units scale from it. */
export const HIT_BASE = BAKE_PX;

export function ensureHitFont(scene: Phaser.Scene) {
  if (scene.cache.bitmapFont.exists(KEY)) return;
  if (!scene.textures.exists(KEY)) {
    const rows = Math.ceil(CHARS.length / PER_ROW);
    const tex = scene.textures.createCanvas(KEY, CW * PER_ROW, CH * rows)!;
    const g = tex.getContext();
    g.font = `bold ${BAKE_PX}px monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#000'; g.fillStyle = '#fff';
    for (let i = 0; i < CHARS.length; i++) {
      const x = (i % PER_ROW) * CW + CW / 2, y = Math.floor(i / PER_ROW) * CH + CH / 2;
      g.strokeText(CHARS[i], x, y); g.fillText(CHARS[i], x, y);
    }
    tex.refresh();
  }
  const entry = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: KEY, width: CW, height: CH, chars: CHARS, charsPerRow: PER_ROW,
    'offset.x': 0, 'offset.y': 0, 'spacing.x': 0, 'spacing.y': 0, lineSpacing: 0,
  });
  // Parse returns the full cache entry ({ data, texture, frame }); its `size` must be the baked em so setFontSize(n) renders n world units
  const e = entry as unknown as { data: { size: number } };
  e.data.size = BAKE_PX;
  scene.cache.bitmapFont.add(KEY, e as never);
}

export function makeHitText(scene: Phaser.Scene) {
  ensureHitFont(scene);
  return scene.add.bitmapText(0, 0, KEY, '', HIT_BASE).setOrigin(0.5).setDepth(40).setVisible(false);
}

/** Tint from a '#rrggbb' string. */
export const tintOf = (color: string) => parseInt(color.slice(1), 16);
