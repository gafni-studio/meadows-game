import { Game } from '../../systems/GameState';
import { SCREEN_H, ZOOM } from '../../view';
import type { WorldScene } from '../WorldScene';

/**
 * #263 (v0.5.91): the camera never moves for a conversation (the #211 lift pushed the map down and showed ground below it).
 * Instead the dialogue box moves: it sits at the bottom of the screen unless it would cover the speaker or the Hero
 * (Kestrel and Torin on Solhaven's base ground, #211), and then it opens high on the screen (`#p-dialog.dlg-high`).
 * The choice is made when a conversation opens and kept until it closes, so the box never jumps between pages.
 */
const BOTTOM = 34; // stage px, #p-dialog's bottom in ui.css
const TOP = 104; // stage px, top of .dlg-high (room for the portrait that pokes 78 px above the box)
const MARGIN = 10; // stage px between the feet and the box
const TALL = 56; // world units: a standing Hero / NPC, feet to head

let placed = false;

/** World y to stage px (the camera zooms about the screen centre; #ui is the same 1920x1080 stage). */
function toScreen(scene: WorldScene, y: number): number {
  const cam = scene.cameras.main;
  return (y - cam.worldView.y) * ZOOM;
}

/** How many stage px of the speaker / Hero span [feet - TALL, feet] a box from `top` to `bottom` would cover. */
function overlap(spans: [number, number][], top: number, bottom: number): number {
  return spans.reduce((s, [a, b]) => s + Math.max(0, Math.min(b, bottom) - Math.max(a, top)), 0);
}

export function updateTalkFrame(scene: WorldScene): void {
  if (!Game.talking) { if (placed) { placed = false; document.getElementById('p-dialog')?.classList.remove('dlg-high'); } return; }
  if (placed) return;
  const el = document.getElementById('p-dialog');
  if (!el || !el.offsetHeight) return;
  placed = true;
  const h = el.offsetHeight;
  const feet = [scene.player.y];
  const npc = scene.npcs.find((n) => Math.abs(n.x - scene.player.x) < 40); // the one the Hero is talking to (WorldScene.nearNpc)
  if (npc) feet.push(scene.groundY + 4 - npc.lift);
  const spans = feet.map((f): [number, number] => [toScreen(scene, f - TALL), toScreen(scene, f) + MARGIN]);
  const low = overlap(spans, SCREEN_H - BOTTOM - h, SCREEN_H - BOTTOM);
  const high = overlap(spans, TOP, TOP + h);
  el.classList.toggle('dlg-high', low > 0 && high < low);
}
