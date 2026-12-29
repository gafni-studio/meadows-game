import Phaser from 'phaser';
import { ART, NAME_K, ZOOM } from '../../view';
import { AreaDef } from '../../data/db';
import { DB } from '../../data/db';
import { AREAS } from '../../world/areas';
import { SPRITES } from '../../art/sprites';
import { TILE } from '../../data/assumptions';
import { groundAt } from '../../world/surface';
import { kitParallax, kitTerrain, kitClimbs, kitPortalKey } from './kit';
import { kitProps } from './kitProps';
import { placeChapel } from './chapel';
import { placeWindcrest } from './windcrest';
import { textBox } from './labels';
import { lockedGate } from './lockedGate';
import type { WorldScene } from '../WorldScene';

export const GROUND_H = 64;

/** Sky, parallax, ground, decor, one-way platforms, chest, practice post and portals (moved out of WorldScene). */
export function buildTerrain(scene: WorldScene, W: number, area: AreaDef | undefined): { platforms: Phaser.Physics.Arcade.StaticGroup; groundY: number } {
  const geo = scene.geo;
  const H = scene.physics.world.bounds.height;
  // v0.3.0: tall areas scroll vertically. Parallax layers are placed so they look as before when the camera
  // rests on the base ground (camera y = H - view height).
  // v0.5.6: every area is drawn from a painted tile kit (kit.ts); collision below is invisible.
  const kitId = geo.kit;
  kitParallax(scene, kitId, W, H);

  // Ground: one static body.
  // v0.5.86: collision only. A fill of alpha 0 is still drawn (0.2-0.3 screens of blending per frame); hidden, it is not.
  scene.ground = scene.add.rectangle(W / 2, scene.groundY + GROUND_H / 2 + 4, W, GROUND_H, 0, 0).setVisible(false);
  scene.physics.add.existing(scene.ground, true);
  const groundY = scene.groundY + 4; // feet stand slightly into the grass row
  const yOf = (tiles: number) => groundY - tiles * TILE;

  // v0.3.0 solid terrain steps (hills, banks, the cave floor). Collide on every side.
  const blocks = scene.physics.add.staticGroup();
  for (const b of geo.blocks ?? []) {
    const x = b.x * TILE, w = b.w * TILE, h = b.h * TILE, y = groundY - h;
    blocks.add(scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0, 0).setVisible(false));
  }
  scene.blockGroup = blocks;

  if (geo.practicePost != null) scene.postX = geo.practicePost * TILE; // before kitProps, which draws the post
  kitTerrain(scene, kitId, W, H, groundY);
  kitProps(scene, kitId, groundY);
  placeChapel(scene, groundY); // v0.5.78: Alder Chapel only
  placeWindcrest(scene, groundY); // v0.5.104: Windcrest Ruins only

  // One-way platforms (jump up through them, land on top; down + jump drops through).
  const platforms = scene.physics.add.staticGroup();
  const pk = geo.ground === 'moss' ? 'tile.branch' : 'tile.platform';
  const ps = SPRITES[pk];
  for (const p of geo.platforms) {
    // The painted ledge is drawn by kit.ts; this invisible rectangle is the one-way body (its size is the collision box).
    // v0.5.77: was a hidden TileSprite, each with its own canvas texture on the GPU (38 in Whisperwood) for nothing.
    platforms.add(scene.add.rectangle(p.x * TILE, scene.groundY - p.y * TILE, p.w * TILE, ps.h).setOrigin(0, 0).setVisible(false));
  }
  scene.platformGroup = platforms;

  // Climbs (v0.5.81: `kind` is gameplay only; kitClimbs draws every one as a rope, vine or chain, never a ladder).
  scene.climbs = (geo.climbs ?? []).map((c) => ({ x: c.x * TILE, top: yOf(c.y1), bottom: yOf(c.y0), kind: c.kind }));
  kitClimbs(scene, kitId);

  // Storage chest (town).
  if (geo.chest !== undefined) {
    scene.chestX = geo.chest * TILE;
    // v0.4.4: chibi chest at native kit scale (like kitProps); open/closed share one canvas and anchor.
    scene.chestImg = scene.add.image(scene.chestX, groundY + 4, 'deco.chest').setOrigin(0.5, 1).setScale(ART).setDepth(1.6);
    scene.worldLabels.push(scene.add.text(scene.chestX, groundY - 110 * ART - 22, 'Storage', { fontFamily: 'monospace', fontSize: '11px', color: '#fff6c2', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(4));
  }
  if (geo.practicePost != null) {
    scene.postX = geo.practicePost * TILE;
    scene.worldLabels.push(scene.add.text(scene.postX, groundY - (198 * ART + 6), 'Practice Post', { fontFamily: 'monospace', fontSize: '11px', color: '#fff6c2', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(4));
  }

  // Portals (v0.3.0: may stand on a ledge, `y` tiles up).
  for (const p of geo.portals) {
    const target = area?.links?.[p.dir];
    const implemented = target && AREAS[target];
    const py = yOf(p.y ?? groundAt(geo, p.x));
    // v0.5.37: a painted gate (Solhaven's) frames the portal; the ring glows in its doorway and the exit label rides above the arch
    const frame = p.frame ? scene.add.image(p.x * TILE, py + 6, `decor.solhaven_${p.frame.replace('solhaven_', '')}`).setOrigin(0.5, 1).setScale(ART).setDepth(2.4) : undefined;
    const img = scene.add.image(p.x * TILE, py + 2, kitPortalKey(kitId, geo.ambient === 'cave')).setOrigin(0.5, 1).setScale(ART).setDepth(2.5).setAlpha(implemented ? 1 : 0.45); // glow base sits in the grass
    if (implemented) scene.tweens.add({ targets: img, alpha: 0.75, yoyo: true, repeat: -1, duration: 900 });
    const tname = target ? DB.areas[target]?.name ?? target : '—';
    // v0.5.9: just above the portal's top (a small gap), not up in the sky; clamped inside the world so edge portals keep the whole name
    const plabel = scene.add.text(p.x * TILE, py + 2 - (frame ? frame.displayHeight + 4 : img.displayHeight) - 4, implemented ? `→ ${tname}` : `${tname}\n(later)`, {
      fontFamily: 'monospace', fontSize: '12px', color: '#fff', stroke: '#000', strokeThickness: 3, align: 'center',
    }).setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(3).setData('ax', p.x * TILE);
    const pbx = textBox(plabel);
    plabel.x += Math.max(8 - pbx.x, 0) - Math.max(pbx.right - (W - 8), 0); // v0.5.10: 8 px margin
    scene.worldLabels.push(plabel);
    if (frame && target === 'solhaven') lockedGate(scene, frame, img, plabel, `→ ${tname}`); // v0.5.53: barred and padlocked below Lv 10, no ring
    const arriveY = p.arriveY != null ? p.arriveY : undefined;
    scene.portals.push({ x: p.x * TILE, y: py, dir: p.dir, arriveX: p.arriveX * TILE, arriveY, target: implemented ? target : undefined });
  }
  return { platforms, groundY };
}
