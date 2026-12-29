/**
 * Values the prototype needs that the Game Design DB sheet does not (yet) define
 * as a number. Each one is a placeholder; move it into the sheet when it is tuned.
 * Values that ARE in the sheet live in /data and are read through src/data/db.ts.
 */
export const TILE = 32; // px per tile (aggro/leash distances are given in tiles)

export const ASSUME = {
  // game_rules.monster_aggro_leash says "~8 tiles" / "~20 tiles" in prose.
  aggroTiles: 8,
  leashTiles: 20,
  // game_rules.death_penalty says "~3s delay".
  respawnDelayMs: 1500, // v0.5.4: the beat on the death pose (was 3000); then a respawnFadeMs fade
  respawnFadeMs: 400,
  // game_rules.level_up_rewards says "~1.5s invulnerability".
  levelUpInvulnMs: 1500,
  // combat_formulas.attack_formula notes: unarmed weapon_damage 6, multiplier 1.0.
  unarmedDamage: 6,
  unarmedMultiplier: 1.0,
  // Not in sheet: starting gear. The Hero starts with a Club (same numbers as the old Wooden Sword) so a level-1
  // Power Strike kills a Field Mouse in ~4 hits (sheet target: 3-5 hits).
  starterWeapon: 'club',
  // Not in sheet: skill cooldowns. The worked example assumes a 1s Power Strike cooldown.
  cooldownMs: { power_strike: 800, rage: 60000, earthbreaker: 2400, flame_cleave: 2600, soul_guard: 30000, root_lash: 1600, dig_in: 4000, magic_bolt: 700, mana_shield: 20000, fire_bolt: 1600, thorn_volley: 2000, chain_spark: 2400, soul_drain: 1800, soul_crush: 2880, spirit_flow: 8000 } as Record<string, number>,
  potionCooldownMs: 400,
  // Not in sheet: hurt invulnerability after taking a hit, monster swing interval and speeds.
  hurtInvulnMs: 1000, // v0.3.1: was 700, so a touching mob never lands two hits back to back
  // v0.2.6: travel speed up ~45-50% (animation frame rates are unchanged; they scale off this number).
  // Chase is still 1.6× walk speed; the player stays at 148.
  monsterSpeed: { field_mouse: 42, wool_sheep: 30, golden_sheep: 36, crow: 55, burrow_mole: 32, earth_sprite: 40, ember_beetle: 32, wool_shoulder: 28, bank_cracker: 30, cinderback: 32, spark_bug: 36, frost_moth: 34, boar: 40, angry_bull: 36, old_stump: 20,
    // v0.3.0 Whisperwood: Wisp and Thornling about the Crow's speed; the Lurker is slow (its lunge is not); the Toad hops.
    wisp: 52, thornling: 54, moss_lurker: 22, mire_toad: 34, hollow_stag: 40,
    // v0.5.29: the wolf is fast, the crawler slow, the Briar Boar walks like a Boar
    moss_wolf: 62, briar_boar: 42,
    // v0.5.34: the mouse scurries, the lantern wisp and the wraith drift, the widow skitters
    // v0.5.44: Pilgrim's Ascent: the ram plods, the hawk glides
    sun_ram: 38, ridge_hawk: 46,
    // v0.5.104: Windcrest Ruins: the lynx is quick, the golems trudge, the Elder Cairn barely hurries
    wild_lynx: 66, cairn_golem: 24, elder_cairn: 28,
    soul_silk_widow: 46, wraith: 40, default: 36 } as Record<string, number>,
  // Player movement (px/s, px/s², px/s). v0.1.3: 148 (was 190, ≈−22%).
  playerSpeed: 111, // v0.5.0: 25% slower (was 148)
  townSpeed: 78, // v0.5.2: walking pace in towns (areas with `town: true`)
  gravity: 1300,
  // v0.1.2: 435 (was 560) → jump height v²/2g ≈ 73px, 60% of the old ≈ 121px. Platforms sit 2 / 4 tiles up.
  // v0.5.0: apex ~70 px. A full 30% cut (~51 px) cannot clear the 2-tile (64 px) ledges, so this is the lowest that still can.
  // v0.5.2: 370 -> apex ~52.6 px (25% under v0.5.0's ~69.5), clearing the 1.5-tile (48 px) hops with ~4 px to spare.
  jumpVelocity: 370,
  meleeReach: 70,
  // Ground drops disappear after this long (not in sheet).
  dropLifetimeMs: 120000,
  pickupRadius: 56,
  autosaveMs: 10000,
};

/**
 * Combat-feel stats (accuracy/evasion, knockback, hitstun, AI timings).
 * Not in the design sheet yet — candidates for a new sheet tab.
 *
 * Hit chance (attacker → defender):
 *   hit% = clamp(base + (acc − eva) × perAccEva + (attackerLevel − defenderLevel) × perLevel, min, max)
 * v0.1.2: monsters use HIT_MONSTER — ~77-79% against an equal-level player, −5.5% per level the
 * player is above the mob, floor 30%. The player keeps HIT (≈90% at parity), −4.5% per level the mob leads, floor 35%
 * (v0.5.53 steeper level gap).
 */
export const HIT = { base: 85, perAccEva: 1.5, perLevel: 4.5, min: 35, max: 98 };
export const HIT_MONSTER = { base: 78, perAccEva: 1, perLevel: 5.5, min: 30, max: 95 };

/** Player accuracy/evasion: base + AGI × perAgi + level × perLevel. */
// v0.5.49: +1 per level (was 0.5) so Accuracy and Evasion matter
export const PLAYER_ACC = { base: 10, perAgi: 1, perLevel: 1 };
export const PLAYER_EVA = { base: 8, perAgi: 0.8, perLevel: 1 };

/**
 * v0.5.49: a mob's effective stats are its table values plus its level. Accuracy +1 per level; Evasion is half the table
 * value plus 2 per level: a mob well above the Hero is hard to hit, one below him rarely dodges and misses the Hero more.
 */
export const MONSTER_SCALE = { accPerLevel: 1, evaBaseMul: 0.5, evaPerLevel: 2 };

/**
 * v0.5.49 stagger resistance: the chance (0-1) a hit does not stagger a mob (it only pushes: no hitstun, the wind-up carries on).
 * 0 on small mobs; 0.1-0.4 on large beasts, brutes and the mini-bosses.
 */
export const STAGGER_RES: Record<string, number> = {
  boar: 0.1, briar_boar: 0.15, angry_bull: 0.25, sun_ram: 0.2, mire_toad: 0.1, moss_lurker: 0.2, wool_shoulder: 0.2, golden_sheep: 0.2,
  bank_cracker: 0.3, cinderback: 0.3, old_stump: 0.4, hollow_stag: 0.4,
  cairn_golem: 0.55, elder_cairn: 0.6, // v0.5.104: stone is hard to stagger
};

/**
 * Per-monster combat-feel stats.
 * acc/eva feed the hit formula (tuned: level-appropriate mobs miss the player ~15-25%,
 * the player misses them ~10%). kbRes 0 = full knockback, 1 = immovable.
 * range = attack reach in px (edge to edge, after spacing), windupMs = telegraph before a swing.
 */
export interface MonsterFeel { acc: number; eva: number; kbRes: number; staggerRes?: number; range: number; windupMs: [number, number] }
export const MONSTER_FEEL: Record<string, MonsterFeel> = {
  // range = melee reach (edge to edge, px). v0.2.6: longer reaches so mobs connect from a step away (was 4-28; Boar 44 is the longest).
  // windupMs = random telegraph per swing (v0.1.2: was fixed 380-450).
  field_mouse: { acc: 8, eva: 7, kbRes: 0.0, range: 16, windupMs: [225, 495] },
  wool_sheep: { acc: 9, eva: 6, kbRes: 0.6, range: 18, windupMs: [288, 540] },
  golden_sheep: { acc: 13, eva: 12, kbRes: 0.6, range: 18, windupMs: [288, 540] }, // v0.5.36: the rare Sunlit Hollow sheep
  crow: { acc: 10, eva: 10, kbRes: 0.2, range: 14, windupMs: [360, 540] },
  burrow_mole: { acc: 10, eva: 6, kbRes: 0.5, range: 22, windupMs: [315, 585] },
  earth_sprite: { acc: 11, eva: 11, kbRes: 0.15, range: 38, windupMs: [252, 495] },
  ember_beetle: { acc: 10, eva: 8, kbRes: 0.35, range: 36, windupMs: [270, 522] },
  spark_bug: { acc: 12, eva: 11, kbRes: 0.2, range: 32, windupMs: [234, 468] },
  frost_moth: { acc: 11, eva: 13, kbRes: 0.1, range: 28, windupMs: [288, 540] },
  wool_shoulder: { acc: 11, eva: 7, kbRes: 0.7, range: 24, windupMs: [288, 558] },
  bank_cracker: { acc: 12, eva: 7, kbRes: 0.65, range: 36, windupMs: [324, 612] },
  cinderback: { acc: 12, eva: 9, kbRes: 0.55, range: 34, windupMs: [288, 540] },
  angry_bull: { acc: 11, eva: 7, kbRes: 0.55, range: 44, windupMs: [420, 640] }, // v0.3.1: longer, for the snort and paw
  boar: { acc: 10, eva: 7, kbRes: 0.45, range: 34, windupMs: [400, 500] }, // v0.3.1: clear head-down wind-up
  old_stump: { acc: 13, eva: 5, kbRes: 0.9, range: 40, windupMs: [500, 800] },
  // v0.5.29: Moss Wolf quick and short wind-up; Bark Crawler heavy (knockback resistant); Briar Boar like the Boar with a longer head-down
  moss_wolf: { acc: 13, eva: 12, kbRes: 0.4, range: 30, windupMs: [260, 400] },
  briar_boar: { acc: 12, eva: 7, kbRes: 0.55, range: 38, windupMs: [420, 540] },
  // v0.5.34: the mouse is quick, the lantern wisp floats and burns close, the widow bites from a short rear-up, the wraith drifts in slowly
  soul_silk_widow: { acc: 13, eva: 9, kbRes: 0.45, range: 32, windupMs: [320, 480] },
  wraith: { acc: 14, eva: 14, kbRes: 0.35, range: 28, windupMs: [420, 600] },
  // v0.5.44: the Crag Ram lowers its head (long tell, sturdy); the hawk is light and quick to stoop
  sun_ram: { acc: 13, eva: 8, kbRes: 0.5, range: 40, windupMs: [440, 560] },
  ridge_hawk: { acc: 14, eva: 14, kbRes: 0.2, range: 28, windupMs: [380, 540] },
  // v0.5.104: the lynx crouches (short tell) and pounces from a little further off; the golem winds a long, readable slam
  wild_lynx: { acc: 15, eva: 15, kbRes: 0.25, range: 54, windupMs: [420, 560] },
  cairn_golem: { acc: 14, eva: 6, kbRes: 0.85, range: 42, windupMs: [820, 1000] },
  elder_cairn: { acc: 15, eva: 8, kbRes: 0.98, range: 70, windupMs: [800, 950] },
  // v0.3.0 Whisperwood. Lurker: short pause, then a heavy lunge-bite (range ~30). Toad: tongue lash (range ~44).
  wisp: { acc: 11, eva: 12, kbRes: 0.1, range: 18, windupMs: [420, 620] },
  thornling: { acc: 12, eva: 12, kbRes: 0.2, range: 22, windupMs: [300, 480] },
  moss_lurker: { acc: 12, eva: 6, kbRes: 0.8, range: 30, windupMs: [380, 520] },
  mire_toad: { acc: 12, eva: 6, kbRes: 0.65, range: 44, windupMs: [480, 680] },
  hollow_stag: { acc: 14, eva: 8, kbRes: 0.95, range: 60, windupMs: [600, 800] },
  default: { acc: 9, eva: 8, kbRes: 0.3, range: 20, windupMs: [270, 540] },
};


/**
 * Ranged attackers (monsters.attack_type = ranged in the sheet): keep a distance, telegraph,
 * then throw a slow, visible projectile that flies straight at chest height — jump or walk away to dodge.
 */
export const RANGED = {
  keepPx: [150, 230] as [number, number], // preferred distance band to the player
  fireRangePx: 300,
  projectileSpeed: 120, // px/s (player runs 148; same 0.8× ratio as 150/190)
  projectileLifeMs: 2800,
  hitRadius: 14,
  cooldownMs: [3400, 5200] as [number, number], // v0.5.49: slower (was 2200-3600) for every ranged mob
};
/** v0.3.0 per-mob projectiles: Wisp motes are slow glowing orbs, Thornling thorns are quick green barbs. */
export const SHOT_KIND: Record<string, { speed: number; tex: string; spin: number }> = {
  // v0.4.3: chibi shots face the way they fly (no spin); speeds are unchanged, new shooters fly like the Wisp's
  crow: { speed: 120, tex: 'fx.crow_shot', spin: 0 },
  wisp: { speed: 92, tex: 'fx.wisp_shot', spin: 0 },
  thornling: { speed: 150, tex: 'fx.thornling_shot', spin: 0 },
  shrine_wisp: { speed: 92, tex: 'fx.shrine_wisp_shot', spin: 0 },
  frost_moth: { speed: 92, tex: 'fx.frost_moth_shot', spin: 0 },
  mire_toad: { speed: 92, tex: 'fx.mire_toad_shot', spin: 0 },
};

/**
 * v0.3.0 movement and behavior per mob (default: walk).
 *  fly: hovers `fly` tiles over its surface (no gravity) and bobs.  hop: moves in hops (Toad: big, slow;
 *  Thornling: short, jittery).  ambush: sits still until the player is this many tiles away (or hits it).
 *  meleePx: a ranged mob that scratches instead when the player is this close (edge to edge).
 *  lungeVx: forward speed of the strike lunge (default 90).
 */
export interface MobKind { fly?: boolean; dip?: { tiles: number; periodMs: number }; hop?: { vy: number; vxMul: number; everyMs: [number, number] }; ambushTiles?: number; meleePx?: number; lungeVx?: number; /** v0.5.104: the strike lunge leaves the ground (the lynx's pounce), px/s up */ pounceVy?: number }
export const MOB_KIND: Record<string, MobKind> = {
  wisp: { fly: true },
  thornling: { hop: { vy: 210, vxMul: 2.2, everyMs: [260, 520] }, meleePx: 26 },
  moss_lurker: { ambushTiles: 3, lungeVx: 260 },
  mire_toad: { hop: { vy: 330, vxMul: 2.6, everyMs: [700, 1200] } },
  // v0.3.1: short charges
  boar: { lungeVx: 220 },
  moss_wolf: { lungeVx: 200 }, // v0.5.29
  soul_silk_widow: { lungeVx: 200 },
  ridge_hawk: { fly: true }, // the existing flyer dip (kinds.ts) brings it into melee reach
  sun_ram: { lungeVx: 240 },
  briar_boar: { lungeVx: 250 },
  angry_bull: { lungeVx: 260 },
  wild_lynx: { lungeVx: 300, pounceVy: 220 }, // v0.5.104: crouch, then a low leap
  cairn_golem: { lungeVx: 40 }, // v0.5.104: the slam lands where it stands
};

/**
 * Issue #231: draw-only lift (world units) for ground mobs whose painted pose should read as floating. Only the puppet and its
 * name tag rise; the body, hitbox and drops stay on the ground, and the clip's own gentle bob plays on top unchanged.
 */
export const PUPPET_LIFT: Record<string, number> = { shrine_wisp: 7 };

/**
 * Knockback per attack/skill: kb = horizontal push (px/s) before resistance,
 * hitstunMs = how long the monster can't act (scaled by 1 − kbRes × 0.5).
 */
export const ATTACK_FEEL: Record<string, { kb: number; hitstunMs: number }> = {
  // v0.1.2: ×3 (was basic 140, Power Strike 360).
  // v0.2.3: basic knockback halved (was 420). Specials keep the big push.
  basic: { kb: 210, hitstunMs: 320 },
  power_strike: { kb: 340, hitstunMs: 500 },
  earthbreaker: { kb: 260, hitstunMs: 900 }, // AoE slam; the "short stun"
  flame_cleave: { kb: 280, hitstunMs: 450 },
  root_lash: { kb: 320, hitstunMs: 400 },
  // v0.2.8 Magician Path: projectiles push less than melee
  magic_bolt: { kb: 180, hitstunMs: 300 },
  fire_bolt: { kb: 320, hitstunMs: 380 },
  thorn_volley: { kb: 110, hitstunMs: 220 },
  chain_spark: { kb: 150, hitstunMs: 260 },
  soul_drain: { kb: 260, hitstunMs: 350 }, // v0.5.34
  soul_crush: { kb: 300, hitstunMs: 700 },
  dig_in: { kb: 0, hitstunMs: 0 },
  spirit_flow: { kb: 0, hitstunMs: 0 },
  rage: { kb: 0, hitstunMs: 0 },
};

/** Player gets pushed when hit (plus existing hurt i-frames). */
export const PLAYER_HIT_KB = { vx: 170, vy: -160 };

/** Monster AI timings (ms) and behaviour weights after each swing. */
export const AI = {
  recoverMs: [125, 375] as [number, number], // v0.2.5: ~17% faster (was [150, 450])
  feintChance: 0.15, // telegraph, then cancel and back off instead of striking
  approachDelayMs: [0, 415] as [number, number], // v0.2.5: ~17% shorter hesitation
  repositionMs: [550, 1100] as [number, number], // how long a back-off / circle lasts
  idlePauseMs: [250, 800] as [number, number], // short idle before re-engaging
  backOffChance: 0.45, // step away from the player
  circleChance: 0.35, // hop over to the player's other side
  // remaining chance: short idle pause in place
  backOffSpeedMul: 1.1,
  chaseSpeedMul: 1.6,
  hopVelocity: 380, // circle hop
  minGapPx: 0, // v0.1.2: melee mobs close to contact (was 6)
  // v0.5.17: attack rhythm. Every recover / pause / approach delay and ranged cooldown is stretched by +-jitter, and a mob
  // about to wind up sometimes hesitates first.
  jitter: 0.3,
  oddPauseChance: 0.12,
  oddPauseMs: [250, 650] as [number, number],
};

/** v0.5.17: a rolled AI delay stretched by +-AI.jitter, so attacks never settle into a fixed rhythm. */
export const jit = (ms: number, roll: number = Math.random()) => ms * (1 + (roll * 2 - 1) * AI.jitter);

/**
 * v0.5.17 stagger: a hit while a mob winds up cancels the attack (hitstun at least `minMs`). After `maxChain` such cancels
 * within `windowMs` the mob shrugs off the next ones for `immuneMs` (its wind-ups finish), so spamming is not a lock.
 */
export const STAGGER = { minMs: 350, maxChain: 3, windowMs: 3000, immuneMs: 1500, tieMs: 90 };

/** v0.5.17: a crouching Hero is this tall (px above the feet); a mob shot flying higher passes over him (standing hit box: 46). */
export const CROUCH = { heightPx: 18 };

/** v0.5.17: on the ground the Hero stands still this long for a basic swing (ms). */
export const SWING_LOCK_MS = 240;

/** Out-of-combat HP regen (game_rules has none yet). */
export const REGEN = {
  delayMs: 5000, // no damage taken and no attacks for this long
  pctMaxHpPerSec: 0.5, // v0.1.2: % of max HP per second (was 2, ÷4)
  // ×(1 + SPI × 0.02): multiplicative, so the absolute SPI contribution also dropped 4× with the base.
  spiBonusPerPoint: 0.02,
};

/** Drop quantity rolls (drop_tables min_qty/max_qty are in the sheet). */
export const LOOT = {
  qtySkew: 1.8, // r^1.8 → weighted toward min_qty
  maxQtyPerMul: 0.5, // droprate 3× → max_qty × 2
};

/**
 * Gear instances (v0.1.2). Full mid-roll Meadows *drop* set vs basic, level 1, 0 ability points:
 *   Basic: Wooden Sword (10 × 1.1) = 11 attack, 0 defense.
 *   Drop set: Meadow Blade mid 14 × 1.15 = 16 attack (+45%), Hide armor mid defense 10
 *     (cap 2 + vest 3 + pants 2 + boots 2 + gloves 1).
 *   Survivability vs a Crow (attack 18): 18 dmg → 8 dmg, 56% less taken.
 *   Shop cloth is a stepping-stone (mid defense 6). Hide requires 3 STR; Meadow Blade requires 3 STR.
 *   Steel (17-21 × 1.25) is ultra-rare and above this target. Skill training is still the main power-up.
 *   Numbers live on the gear tab (defense_min/max, weapon_damage_min/max); mid values are the "typical" columns.
 */
/** Per-hit dice (v0.1.3). Applied on every player hit (basic and skills) after weapon instance damage and the flat +1 attack per 2 main-stat (v0.2.3). Crit is on top. Monsters use attack_min/max instead of a second dice. */
/** Sprite animation (v0.1.3). Hero walk is ~35% slower than v0.1.2 and scales with actual vx. Attack FX are a bit slower but still readable (combat wind-up / swing intervals are unchanged). Mob frame rates use monsters.anim_speed (Crow 1, others 0.5). */
export const ANIM = {
  heroWalkPeriod: 95, // was 70; 35% slower at full playerSpeed. Multiplied by vx / playerSpeed.
  heroSwingMs: 130,   // v0.2.5 snappier (was 185); timed with CombatFx.basicMs
  heroSlashMs: 160,   // v0.2.5, kept in sync with the trail
  heroLungeMs: 80,    // body punch, was 60 (yoyo)
  mobFrameMoveMs: 120, // at anim_speed 1; actual interval is this / anim_speed, scaled by vx
  mobFrameIdleMs: 400,
  mobWobble: 0.35,     // angle frequency at anim_speed 1
};

export const DAMAGE = {
  hitMul: [0.75, 1.25] as [number, number],
};

/**
 * v0.1.3 attack: weapon_damage × multiplier × (1 + main_stat × 0.01).
 * At level 1, 0 points, Wooden Sword mid 10 × 1.1 = 11 (same as v0.1.2).
 * At 6 STR: 11 × 1.06 ≈ 11.7 (was (10+12)×1.1 = 24 — the old +2 flat was "insane").
 * Mid Meadows drop set is still +45% vs basic (16 vs 11) because that comes from the weapon, not STR.
 * Skill ranks remain the big lever (basic +5%/rank, nature +12%, etc.).
 */
export const MAGIC = {
  /** Fraction of gear drops (and shop rolls) that come out magic. 1/12 ≈ 8.3%, in the 1/10–1/20 band. */
  chance: 1 / 12,
  /** Given a magic item, chance it gets a second affix. */
  secondAffixChance: 0.4,
  /** Rolled uniformly in [min, max]. */
  affixes: {
    STR: [1, 3], INT: [1, 3], AGI: [1, 3], SPI: [1, 3],
    acc: [2, 6], crit: [1, 4],
    hp: [8, 20], mp: [5, 15],
    hpRegen: [0.15, 0.4], // flat HP/s added to out-of-combat regen
    mpRegen: [0.05, 0.15],
  } as Record<string, [number, number]>,
};

/** v0.2.6: contact damage — a bump from a mob that is in combat is this fraction of a normal swing. */
/** v0.5.4: `noBump` mobs only hurt through a telegraphed swing (the Boar), never by body contact. */
export const CONTACT = { fraction: 0.4, kbScale: 0.45, noBump: ['boar', 'briar_boar'] };
/** v0.5.104: heavy mobs that never take the circle hop over the Hero (contact damage unchanged). */
export const NO_HOP = ['cairn_golem'];

/** v0.2.6: how long (ms) an aggroed mob that cannot reach the player tries before giving up. */
export const GIVE_UP_MS = 2750;
/** v0.2.6: highest ledge (px above a mob's feet) a mob can jump onto, and the jump it makes. */
export const MOB_JUMP = { maxRisePx: 80, velocity: 470 };

/**
 * v0.2.6 affinity. Skills have a school; mobs are weak to / immune to a school.
 * Nature and beast mobs are weak to Elemental; elemental mobs are weak to Nature and immune to Elemental.
 * Basic is never weak or immune. Contact damage is Basic.
 */
export type School = 'basic' | 'nature' | 'elemental';
export const SKILL_SCHOOL: Record<string, School> = { earthbreaker: 'nature', root_lash: 'nature', flame_cleave: 'elemental', fire_bolt: 'elemental', thorn_volley: 'nature', chain_spark: 'elemental' };
export const AFFINITY: Record<string, { weak?: School; immune?: School }> = {
  // v0.5.33: no blanket Nature <-> Elemental mirror. Basic beasts (mouse, sheep, crow, mole, boar, bull, briar boar) have no weakness.
  // Plant / bug mobs burn: weak to Elemental. Elemental mobs resist their own school but are NOT weak to Nature.
  old_stump: { weak: 'elemental' }, bank_cracker: { weak: 'elemental' },
  spark_bug: { weak: 'elemental' }, thornling: { weak: 'elemental' }, soul_silk_widow: { weak: 'elemental' }, // spark_bug = Cave Bug; v0.5.34: silk burns
  earth_sprite: { immune: 'elemental' }, ember_beetle: { immune: 'elemental' }, frost_moth: { immune: 'elemental' },
  cinderback: { immune: 'elemental' },
  // spirits keep their old Nature weakness
  shrine_wisp: { weak: 'nature' }, wisp: { weak: 'nature' },
  wraith: { weak: 'nature' }, // v0.5.34
};
export const WEAK_MUL = 1.5;

/** v0.2.8 Magician Path projectiles (px, px/s). The player throws from about chest height in front of the hands. */
export const BOLT = {
  speed: { magic_bolt: 470, fire_bolt: 410, thorn_volley: 540, chain_spark: 540 } as Record<string, number>,
  range: 320,
  hitRadius: 10,
  thornFanDeg: 7,
  thornStaggerMs: 70,
  chainJumps: 3,
  chainReachPx: 150,
  chainFalloff: 0.75,
  chainDelayMs: 110,
};

/** v0.5.53: effective defense ±10% per level gap (defender above attacker = more), capped at ×3, floored at 0. */
export const DEFENSE_PER_LEVEL = 0.1;
export const DEFENSE_LEVEL_CAP = 3;
