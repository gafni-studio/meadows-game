/** Proof of concept: what the server and both clients agree on. Everything here runs in Node and in the browser. */
import { AREAS } from '../src/world/areas';
import { ASSUME, MONSTER_FEEL, MONSTER_SCALE, STAGGER_RES, TILE } from '../src/data/assumptions';
import { DB, type MonsterDef } from '../src/data/db';
import { SPRITES } from '../src/art/sprites';
import { COMBAT } from '../src/systems/combatFeel';
import { VIEW_H } from '../src/view';

export const PORT = 2567;
export const ROOM = 'combat';
export const AREA = 'meadow_west';
export const GEO = AREAS[AREA];

/** Same world frame as WorldScene.create(): base ground at the bottom, feet line 4 units into the grass row. */
export const W = GEO.widthTiles * TILE;
export const H = Math.ceil(Math.max(VIEW_H, (GEO.heightTiles ?? 0) * TILE));
export const GROUND_Y = H - 64; // terrain.ts GROUND_H
export const FEET_Y = GROUND_Y + 4;
export const SPAWN_X = 86 * TILE;

/** The server simulates at 60 Hz (the mob AI's friction is written per 60 fps frame) and reports at 20 Hz. */
export const TICK_MS = 1000 / 60;
export const SNAP_MS = 50;
export const MOVE_MS = 33;
/** Mobs and the other player are drawn this far behind the newest report. */
export const INTERP_MS = 100;

/** Who stands where. Crag Rams are borrowed from Pilgrim's Road: Meadow West's own mobs are too mild to test combat. */
export const SPAWNS: { id: string; from: number; to: number; n: number }[] = [
  { id: 'sun_ram', from: 62, to: 82, n: 3 },
  { id: 'sun_ram', from: 42, to: 58, n: 2 },
  { id: 'sun_ram', from: 14, to: 36, n: 2 },
  { id: 'wool_sheep', from: 56, to: 80, n: 2 },
];

export const MOB_STATES = ['idle', 'approach', 'windup', 'recover', 'backoff', 'hop', 'pause', 'hitstun', 'return', 'dead'] as const;
export type MobState = (typeof MOB_STATES)[number];
export const isEngaged = (s: MobState) => s !== 'idle' && s !== 'return' && s !== 'dead';

export const mobSlot = (id: string) => SPRITES[`monster.${id}`] ?? SPRITES['monster.default'];
export const mobHalfW = (id: string) => mobSlot(id).w * 0.4;
export const HERO_HALF_W = SPRITES['player.warrior'].w * 0.4;

/** Hit box relative to the feet, as SpriteFactory.applyBody makes it (slots with no picture use the whole slot). */
export interface Box { hw: number; top: number; bottom: number }
export function boxOf(slotKey: string): Box {
  const s = SPRITES[slotKey];
  if (!s.file || !s.body) return { hw: s.w / 2, top: -s.h, bottom: 0 };
  const k = s.w / 16, [bw, bh, , oy] = s.body;
  return { hw: (bw * k) / 2, top: oy * k - s.h, bottom: (oy + bh) * k - s.h };
}
export const mobBox = (id: string) => boxOf(SPRITES[`monster.${id}`] ? `monster.${id}` : 'monster.default');
export const HERO_BOX = boxOf('player.warrior');

export const feelOf = (def: MonsterDef) => {
  const b = MONSTER_FEEL[def.id] ?? MONSTER_FEEL.default;
  return { ...b, acc: b.acc + def.level * MONSTER_SCALE.accPerLevel, eva: b.eva * MONSTER_SCALE.evaBaseMul + def.level * MONSTER_SCALE.evaPerLevel, staggerRes: STAGGER_RES[def.id] ?? 0 };
};
export const mobDef = (id: string): MonsterDef => DB.monsters[id];

export type Dir = 'up' | 'down' | undefined;
/**
 * Which mob a swing connects with: copied from WorldScene.resolveSwing. The server runs it on the mobs as that player saw
 * them; the client runs it on the mobs it is drawing, for the instant spark, sound and hit-stop.
 */
export function pickTarget<T extends { id: string; x: number; y: number }>(mobs: Iterable<T>, hx: number, hy: number, facing: number, dir: Dir): T | null {
  let best: T | null = null, bestD = Infinity;
  for (const m of mobs) {
    const halfW = mobHalfW(m.id), tall = mobSlot(m.id).h;
    let dx = (m.x - hx) * facing;
    if (dir === 'up') {
      const r = COMBAT.upReach;
      if (Math.abs(dx) > r.dx + halfW || m.y < hy - r.dyMax || m.y - tall > hy - r.dyMin) continue;
      dx = Math.abs(dx);
    } else if (dir === 'down') {
      const r = COMBAT.downReach;
      if (Math.abs(dx) > r.dx + halfW || m.y < hy - 20 || m.y - tall > hy + r.below) continue;
      dx = Math.abs(dx);
    } else if (dx < -18 || dx > ASSUME.meleeReach + halfW || Math.abs(m.y - hy) > 60) continue;
    if (dx < bestD) { bestD = dx; best = m; }
  }
  return best;
}

// ── messages ──
/** Client, ~30 a second. `seen` = the server time of the mobs on this screen; `ep` goes up each respawn so old moves are dropped. */
export interface MoveMsg { x: number; y: number; f: number; an: string; as: number; sp: number; ep: number; seen: number; dash?: 1 }
/** Client, on the frame the blade lands. */
export interface SwingMsg { n: number; x: number; y: number; f: number; step: number; dir?: 'up' | 'down'; seen: number; at: number; ep: number }
export type PlayerRow = [sid: string, x: number, y: number, f: number, an: string, as: number, sp: number, hp: number, maxHp: number];
export type MobRow = [uid: number, x: number, y: number, flip: 0 | 1, state: number, seq: number, hp: number, windupMs: number];
export interface SnapMsg { t: number; p: PlayerRow[]; m: MobRow[] }
/** The server's answer to a swing. `uid` 0 = nothing there. */
export interface HitMsg { by: string; n: number; uid: number; dmg: number; crit: boolean; miss: boolean; dead: boolean; hp: number; t: number }
/** A mob hit (or missed) a player. */
export interface HurtMsg { sid: string; dmg: number; miss: boolean; contact: boolean; fromX: number; hp: number; uid: number }
export interface MeMsg { hp: number; maxHp: number; level: number; xp: number; next: number; gained?: number; lost?: number }
export interface DropMsg { id: number; item: string; name: string; qty: number; x: number; y: number }
