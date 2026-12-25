// v0.4.0: every rig (rigs/<id>/), its atlas picture and its clips (animations/<id>.json), bundled by Vite.
// Whatever Oded saves in the Studio (animations/*.json) is picked up on the next build, no code change.
import Phaser from 'phaser';
import type { RigDef } from './rig';
import type { AnimFile, Clip } from './clip';
import { perfEvent } from '../systems/Perf';

const rigs = import.meta.glob('../../rigs/*/rig.json', { eager: true, import: 'default' }) as Record<string, RigDef>;
const atlasUrls = import.meta.glob('../../rigs/*/atlas.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const frameUrls = import.meta.glob('../../rigs/*/atlas.json', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const frameData = import.meta.glob('../../rigs/*/atlas.json', { eager: true, import: 'default' }) as Record<string, { frames: Record<string, { pivot: { x: number; y: number } }> }>;
const anims = import.meta.glob('../../animations/*.json', { eager: true, import: 'default' }) as Record<string, AnimFile>;

const idOf = (path: string) => path.split('/').slice(-2)[0];
const byId = <T>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).map(([p, v]) => [idOf(p), v])) as Record<string, T>;
const RIG = byId(rigs), ATLAS = byId(atlasUrls), FRAMES = byId(frameUrls), PIVOTS = byId(frameData);
const CLIPS = Object.fromEntries(Object.entries(anims).map(([p, f]) => [p.split('/').pop()!.replace('.json', ''), f.clips]));

export const rigKey = (id: string) => `rig.${id}`;
/** The rig exists in the bundle (its picture may not be loaded yet: see `rigReady`). */
export const hasRig = (id: string) => !!RIG[id];
/** v0.4.3: the rig's atlas picture is in the texture cache, so a Puppet can be built from it. */
export const rigReady = (scene: Phaser.Scene, id: string) => !!RIG[id] && scene.textures.exists(rigKey(id));
export const rigDef = (id: string): RigDef => RIG[id];
export const clipsOf = (id: string): Record<string, Clip> => CLIPS[id] ?? {};
export const pivotOf = (id: string, frame: string): { x: number; y: number } => PIVOTS[id]?.frames[frame]?.pivot ?? { x: 0.5, y: 0.5 };

/**
 * v0.4.3: rigs are heavy (~9 MB of atlases), so they load on demand. The World scene queues what its area
 * needs in `preload`; `ensureRigs` loads more later (neighbouring areas, the F2 spawner and clip viewer).
 */
/** Queue rigs on the scene's loader (call from `preload`, or before `load.start()`). Returns how many were queued. */
export function queueRigs(scene: Phaser.Scene, ids: Iterable<string>): number {
  let n = 0;
  for (const id of ids) {
    if (!RIG[id] || scene.textures.exists(rigKey(id))) continue;
    scene.load.atlas(rigKey(id), ATLAS[id], FRAMES[id]);
    n++;
  }
  return n;
}

let chain: Promise<void> = Promise.resolve();
/** Load rigs while the scene runs; resolves when their textures exist. Loads are serialised (one loader). */
export function ensureRigs(scene: Phaser.Scene, ids: Iterable<string>): Promise<void> {
  const want = [...new Set(ids)].filter((id) => RIG[id] && !scene.textures.exists(rigKey(id)));
  if (!want.length) return Promise.resolve();
  chain = chain.then(() => new Promise<void>((done) => {
    const todo = want.filter((id) => !scene.textures.exists(rigKey(id)));
    if (!scene.sys?.isActive() || !todo.length) { done(); return; }
    perfEvent(`rig-load:${todo.join(',')}`);
    for (const id of todo) scene.load.atlas(rigKey(id), ATLAS[id], FRAMES[id]);
    // a scene restart mid-load must not leave the chain waiting for ever
    const fin = () => { scene.load.off('complete', fin); scene.events.off('shutdown', fin); done(); };
    scene.load.once('complete', fin);
    scene.events.once('shutdown', fin);
    scene.load.start();
  }));
  return chain;
}
