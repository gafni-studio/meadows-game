import Phaser from 'phaser';

/**
 * v0.5.60: every mob's HP bar is drawn by ONE shared Graphics per scene (it was one Graphics per mob: each visible one
 * interrupted the WebGL sprite batch twice, and Whisperwood has 21 mobs plus their puppets). Mobs only post a rect;
 * the shared Graphics is redrawn once, in `postupdate`, and only if some rect changed.
 */
type Rect = { x: number; y: number; w: number; frac: number };
interface Bars { g: Phaser.GameObjects.Graphics; rects: Map<object, Rect>; dirty: boolean }
const BARS = new WeakMap<Phaser.Scene, Bars>();

function barsOf(scene: Phaser.Scene): Bars {
  let b = BARS.get(scene);
  if (b && b.g.scene) return b;
  const bars: Bars = { g: scene.add.graphics().setDepth(20), rects: new Map(), dirty: false };
  const flush = () => {
    if (!bars.dirty || !bars.g.scene) return;
    bars.dirty = false;
    const g = bars.g.clear();
    for (const r of bars.rects.values()) {
      g.fillStyle(0x000000, 0.7).fillRect(r.x - r.w / 2, r.y, r.w, 5);
      g.fillStyle(0xe04040, 1).fillRect(r.x - r.w / 2 + 1, r.y + 1, (r.w - 2) * r.frac, 3);
    }
  };
  scene.events.on('postupdate', flush);
  scene.events.once('shutdown', () => { scene.events.off('postupdate', flush); BARS.delete(scene); });
  BARS.set(scene, bars);
  return bars;
}

/** Post (or, with null, remove) a mob's bar. `y` is the bar's top edge. */
export function setMobBar(scene: Phaser.Scene, owner: object, rect: Rect | null): void {
  if (!scene) return;
  if (!rect && !BARS.get(scene)?.g.scene) return; // removing: never create the Graphics just for that
  const b = barsOf(scene);
  if (rect) { b.rects.set(owner, rect); b.dirty = true; } else if (b.rects.delete(owner)) b.dirty = true;
}
