import Phaser from 'phaser';

/**
 * v0.5.81: iron chains for the shrine and ruin climbs. There is no painted chain piece, and a grey tint over the tan rope
 * (v0.5.54) still read as a rope, so the links are drawn here once per game into two small textures, in kit px like the
 * painted pieces (the caller scales them by S): `chain.mid` tiles straight down, `chain.top` is the anchor ring on the lip.
 */
export const CHAIN_MID = 'chain.mid';
export const CHAIN_TOP = 'chain.top';
/** kit px: tile width, one face-on + one edge-on link per tile, anchor ring size */
export const CHAIN_W = 32, CHAIN_PERIOD = 40, CHAIN_TOP_W = 48, CHAIN_TOP_H = 40;

const OUTLINE = 0x24282e, IRON = 0x737c88, LIGHT = 0xc4ccd6, SHADE = 0x4b525c;

/** One face-on link (an open oval) centred at (x, y). */
function ring(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  g.lineStyle(8, OUTLINE, 1).strokeEllipse(x, y, w, h);
  g.lineStyle(5, IRON, 1).strokeEllipse(x, y, w, h);
  g.lineStyle(1.5, LIGHT, 0.9).beginPath().arc(x - 1, y - 2, w / 2 - 2, Math.PI * 1.05, Math.PI * 1.55).strokePath();
}
/** One edge-on link (a narrow bar with rounded ends) centred at (x, y). */
function bar(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number): void {
  g.fillStyle(OUTLINE, 1).fillRoundedRect(x - 5, y - h / 2, 10, h, 5);
  g.fillStyle(SHADE, 1).fillRoundedRect(x - 3, y - h / 2 + 2, 6, h - 4, 3);
  g.fillStyle(LIGHT, 0.8).fillRect(x - 2, y - h / 2 + 5, 1.5, h - 10);
}

/** Make the chain textures if this game has not yet (Graphics -> texture works on both renderers). */
export function ensureChainTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(CHAIN_MID)) return;
  const g = scene.make.graphics({}, false);
  const cx = CHAIN_W / 2;
  // edge-on links first, so the face-on rims cover their ends and the two read as threaded through each other;
  // each link is drawn at y and y +/- period so the tile joins seamlessly
  for (const y of [-CHAIN_PERIOD / 2, CHAIN_PERIOD / 2, CHAIN_PERIOD * 1.5]) bar(g, cx, y, 28);
  for (const y of [0, CHAIN_PERIOD]) ring(g, cx, y, 18, 26);
  g.generateTexture(CHAIN_MID, CHAIN_W, CHAIN_PERIOD);
  g.clear();
  // anchor: a bolted plate on the lip and a heavy ring the chain hangs from
  g.fillStyle(OUTLINE, 1).fillRoundedRect(6, 2, CHAIN_TOP_W - 12, 12, 3);
  g.fillStyle(SHADE, 1).fillRoundedRect(8, 4, CHAIN_TOP_W - 16, 8, 2);
  g.fillStyle(LIGHT, 0.9).fillCircle(14, 8, 2).fillCircle(CHAIN_TOP_W - 14, 8, 2);
  ring(g, CHAIN_TOP_W / 2, 24, 24, 22);
  g.generateTexture(CHAIN_TOP, CHAIN_TOP_W, CHAIN_TOP_H);
  g.destroy();
}
