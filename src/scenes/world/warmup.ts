import type Phaser from 'phaser';
import { DB } from '../../data/db';
import { AREAS } from '../../world/areas';
import { portalNeighbors } from '../../world/neighbors';
import { kitBackdropKeys } from './kit';
import { warmBackdrop, warmImage, trimmedFrame } from './backdrops';
import { solhavenDecor } from './kitProps';
import { warmText } from './textCache';
import { mobLabel, ALERT_STYLE } from '../../entities/Monster';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.86 (issue #229): what the next zone needs, prepared while this one is played, so a portal step is a short black fade and
 * no stall. Moved out of WorldScene.
 *
 * Neighbours are the areas behind this area's own portals and hidden entrances (was: the two nearest ids in a fixed list, which
 * missed e.g. Whisperwood Camp from the Veil Glade). Warming starts shortly after entry (was: after 8 s plus 6 s standing still)
 * and does one small job at a time, a quarter second apart, and nothing while fighting: one mob name label, or a backdrop picture
 * decoded off the main thread and then uploaded (only while the Hero stands still, so even a slow upload never lands mid-move).
 * A backdrop that is not warm in time loads behind the entry fade, as before. v0.5.91: Solhaven / pilgrim decor too.
 */

/** Backdrop picture keys of an area's kit. */
export const areaBackdrops = (id: string): string[] => (AREAS[id] ? kitBackdropKeys(AREAS[id].kit, AREAS[id].ambient === 'cave') : []);

/** Mob ids that can appear in an area (spawns and named foes). */
const mobsOf = (id: string): string[] => [...Object.keys(DB.areas[id]?.spawns ?? {}), ...(AREAS[id]?.namedSpawns ?? []).map((n) => n.id)];

const START_MS = 1500, STEP_MS = 250, COMBAT_MS = 3000, STILL_MS = 600;

/** Start warming the neighbours of `scene`'s area once it is revealed (`ready()`); stops with the scene. */
export function warmNeighbors(scene: WorldScene, ready: () => boolean): void {
  const near = portalNeighbors(scene.areaId);
  type Job = { heavy: boolean; run: () => Promise<unknown> | void };
  const jobs: Job[] = [];
  for (const a of near) for (const m of mobsOf(a)) { const def = DB.monsters[m]; if (def) jobs.push({ heavy: false, run: () => { warmText(scene, ...mobLabel(def)); } }); }
  jobs.push({ heavy: false, run: () => { warmText(scene, '!', ALERT_STYLE); } });
  for (const k of new Set(near.flatMap(areaBackdrops))) {
    jobs.push({ heavy: true, run: async () => { if (await warmBackdrop(scene, k) && /\.(far|near)$/.test(k)) trimmedFrame(scene, k); } });
  }
  // v0.5.91 (issue #266): Solhaven / pilgrim decor (10 Mpx on a cold Solhaven entry) is warmed the same way
  for (const [k, f] of new Map(near.flatMap((a) => solhavenDecor(a)))) jobs.push({ heavy: true, run: () => warmImage(scene, k, f) });
  let busy = false, stillSince = scene.time.now;
  const t0 = scene.time.now;
  const tick = () => {
    const now = scene.time.now;
    const body = scene.player?.body as Phaser.Physics.Arcade.Body | undefined;
    if (!body || Math.abs(body.velocity.x) > 8 || Math.abs(body.velocity.y) > 8 || scene.climbing) stillSince = now;
    if (busy || !scene.sys?.isActive() || !ready() || now - t0 < START_MS || now - scene.lastCombatAt < COMBAT_MS) return;
    if (!jobs.length) { timer.remove(false); return; }
    if (jobs[0].heavy && now - stillSince < STILL_MS) return;
    const r = jobs.shift()!.run();
    if (r) { busy = true; void r.finally(() => { busy = false; }); }
  };
  const timer = scene.time.addEvent({ delay: STEP_MS, loop: true, callback: tick });
}

/** Areas whose backdrops stay on the GPU while in `id`: itself and its portal neighbours. */
export const keepBackdrops = (id: string): string[] => [id, ...portalNeighbors(id)].flatMap(areaBackdrops);
