import { textBox } from './labels';
import { fitSlot } from '../../art/SpriteFactory';
import { Puppet } from '../../anim/Puppet';
import { NPC_RIGS } from '../../anim/clipMap';
import { rigReady } from '../../anim/assets';
import { TILE } from '../../data/assumptions';
import { Game } from '../../systems/GameState';
import * as Q from '../../systems/Quests';
import { zoneBounds, groundAt } from '../../world/surface';
import { NAME_K, ZOOM } from '../../view';
import type { WorldScene } from '../WorldScene';
import type { AreaGeometry } from '../../world/areas';
import { npcHere } from '../../systems/windcrest';

/** NPC sprites, names and quest markers (moved out of WorldScene). */
export function buildNpcs(scene: WorldScene, groundY: number): void {
  for (const n of scene.geo.npcs) if (npcHere(Game.player, scene.areaId, n.id)) buildNpc(scene, n, groundY); // v0.5.104: Keeper Tomas moves
}

/** One NPC (v0.5.104: also called later, when Keeper Tomas arrives at the Watchman's Shelter). */
export function buildNpc(scene: WorldScene, n: AreaGeometry['npcs'][number], groundY: number): void {
  const W = scene.geo.widthTiles * TILE;
  {
    // v0.4.0: town NPCs with a rig are drawn by it (idle, blink, talk); the rest keep their sprite.
    const spec = NPC_RIGS[n.id];
    const flip = n.face ? n.face === 'west' : n.x * TILE > W / 2; // rigs are drawn facing east; flipped = facing west
    // v0.5.6: stand on the surface under x (the Whisperwood camp floor is a raised block), not the base ground.
    const lift = groundAt(scene.geo, n.x) * TILE;
    const gy = groundY - lift;
    let puppet: Puppet | undefined, h: number;
    if (spec && rigReady(scene, n.id)) {
      puppet = new Puppet(scene, n.id, spec.height, 4);
      puppet.flip = flip;
      puppet.play(spec.clips.stand);
      h = puppet.height;
    } else {
      const img = fitSlot(scene, scene.add.image(n.x * TILE, gy, `npc.${n.id}`).setOrigin(0.5, 1).setDepth(4), `npc.${n.id}`);
      if (flip) img.setFlipX(true);
      h = img.displayHeight;
    }
    const label = scene.add.text(n.x * TILE, gy - h - 4, n.name, { fontFamily: 'monospace', fontSize: '11px', color: '#fff6c2', stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(4);
    scene.worldLabels.push(label);
    // v0.2.6: a gold ! (quest available) or ? (turn-in ready) bobs above the name.
    const marker = scene.add.text(n.x * TILE, 0, '!', { fontFamily: 'monospace', fontSize: '26px', color: '#ffd23a', stroke: '#3a2400', strokeThickness: 5, fontStyle: 'bold' })
      .setOrigin(0.5, 1).setDepth(6).setVisible(false);
    marker.setScale(0.55 / ZOOM); // v0.5.21: divide by ZOOM like the name (0.42 alone drew ~35 world units tall)
    // v0.5.19: in-world text draws ZOOM x its display size from the pivot (see textBox), so place by the real drawn boxes:
    // the marker's drawn bottom (y + (ZOOM - 1) * displayHeight) sits 2 units above the name's drawn top.
    marker.y = textBox(label).y - 2 - (ZOOM - 1) * marker.displayHeight;
    marker.setData('y0', marker.y); // v0.5.9: resting y, so the E prompt can ride above the whole bob
    scene.tweens.add({ targets: marker, y: marker.y - 6, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.npcs.push({ x: n.x * TILE, lift, id: n.id, role: n.role, name: n.name, marker, puppet, clips: spec?.clips ?? { stand: 'idle' } });
  }
}

/** Quest markers above NPCs; hidden while any window (including the conversation) is open. */
export function updateMarkers(scene: WorldScene, time: number): void {
  if (!scene.npcs.length || time - scene.lastMarkerAt < 120) return;
  scene.lastMarkerAt = time;
  for (const n of scene.npcs) {
    if (!n.marker) continue;
    const m = Game.menuOpen ? null : Q.markerFor(Game.player, n.id);
    if (!m) { n.marker.setVisible(false); continue; }
    // v0.5.21d: setText re-rasterises the canvas and re-uploads the texture, so only when the glyph changed
    if (n.marker.text !== m) n.marker.setText(m).setColor(m === '!' ? '#ffd23a' : '#fff4b8');
    n.marker.setVisible(true);
  }
}

/** Spawn a named quest foe only while its kill-step is active and it is not already here. */
export function ensureNamed(scene: WorldScene): void {
  for (const n of scene.geo.namedSpawns ?? []) {
    if (scene.monsters.some((m) => m.def.id === n.id && m.alive)) continue;
    if (Q.shouldSpawn(Game.player, n.id)) {
      // v0.3.0: a named foe may live on a ledge (Cinderback on the cave gallery); it patrols only that ledge.
      const b = zoneBounds(scene.geo, { x: [n.x - 8, n.x + 8], y: n.y });
      scene.spawnMonster(n.id, n.x * TILE, [b.x0 * TILE, b.x1 * TILE], { y: n.y, ledge: b.ledge });
      if (n.id === 'bank_cracker') Game.toast('Bank-Cracker claws out of the bank.', 'rare');
      if (n.id === 'cinderback') Game.toast('Cinderback claws out of the bank.', 'rare');
      if (n.id === 'wool_shoulder') Game.toast('Wool-Shoulder shoulders out of the flock.', 'rare');
    }
  }
}
