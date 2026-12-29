import Phaser from 'phaser';
import { ART, OFFX, OFFY, VIEW_W, restScrollY } from '../../view';
import { Game } from '../../systems/GameState';
import { BEACON_VIEW_AREAS, beaconLit } from '../../systems/windcrest';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.104: once the Windcrest Beacon burns, its broken tower and fire show far off behind the hills of Pilgrim's Road and
 * Cairn Ridge. The tower rides the near-hill layer (same scroll factor, one depth behind it) at a dip in that picture's
 * skyline, so the hills always hide its foot; it sits in the east part of the view when the Hero nears the area's east end.
 */
const DIR = 'art/windcrest/';
export const DISTANT_FIRE = { w: 36, h: 52, n: 6, seat: 22 };
/** Per near-hill picture (texture key): low, even stretches of its skyline as [column, top row] (art px of the full 1080-row
 *  picture, measured from it). v0.5.104: keyed by the picture actually drawn, not the area, so a kit change cannot leave the
 *  tower floating or sunk (since v0.5.102 Cairn Ridge draws Solhaven's near hills like Pilgrim's Road). */
const SPOTS: Record<string, [number, number][]> = {
  'solhaven.near': [[20, 692], [90, 686], [300, 635], [1420, 584], [1560, 613], [1760, 653]], // solhaven_kit/near.png
};
const NEAR_SF = 0.45, NEAR_DEPTH = -10, PIC_W = 1920;
/** Screen share (0 left, 1 right) where the tower stands when the camera rests at the area's east end. */
const AT = 0.72;

export function preloadDistantBeacon(scene: Phaser.Scene, areaId: string): void {
  if (!BEACON_VIEW_AREAS.includes(areaId) || !Game.player || !beaconLit(Game.player)) return;
  if (!scene.textures.exists('wc.distant_tower')) scene.load.image('wc.distant_tower', `${DIR}distant_tower.png`);
  if (!scene.textures.exists('wc.distant_fire_strip')) scene.load.spritesheet('wc.distant_fire_strip', `${DIR}distant_fire_strip.png`, { frameWidth: DISTANT_FIRE.w, frameHeight: DISTANT_FIRE.h });
}

/** Called from kitParallax (after the hills): nothing unless this area sees Windcrest and the beacon burns. */
export function distantBeacon(scene: WorldScene, nearKey: string, W: number, H: number): void {
  const spots = SPOTS[nearKey];
  if (!spots || !BEACON_VIEW_AREAS.includes(scene.areaId) || !Game.player || !beaconLit(Game.player) || !scene.textures.exists('wc.distant_tower')) return;
  const iw = PIC_W * ART;
  const left = (W - VIEW_W - OFFX) * NEAR_SF + OFFX; // layer x at the screen's left edge, camera at the east end
  // the picture repeats every view width, so each stretch has one fixed screen share there: take the one nearest AT
  const share = (col: number) => { const v = ((col * ART - left) / iw) % 1; return v < 0 ? v + 1 : v; };
  const [col, sky] = spots.reduce((a, b) => (Math.abs(share(b[0]) - AT) < Math.abs(share(a[0]) - AT) ? b : a));
  const x = left + share(col) * iw;
  const base = restScrollY(H) * NEAR_SF + OFFY + (sky + 16) * ART; // 16 art px under the skyline: the hills hide the foot
  const tower = scene.add.image(x, base, 'wc.distant_tower').setOrigin(0.5, 1).setScale(ART).setScrollFactor(NEAR_SF, NEAR_SF).setDepth(NEAR_DEPTH - 0.5);
  if (!scene.textures.exists('wc.distant_fire_strip')) return;
  const key = 'wc.distant_fire';
  if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers('wc.distant_fire_strip', { start: 0, end: DISTANT_FIRE.n - 1 }), frameRate: 10, repeat: -1 });
  const seat = tower.y - tower.displayHeight + DISTANT_FIRE.seat * ART;
  scene.add.sprite(x, seat, 'wc.distant_fire_strip', 0).setOrigin(0.5, 1).setScale(ART).setScrollFactor(NEAR_SF, NEAR_SF).setDepth(NEAR_DEPTH - 0.49).play(key);
}
