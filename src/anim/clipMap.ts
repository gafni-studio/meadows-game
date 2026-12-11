/**
 * v0.4.0: which clip plays when, for every rigged character. THE one place to change it: to swap a clip
 * (say `run_1` instead of `walk`), edit the name here. Clips themselves live in animations/<id>.json
 * and are written by the Animation Studio only.
 *
 * `height` is the displayed height in screen px (1920x1080): the Hero is 160. Mobs are sized to their old
 * sprite slots (so hit boxes still match what you see), NPCs to a Hero-sized 150.
 */
export interface ClipSet {
  stand: string;
  /** walking / running / flying along */
  move?: string;
  attack?: string;
  hurt?: string;
  death?: string;
  talk?: string;
}

export const HERO_CLIPS: ClipSet = { stand: 'idle_1', move: 'walk', attack: 'combo', hurt: 'hit' };
/**
 * Gap: the Hero has no jump or climb clips yet. In the air he holds the walk clip at the stride pose
 * `airHoldMs`; on a ladder or rope he plays walk while climbing and holds it when still.
 */
export const HERO_HOLD = { air: { clip: 'walk', atMs: 0 }, climb: { clip: 'walk' } };
/** Hero display height (screen px). */
export const HERO_HEIGHT = 160;

const NPC: ClipSet = { stand: 'idle', talk: 'talk' };
const MOB: ClipSet = { stand: 'idle', move: 'move', attack: 'attack', hurt: 'hit', death: 'death' };

/** Town NPCs (npc id = rig id). */
export const NPC_RIGS: Record<string, { clips: ClipSet; height: number }> = {
  pell: { clips: NPC, height: 150 }, mara: { clips: NPC, height: 150 }, calden: { clips: NPC, height: 150 },
  ila: { clips: NPC, height: 150 }, tamsin: { clips: NPC, height: 150 },
};

/** Mobs: monster id -> rig id. Display height (screen px) follows the old slot height; see Monster. */
export const MOB_RIGS: Record<string, { rig: string; clips: ClipSet; size: number }> = {
  field_mouse: { rig: 'field_mouse', clips: MOB, size: 0.85 },
  wool_sheep: { rig: 'wool_sheep', clips: MOB, size: 0.85 },
  crow: { rig: 'crow', clips: MOB, size: 0.85 },
  boar: { rig: 'boar', clips: MOB, size: 0.85 },
  angry_bull: { rig: 'angry_bull', clips: MOB, size: 0.85 },
  wool_shoulder: { rig: 'wool_shoulder', clips: MOB, size: 0.85 },
};
