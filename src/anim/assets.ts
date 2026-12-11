// v0.4.0: every rig (rigs/<id>/), its atlas picture and its clips (animations/<id>.json), bundled by Vite.
// Whatever Oded saves in the Studio (animations/*.json) is picked up on the next build, no code change.
import Phaser from 'phaser';
import type { RigDef } from './rig';
import type { AnimFile, Clip } from './clip';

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
export const hasRig = (id: string) => !!RIG[id];
export const rigDef = (id: string): RigDef => RIG[id];
export const clipsOf = (id: string): Record<string, Clip> => CLIPS[id] ?? {};
export const pivotOf = (id: string, frame: string): { x: number; y: number } => PIVOTS[id]?.frames[frame]?.pivot ?? { x: 0.5, y: 0.5 };

export function preloadRigs(scene: Phaser.Scene): void {
  for (const id of Object.keys(RIG)) scene.load.atlas(rigKey(id), ATLAS[id], FRAMES[id]);
}
