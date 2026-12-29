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

export const HERO_CLIPS: ClipSet = { stand: 'idle_1', move: 'run_v2', attack: 'slash', hurt: 'hit', death: 'death2' };
/**
 * v0.4.3: the Hero's other clips. `attacks` are picked at random (v0.5.17, never three alike in a row); a real pause forgets the streak: `comboResetMul` x the current attack interval with no attack (so attacking again as soon as
 * the attack is ready keeps alternating at any AGI). `air` is jump (rising), fall (looping) and land (a short squash). Climbing: `HERO_CLIMB`.
 */
/** v0.5.2: in towns he walks (`walk` at ~78 px/s, played 1.33x so the feet keep pace); elsewhere he runs `run_v2` at normal playback. */
export const HERO_TOWN_WALK = { clip: 'walk', playback: 1.33 };
export const HERO_MORE = {
  /** v0.5.28: the up-attack plays this clip (slash_up_1 on main) */
  attackUp: 'slash_up_1',
  attacks: ['slash', 'smash_v2'], // v0.4.5: smash_v2 (painted smear); the original `smash` clip stays in the repo
  comboResetMul: 1.5,
  air: { jump: 'jump', fall: 'fall', land: 'land' },
  /** a fall shorter than this (ms in the air) skips the land squash */
  landMinAirMs: 220,
  sit: 'sit',
  /** v0.5.17: Down held on the ground */
  crouch: 'crouch',
  /** v0.5.21a: Down held while moving on the ground (played only if the rig has the clip) */
  crouchWalk: 'crouch_walk',
  cheer: 'cheer',
  /** v0.4.4: magician skills and anything that launches a bolt or spell; the bolt appears on the clip's `cast` event */
  cast: 'cast',
  castEvent: 'cast',
};
/**
 * v0.5.81: climbing plays on the main hero rig in side profile (worn gear and the weapon show). `move` while he climbs up or down,
 * `still` while he holds on. The old back-view rig `hero_climb` (clips `climb_*_v3`) stays in the repo but is no longer loaded or played.
 * v0.5.82: Oded's hand-posed clips. Authored with the climb axis at rig x = 0 (hands on the rope / vine / chain, torso a little behind
 * it on purpose), so the puppet is drawn at the climb's x with no offset. `move` plays at 1x at `speed` units/s, backwards going down.
 * `weaponPin`: while either clip plays the `sword` part rides the `torso` bone (grip at `at` rig px in torso space, turned `deg`
 * relative to the torso), slung on the back; it is first in the clips' draw order, so it stays behind the body.
 */
export const HERO_CLIMB = {
  move: 'climb_2',
  still: 'climb_still_2',
  speed: 120,
  weaponPin: { part: 'sword', bone: 'torso', at: [-14, -34] as [number, number], deg: -30 },
};
/** Hero display height (screen px). */
export const HERO_HEIGHT = 160;

const NPC: ClipSet = { stand: 'idle', talk: 'talk' };
const MOB: ClipSet = { stand: 'idle', move: 'move', attack: 'attack', hurt: 'hit', death: 'death' };
/** v0.5.104: mobs whose attack is not `attack`: the lynx crouches and pounces. (The golem's `attack` is its long telegraphed slam.) */
const MOB_CLIPS: Record<string, ClipSet> = { wild_lynx: { ...MOB, attack: 'pounce' } };

/** Town NPCs (npc id = rig id). */
export const NPC_RIGS: Record<string, { clips: ClipSet; height: number }> = {
  pell: { clips: NPC, height: 150 }, mara: { clips: NPC, height: 150 }, calden: { clips: NPC, height: 150 },
  ila: { clips: NPC, height: 150 }, tamsin: { clips: NPC, height: 150 },
  wren: { clips: NPC, height: 150 }, // v0.4.3: idle, and talk while his dialogue is open
  bramble: { clips: NPC, height: 150 }, // v0.5.34: the camp trader, rigged (was a static sprite)
  // v0.5.37: the Shrine Keeper is rigged too (no static NPC sprites remain), plus Solhaven's four
  shrine_keeper: { clips: NPC, height: 150 }, orion: { clips: NPC, height: 150 }, torin: { clips: NPC, height: 150 },
  // v0.5.80: Solhaven's four are chibi cutout rigs now (head/arm bones, head_blink + head_talk); same ids, clips and height
  lyra: { clips: NPC, height: 150 }, kestrel: { clips: NPC, height: 150 },
  keeper_tomas: { clips: NPC, height: 150 }, // v0.5.104: Windcrest's old watchman (NPC clips and height)
};

/** Mobs: monster id -> rig id. Display height (screen px) follows the old slot height; see Monster. */
export const MOB_RIGS: Record<string, { rig: string; clips: ClipSet; size: number }> = Object.fromEntries([
  'field_mouse', 'wool_sheep', 'crow', 'boar', 'angry_bull', 'wool_shoulder', 'golden_sheep',
  // v0.4.3: the other sixteen. Same sizing rule (old slot x 0.85), so relative sizes stay: the Stag is big, mice and wisps small.
  'burrow_mole', 'bank_cracker', 'earth_sprite', 'ember_beetle', 'cinderback', 'frost_moth', 'spark_bug', 'shrine_wisp',
  'wisp', 'old_stump', 'thornling', 'moss_lurker', 'mire_toad', 'hollow_stag',
  // v0.5.34: the forest / spirit mobs, all rigged (no static PNG mobs remain)
  'moss_wolf', 'briar_boar', 'soul_silk_widow', 'wraith',
  'sun_ram', 'ridge_hawk', // v0.5.44: Pilgrim's Ascent
  'wild_lynx', 'cairn_golem', 'elder_cairn', // v0.5.104: Windcrest Ruins
].map((id) => [id, { rig: id === 'moss_wolf' ? 'wolf' : id === 'golden_sheep' ? 'wool_sheep' : id, clips: MOB_CLIPS[id] ?? MOB, size: id === 'field_mouse' ? 0.7 : 0.85 }])); // v0.5.49: Field Mice slightly smaller. v0.5.34: the Wolf (id moss_wolf) uses the plain wolf rig
/** v0.5.104: the Elder Cairn's ground wave (its `hit` key is the stomp that sends the wave off). */
export const ELDER_WAVE_CLIP = 'wave';

/** v0.5.28: every clip that counts as a swing in progress (random basics + the up-attack); the down strike reuses smash_v2. */
export const isAttackClip = (name: string): boolean => HERO_MORE.attacks.includes(name) || name === HERO_MORE.attackUp;
