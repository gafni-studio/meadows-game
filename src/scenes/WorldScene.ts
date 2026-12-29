import { updateHint } from './world/hint';
import { DUMMY_MIN_DMG } from '../systems/quests/maps';
import { makeHitText, tintOf } from './world/hitText';
import Phaser from 'phaser';
import { NAME_K, VIEW_H, ZOOM, restScrollY } from '../view';
import type { Puppet } from '../anim/Puppet';
import { HERO_MORE, type ClipSet } from '../anim/clipMap';
import { wobblePost, preloadSolhaven } from './world/kitProps';
import { preloadChapel } from './world/chapel';
import { preloadWindcrest, initWindcrest } from './world/windcrest';
import { preloadDistantBeacon } from './world/distantBeacon';
import { skipWindcrestSpawn, firstWinRelic } from '../systems/windcrest';
import { gateOpen, GATE_CLOSED_MSG } from '../systems/solhaven';
import { buildHero, updatePuppets, heroAttack, heroCast, heroSwordTip, heroHurt, newHeroState, type HeroState } from './world/puppets';
import { queueRigs, ensureRigs } from '../anim/assets';
import { queueBackdrops, evictBackdrops } from './world/backdrops';
import { warmNeighbors, keepBackdrops, areaBackdrops } from './world/warmup';
import { rigsForArea, rigsForMob } from '../anim/areaRigs';
import { DB, f, consumableEffect } from '../data/db';
import { ASSUME, TILE, ATTACK_FEEL, PLAYER_HIT_KB, HIT_MONSTER, CONTACT, SKILL_SCHOOL, BOLT, STAGGER, SWING_LOCK_MS } from '../data/assumptions';
import { COMBAT, classicCombat, nextChainStep, chainRecoveryMs, aimDeg, bufferable } from '../systems/combatFeel';
import { AREAS, AREA_ALIAS, AreaGeometry } from '../world/areas';
import { markVisited } from '../systems/travel';
import { maraSlap } from './world/slap';
import { groundAt, zoneBounds, splitCount, spawnHeight } from '../world/surface';
import { createMonster } from '../entities/mobs';
import { buildAmbient } from './world/ambient';
import { initColdAltar, skipSpawn } from './world/coldAltar';
import { buildSecrets, nearSecret, updateSecrets, type SecretSpot } from './world/secrets';
import { SPRITES, iconKey, DROP_SIZE } from '../art/sprites';
import { fitSlot, applyBody } from '../art/SpriteFactory';
import { Monster, isSlowRespawn } from '../entities/Monster';
import { Controls } from '../systems/Controls';
import { Game } from '../systems/GameState';
import * as P from '../systems/Player';
import { computeHit, levelDefense, incomingDamage, rollHit, rollMonsterAttack, affinityOf, weakDamage } from '../systems/Combat';
import * as Sk from '../systems/Skills';
import * as Pa from '../systems/Passives';
import { playSfx, playMusic } from '../systems/Sfx';
import { perfFrame, perfEvent } from '../systems/Perf';
import { entryStart, entryPhase } from '../systems/perfSignals';
import { rollDrops } from '../systems/Loot';
import { registerKill, bonusPct } from '../systems/Streak';
import { GearInstance, displayName, isUnique } from '../systems/Gear';
import { isQuestItem } from '../systems/quests/items';
import * as Q from '../systems/Quests';
import { playSheet } from '../systems/fxChibi';
import { declutterMobLabels, textBox } from './world/labels';
import { bladeTrail, smashImpact } from './world/bladeFx';
import { nearestStop } from '../systems/travel';
import { isTwoHanded } from '../systems/weaponClass';

/** v0.5.33: item id of the wielded weapon, if any. */
const wornWeaponId = () => { const p = Game.player; return p.equipment.weapon ? P.inst(p, p.equipment.weapon)?.itemId : undefined; };
import { hasSkillSheet, hitMs, playSkillSheet, reachMs } from './world/skillSheets';
import { pickSearingTarget, playSearingSlash, SEARING_HIT_MS, SEARING_REACH } from './world/searingSlash';
import * as Fx from '../systems/CombatFx';

/** v0.4.4: where a cast spell appears, relative to the Hero's feet (world units): the sword tip while the cast clip's staff-raise is held. */
const BOLT_BELT = 21; // v0.5.0: px above the feet where spells leave and fly (the Hero's belt)
const BOLT_TIP = { dx: 29, dy: -32 }; // fallback only (no rig): the tip at the cast event; the live tip comes from heroSwordTip
import { buildTerrain, GROUND_H } from './world/terrain';
import { playerInput, regen, die, letGo } from './world/player';
import { fireShot, updateShots } from './world/projectiles';
import { buildNpcs, updateMarkers, ensureNamed } from './world/npcs';
import { updateTalkFrame } from './world/talkFrame'; // #211, #263
import { spiritBurst } from '../systems/spiritFx'; // v0.5.34
import { buildSigns, buildBossShrine, updateBossShrine } from './world/bossShrine'; // v0.5.34


interface Drop extends Phaser.Physics.Arcade.Image { itemId: string; qty: number; expireAt: number; rare: boolean; inst?: GearInstance; picking?: boolean; holdUntil?: number }
interface Shot { img: Phaser.GameObjects.Image; vx: number; vy: number; dieAt: number; m: Monster; spin?: number }
/** A Magician Path projectile in flight (v0.2.8). */
interface Bolt { kind: Fx.BoltKind; head: Phaser.GameObjects.Container; vx: number; vy: number; dir: number; mul: number; travelled: number }

/** Areas left to right: the order background loading follows. */
/** v0.5.34: `spirit` = damage from Spirit Attack (Soul Drain / Soul Crush); `drain` = heal 15% of it and restore MP for 6%. */
/** `magic`: v0.5.83, the strike scales off Magic Attack (Root Lash). */
interface StrikeOpt { aoe?: number; wide?: number; single?: boolean; burnS?: number; stun?: boolean; tint?: number; kbIf?: (m: Monster) => boolean; spirit?: boolean; drain?: boolean; magic?: boolean }

export class WorldScene extends Phaser.Scene {
  areaId = 'meadow_town';
  private fullToastAt = 0;
  geo!: AreaGeometry;
  groundY = 0;
  ground!: Phaser.GameObjects.Rectangle;
  player!: Phaser.Physics.Arcade.Sprite;
  controls!: Controls;
  monsters: Monster[] = [];
  drops!: Phaser.Physics.Arcade.Group;
  /** v0.5.3: the "↑" shown near a ladder (scenes/world/player.ts). */
  climbCue?: Phaser.GameObjects.Text;
  facing = 1;
  swingReadyAt = 0;
  npcs: { x: number; lift: number; id: string; role: string; name: string; marker?: Phaser.GameObjects.Text; puppet?: Puppet; clips: ClipSet }[] = [];
  /** v0.4.0: the Hero's rig (the physics sprite is hidden; this draws him). */
  heroPuppet?: Puppet;
  /** v0.4.3: the back-view climbing rig, and what the Hero is doing (sit, attack alternation, air time) */
  heroState: HeroState = newHeroState();
  lastMarkerAt = 0;
  wasMenu = false;
  /** v0.5.23: brief fade/hold on zone entry so GPU texture uploads settle before input unlocks. */
  entryHoldUntil = 0;
  private floatPool: Phaser.GameObjects.BitmapText[] = [];
  private saveTimer?: Phaser.Time.TimerEvent;
  private savePending = false;
  secrets: SecretSpot[] = []; // v0.5.36: hidden landmarks
  portals: { x: number; y: number; dir: string; arriveX: number; arriveY?: number; target?: string }[] = [];
  prompt!: Phaser.GameObjects.Text;
  promptBg!: Phaser.GameObjects.Graphics;
  sword!: Phaser.GameObjects.Image;
  glow!: Phaser.GameObjects.Graphics;
  lastSave = 0;
  lastCombatAt = 0;
  knockUntil = 0;
  /** v0.5.17: on the ground the Hero stands still for a basic swing until this time (Game.now) */
  swingLockUntil = 0;
  /** v0.5.18: facing is locked until this time (Game.now); dash state; basic chain; kept skill press */
  faceLockUntil = 0;
  dashUntil = 0;
  /** v0.5.21a: the hurt blink ends here (Game.now); climb re-grab is blocked until here (scene time) */
  hurtFlashUntil = 0;
  climbCooldownUntil = 0;
  dashReadyAt = 0;
  dashDir = 1;
  chainStep = -1;
  lastBasicAt = 0;
  bufSkill: { id: string; until: number } | null = null;
  walkT = 0;
  playerBaseScale = { x: 1, y: 1 };
  burns: { m: Monster; perTick: number; next: number; until: number }[] = [];
  shots: Shot[] = [];
  bolts: Bolt[] = [];
  chestX: number | null = null;
  chestImg?: Phaser.GameObjects.Image;
  postX: number | null = null;
  postImg: Phaser.GameObjects.Image | null = null;
  postTimers: Phaser.Time.TimerEvent[] = [];
  lastQuestAt = 0;
  private lastDeclutterAt = 0;
  pendingAttack = false;
  /** v0.2.6: the readyAt of the cooldown we already showed a banner for (so a mash stays quiet). */
  cdBanner: Record<string, number> = {};
  platformGroup!: Phaser.Physics.Arcade.StaticGroup;
  /** v0.3.0 solid terrain steps. */
  blockGroup!: Phaser.Physics.Arcade.StaticGroup;
  /** v0.3.0 ladders, ropes and vines (px; top/bottom are feet heights). */
  /** v0.5.2: NPC / Storage / Post name labels, hidden while the "E:" prompt would cover them. */
  worldLabels: Phaser.GameObjects.Text[] = [];
  climbs: { x: number; top: number; bottom: number; kind: string }[] = [];
  /** The climb the player is on, if any. */
  climbing: { x: number; top: number; bottom: number; kind: string } | null = null;
  /** Down + jump: one-way ledges let the player through until this time. */
  dropUntil = 0;
  /** Arrival height (px, feet) from a portal on a ledge. */
  arriveY?: number;

  constructor() { super('World'); }

  init(data: { area?: string; x?: number; y?: number }) {
    const want = data.area ? AREA_ALIAS[data.area] ?? data.area : undefined;
    this.areaId = want && AREAS[want] ? want : 'meadow_town';
    this.arriveY = data.y;
    this.climbs = [];
    this.worldLabels = [];
    this.climbing = null;
    this.geo = AREAS[this.areaId];
    Game.player.area = this.areaId;
    markVisited(Game.player, this.areaId); // v0.5.29: fast travel stops
    if (data.x !== undefined) Game.player.x = data.x;
    this.monsters = [];
    this.npcs = [];
    this.portals = [];
    this.secrets = [];
    this.shots = [];
    this.bolts = [];
    this.burns = [];
    this.chestX = null;
    this.chestImg = undefined;
    this.postX = null;
    this.postImg = null;
    this.postTimers = [];
  }

  /** v0.4.3: only this area's rigs load before play; the other areas' load in the background (see `create`). */
  preload() {
    entryPhase('teardown', this.areaId); // v0.5.95: zone-entry timing (perf report only)
    // v0.5.45: the big sky/hill pictures load per area, not all at boot; ones outside this area and its neighbours are freed
    // (v0.5.86: the neighbours behind its portals, warmup.ts). v0.5.95: first, as queueBackdrops resets the loader's claims.
    evictBackdrops(this, keepBackdrops(this.areaId));
    queueBackdrops(this, areaBackdrops(this.areaId));
    queueRigs(this, rigsForArea(this.areaId)); preloadSolhaven(this, this.areaId); preloadChapel(this, this.areaId);
    preloadWindcrest(this, this.areaId); preloadDistantBeacon(this, this.areaId); // v0.5.104
  }

  create() {
    entryPhase('load', this.areaId);
    const W = this.geo.widthTiles * TILE;
    // v0.3.0: tall areas (vertical levels) scroll up; the base ground is always at the bottom.
    const H = Math.ceil(Math.max(VIEW_H, (this.geo.heightTiles ?? 0) * TILE));
    this.groundY = H - GROUND_H;
    // v0.5.86: the camera's background was a full-screen quad drawn under an opaque sky picture every frame. The canvas clear
    // (free on the GPU) takes the area's sky colour instead, so anything uncovered still shows exactly that colour.
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    const sky = Phaser.Display.Color.IntegerToRGB(this.geo.sky);
    (this.game.config.backgroundColor as Phaser.Display.Color).setTo(sky.r, sky.g, sky.b, 255);
    this.physics.world.setBounds(0, 0, W, H);
    this.physics.world.gravity.y = ASSUME.gravity;
    this.cameras.main.setBounds(0, 0, W, H);
    // v0.4.0: zoom the world to a 1920x1080 screen (view.ts).
    this.cameras.main.setZoom(ZOOM);
    this.cameras.main.scrollY = restScrollY(H);
    // v0.5.0: no pixel rounding: at 3.2x zoom it snapped the world and each puppet part to different steps (shimmer)
    this.cameras.main.roundPixels = false;

    const area = DB.areas[this.areaId];
    const { platforms, groundY } = buildTerrain(this, W, area);

    buildNpcs(this, groundY);
    buildSigns(this, groundY);
    buildBossShrine(this, groundY);

    // Player.
    const px = Phaser.Math.Clamp(Game.player.x, 40, W - 40);
    // Arrive on the portal's ledge, else on top of whatever solid ground is under x.
    const py = this.arriveY != null ? this.groundY - this.arriveY * TILE - 2 : groundY - groundAt(this.geo, px / TILE) * TILE - 2;
    this.player = this.physics.add.sprite(px, py, 'player.warrior').setOrigin(0.5, 1).setDepth(10);
    fitSlot(this, this.player, 'player.warrior');
    this.playerBaseScale = { x: this.player.scaleX, y: this.player.scaleY };
    applyBody(this.player, 'player.warrior');
    this.heroPuppet = undefined;
    buildHero(this);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.ground);
    this.physics.add.collider(this.player, this.blockGroup, undefined, () => !this.climbing);
    this.physics.add.collider(this.player, platforms, undefined, (pl, plat) => {
      if (this.climbing || Game.now < this.dropUntil) return false;
      const b = (pl as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.Body;
      const pb = (plat as Phaser.GameObjects.Rectangle).body as Phaser.Physics.Arcade.StaticBody;
      return b.velocity.y >= 0 && (b.bottom <= pb.top + 12 || b.prev.y + b.height <= pb.top + 6);
    });
    // v0.5.17: roundPixels false. `true` floored the scroll to whole world units (3.2 screen px) while the Hero is drawn
    // at sub-unit positions, so he vibrated against the parallax while walking and looked smooth once the camera clamped at the edge.
    this.cameras.main.startFollow(this.player, false, 0.12, 0.12, 0, 60);
    this.sword = fitSlot(this, this.add.image(0, 0, 'fx.sword').setDepth(11).setVisible(false).setOrigin(0.5, 0.9), 'fx.sword');
    this.glow = this.add.graphics().setDepth(9);

    // Monsters (types + counts from map_layout.spawn_counts).
    if (!this.geo.safe && area) {
      // v0.3.0: each zone sits on one level; its mobs patrol that surface only.
      for (const [mid, count] of Object.entries(area.spawns)) {
        const zones = this.geo.spawnZones[mid];
        if (!zones || skipSpawn(this.areaId, mid) || skipWindcrestSpawn(Game.player, this.areaId, mid)) continue; // v0.5.74: no Forest Shrine Wraiths before the altar is relit; v0.5.104: the Elder Cairn sleeps until its quest
        const counts = splitCount(zones, count);
        zones.forEach((z, zi) => {
          const b = zoneBounds(this.geo, z);
          const n = counts[zi];
          for (let i = 0; i < n; i++) {
            const xt = b.x0 + ((b.x1 - b.x0) * (i + 0.5)) / n + (Math.random() - 0.5) * Math.min(2, (b.x1 - b.x0) / n);
            this.spawnMonster(mid, xt * TILE, [b.x0 * TILE, b.x1 * TILE], { y: b.y, ledge: b.ledge, fly: z.fly });
          }
        });
      }
      ensureNamed(this);
    }

    this.climbCue = undefined; // the old text died with the previous scene run
    this.drops = this.physics.add.group();
    this.physics.add.collider(this.drops, this.ground);
    this.physics.add.collider(this.drops, platforms);
    this.physics.add.collider(this.drops, this.blockGroup);
    buildAmbient(this);
    buildSecrets(this);
    initColdAltar(this); // v0.5.74: after buildSecrets, so the altar spot exists when the lit state is drawn
    initWindcrest(this, groundY); // v0.5.104: Tomas arrives, the shelter lights, the Elder Cairn wakes, the beacon

    // v0.5.9: small dark rounded tag (drawn by drawPromptTag) with bold cream text at name-label size and an "E" key-cap.
    this.promptBg = this.add.graphics().setDepth(29).setVisible(false);
    this.prompt = this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '12px', fontStyle: 'bold', color: '#fff6c2' })
      .setOrigin(0.5, 1).setScale(NAME_K * 1.12 / ZOOM).setDepth(30).setVisible(false);

    this.controls = new Controls(this);
    const onUse = (id: string) => this.useItem(id);
    const onKb = (on: boolean) => {
      const kb = this.input.keyboard!;
      kb.enabled = on;
      if (on) kb.enableGlobalCapture(); else { kb.disableGlobalCapture(); kb.resetKeys(); }
    };
    const onSlap = (dmg: number) => maraSlap(this, dmg);
    Game.events.on('use-item', onUse);
    Game.events.on('keyboard', onKb);
    Game.events.on('mara-slap', onSlap);
    Game.scene = this;
    // v0.5.0 walk shake: update() runs BEFORE Arcade moves the sprite, so the puppet was drawn one physics step behind the
    // camera (which follows after). Draw it on POST_UPDATE, after the sprite has moved, so body, puppet and camera agree.
    const drawPuppets = (_t: number, delta: number) => updatePuppets(this, delta);
    this.events.on('postupdate', drawPuppets);
    this.events.once('shutdown', () => {
      this.events.off('postupdate', drawPuppets);
      Game.events.off('use-item', onUse);
      Game.events.off('keyboard', onKb);
      Game.events.off('mara-slap', onSlap);
      if (this.savePending) { this.savePending = false; Game.save(); }
      this.saveTimer?.remove(false);
      this.saveTimer = undefined;
      this.floatPool = [];
      this.monsters.forEach((m) => m.destroy());
      this.monsters = [];
    });
    if (Game.consoleOpen) onKb(false);

    // v0.5.23: pre-allocate floating combat text pool so combat hits never create/destroy Text textures.
    this.floatPool = [];
    for (let i = 0; i < 16; i++) {
      this.floatPool.push(makeHitText(this));
    }
    // v0.5.28: keep the screen black and input held until the area's own rigs have been drawn and frames are smooth again
    // then fade in. Capped at ENTRY_CAP_MS.
    // v0.5.33: every rig is already uploaded behind the title (BootScene), so there is nothing to wait for: a short hold, never seconds.
    const ENTRY_CAP_MS = 400, MIN_HOLD_MS = 150, SMOOTH_FRAMES = 2;
    const entryAt = this.time.now;
    this.entryHoldUntil = entryAt + ENTRY_CAP_MS;
    this.cameras.main.fadeOut(1, 0, 0, 0);
    let smooth = 0, revealed = false;
    const reveal = () => {
      if (revealed || !this.sys?.isActive()) return;
      revealed = true;
      this.events.off('update', warmFrames);
      this.entryHoldUntil = this.time.now + 240;
      this.cameras.main.fadeIn(220, 0, 0, 0);
      entryPhase('hold');
    };
    const warmFrames = (_t: number, dt: number) => {
      // the stall frames (> 80 ms) reset the count: only a run of quick frames means the uploads are done
      smooth = dt < 80 ? smooth + 1 : 0;
      if (smooth >= SMOOTH_FRAMES && this.time.now - entryAt >= MIN_HOLD_MS) reveal();
    };
    this.events.on('update', warmFrames);
    this.time.delayedCall(ENTRY_CAP_MS, reveal);
    // v0.5.86: the zones behind this area's portals warm up in the background once it is shown (warmup.ts; rigs are all loaded at boot)
    warmNeighbors(this, () => revealed);

    Game.areaId = this.areaId;
    playMusic(this.areaId); // v0.5.20
    Game.events.emit('area', DB.areas[this.areaId]?.name ?? this.areaId);
    Game.changed();
    Game.save();
    entryPhase('create');
  }

  /** opts.y: surface height in tiles (default: the solid ground under x). ledge: patrol only that surface. fly: hover tiles. */
  spawnMonster(id: string, x: number, patrol?: [number, number], opts: { y?: number; ledge?: boolean; fly?: number } = {}): Monster | null {
    const def = DB.monsters[id];
    if (!def) return null;
    const cx = Phaser.Math.Clamp(x, 40, this.geo.widthTiles * TILE - 40);
    const yt = spawnHeight(this.geo, cx / TILE, opts.y);
    const sy = opts.y != null ? this.groundY - yt * TILE - 2 : this.groundY + 4 - yt * TILE;
    const m = createMonster(this, def, cx, sy, patrol, { ledge: opts.ledge, fly: opts.fly, arena: this.geo.arena, camp: this.geo.camp, terrain: { geo: this.geo, groundY: this.groundY + 4 } });
    m.strikePlayer = (mult, fromX) => this.monsterSwings(m, fromX, false, mult);
    m.setDepth(8);
    this.physics.add.collider(m, this.ground);
    this.physics.add.collider(m, this.blockGroup);
    // v0.2.6: mobs can stand on (and jump up to) the same one-way ledges as the player.
    this.physics.add.collider(m, this.platformGroup, undefined, (mob, plat) => {
      const b = (mob as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.Body;
      const pb = (plat as Phaser.GameObjects.Rectangle).body as Phaser.Physics.Arcade.StaticBody;
      return b.velocity.y >= 0 && (b.bottom <= pb.top + 16 || b.prev.y + b.height <= pb.top + 6);
    });
    this.monsters.push(m);
    // v0.5.54: a boss / named mob killed within its respawn window stays down across area changes and reloads (wall clock).
    const killedAt = Game.player?.respawns?.[id];
    if (killedAt && isSlowRespawn(def)) {
      const left = killedAt + def.respawn_s * 1000 - Date.now();
      if (left > 0 && left <= def.respawn_s * 1000) m.restDead(left);
    }
    return m;
  }

  /** v0.4.3: spawn once the mob's rig is loaded (F2 and the console), so it never shows up as an old sprite. */
  spawnReady(id: string, x: number): Promise<Monster | null> {
    return ensureRigs(this, rigsForMob(id)).then(() => (this.sys.isActive() ? this.spawnMonster(id, x) : null));
  }

  // ───────────────────────────── loop ─────────────────────────────
  update(time: number, delta: number) {
    Game.now = time;
    // v0.5.21a: opt-in frame-time collector (no-op unless `?perf=1` / `perf on`)
    perfFrame(delta, () => ({
      area: this.areaId, moving: Math.abs((this.player?.body as Phaser.Physics.Arcade.Body | undefined)?.velocity.x ?? 0) > 8,
      climbing: !!this.climbing, combat: time - this.lastCombatAt < 3000, mobs: this.monsters.filter((m) => m.alive).length,
    }), this.areaId); // v0.5.91: per-zone fps / worst frame
    updateTalkFrame(this); // #263: place the dialogue box so the speaker stays visible (the camera never moves)
    const p = Game.player;
    const menu = Game.menuOpen || Game.consoleOpen || Game.debugOpen || time < this.entryHoldUntil;
    // v0.2.7: a key that closed a window (E) must not also act in the world on the next frame.
    if (menu) this.wasMenu = true;
    else if (this.wasMenu) { this.wasMenu = false; this.controls.clear(); }

    // v0.2.3: Rage tint is driven by the live buff (Date.now()), so a leftover red
    // tint cannot stick after the buff ends or after a scene restart.
    if (this.player) {
      if (!Game.dead && this.buffActive('rage')) this.player.setTint(0xff9a9a);
      else this.player.clearTint();
    }

    playerInput(this, time, delta, menu);
    updateHint(this);
    this.dropsFrame = -1; // v0.5.54: nearbyDrops() is computed once per frame (cache cleared here)
    if (!Game.dead && !menu) for (const d of this.nearbyDrops()) if (!d.picking && this.autoPicks(d)) this.pickupDrop(d);

    if (!Game.dead) {
      p.mp = Math.min(P.maxMp(p), p.mp + (P.mpRegenPerSec(p) * (this.buffActive('spirit_flow') ? Sk.spiritFlow(Sk.rankOf(p, 'spirit_flow')).regenMul : 1) * delta) / 1000); // v0.5.34 Spirit Flow
      regen(this, time, delta);
    }

    this.player.setAlpha(Game.now < this.hurtFlashUntil && !Game.dead ? (Math.floor(time / 80) % 2 ? 0.35 : 1) : 1);

    const target = { x: this.player.x, y: this.player.y, halfW: SPRITES['player.warrior'].w * 0.4, targetable: !Game.dead };
    // v0.5.54: idle mobs more than 1.5 view-widths from the camera sleep (no AI, no body); they wake inside 1.3
    const view = this.cameras.main.worldView, camX = view.centerX;
    for (const m of this.monsters) {
      const far = Math.abs(m.x - camX);
      if (m.asleep) { if (far > view.width * 1.3) continue; m.wake(); }
      else if (m.alive && far > view.width * 1.5 && m.state === 'idle') { m.updatePuppet(delta); m.drawUi(); m.sleep(); if (m.asleep) continue; }
      m.updatePuppet(delta);
      const a = m.tick(time, target);
      if (a === 'swing') this.monsterSwings(m);
      else if (a === 'shoot') fireShot(this, m);
      // v0.2.6: a mob that is in combat bumps for 40% of a swing when its body touches the player.
      else if (!Game.dead && m.alive && m.engaged && !CONTACT.noBump.includes(m.def.id) && this.touching(m)) this.monsterSwings(m, m.x, true);
    }
    // v0.5.21d: label overlap only needs ~10 Hz
    if (time - this.lastDeclutterAt > 100) { this.lastDeclutterAt = time; declutterMobLabels(this.monsters, this.player.x, Date.now()); }
    updateShots(this, time, delta);
    this.updateBolts(delta);
    this.tickBurns(time);
    this.tickSkillBuffer();

    for (const d of this.drops.getChildren() as Drop[]) if (time > d.expireAt) d.destroy();
    if (!Game.dead && !menu && time - this.lastQuestAt > 350) {
      this.lastQuestAt = time;
      Q.checkPlace(p, this.areaId, this.player.x / TILE);
      Q.tick(p);
      ensureNamed(this);
    }
    updateMarkers(this, time);
    updateBossShrine(this);
    this.updatePrompt();
    updateSecrets(this);
    if (this.chestImg) {
      const ck = Game.storageOpen ? 'deco.chest_open' : 'deco.chest';
      if (this.chestImg.texture.key !== ck) this.chestImg.setTexture(ck); // v0.5.21d
    }
    p.x = this.player.x;
    if (time - this.lastSave > ASSUME.autosaveMs) { this.lastSave = time; this.saveLater(); }
  }

  // ─────────────────────────── combat ───────────────────────────
  buffActive(id: string) { return (Game.buffs[id] ?? 0) > Date.now(); }

  /**
   * v0.5.18: `o.chain` = the F / Z attack (3-hit chain: slash, slash, smash_v2 finisher); `o.dir` = an up attack, or a down-strike in the air.
   * No swing root any more (`?combat=classic` brings it back): he keeps his momentum and only his facing is locked for a moment.
   */
  trySwing(mult: number, mpCost: number, kind: 'basic' | 'power_strike', o: { chain?: boolean; dir?: 'up' | 'down' } = {}): boolean {
    const p = Game.player;
    const now = Game.now;
    const classic = classicCombat();
    const atkSpeed = this.buffActive('mint_sprig') ? 1 + (consumableEffect('mint_sprig').buff?.speedPct ?? 0) / 100 : 1;
    if (now < this.swingReadyAt) return false;
    if (p.mp < mpCost) { Game.toast('Not enough MP', 'warn'); this.swingReadyAt = now + 300; return false; }
    p.mp -= mpCost;
    const interval = P.attackIntervalMs(p) / atkSpeed;
    let recovery = interval, clip: string | undefined, kbMul = 1;
    if (kind === 'basic' && !classic) {
      if (o.dir) { clip = o.dir === 'up' ? HERO_MORE.attackUp : 'smash_v2'; this.chainStep = -1; }
      else if (o.chain) {
        const step = nextChainStep(this.chainStep, now - this.lastBasicAt, interval);
        this.chainStep = step; this.lastBasicAt = now;
        clip = step === COMBAT.chainLength - 1 ? 'smash_v2' : 'slash';
        if (step === COMBAT.chainLength - 1) kbMul = COMBAT.finisherKb;
        recovery = chainRecoveryMs(step, interval);
        playSfx(step === 0 ? 'swing_1' : step === 1 ? 'swing_2' : 'swing_finisher');
      }
    }
    if (kind === 'basic' && (!clip || clip === 'slash') && isTwoHanded(wornWeaponId())) clip = 'smash_v2'; // v0.5.33: 2H = smash only
    if (kind === 'power_strike') playSfx('swing_finisher');
    else if (kind === 'basic' && (o.dir || classic || !o.chain)) playSfx('swing_1'); // v0.5.20: up/down attacks, classic and non-chain swings
    this.swingReadyAt = now + recovery;
    if (kind === 'basic') {
      if (classic) this.swingLockUntil = now + SWING_LOCK_MS; // v0.5.17: grounded, he stands still for the swing
      else this.faceLockUntil = now + COMBAT.faceLockMs;
    } else if (!classic) this.faceLockUntil = now + COMBAT.faceLockMs;
    this.lastCombatAt = now;
    const facing = this.facing;
    // Damage lands on the impact frame, called from inside the animation: the basic smash coming down,
    // or the axe cut going level, so the visual and the hit cannot disagree.
    this.swingFx(kind, () => this.resolveSwing(mult, kind, facing, { dir: o.dir, kbMul }), clip);
    return true;
  }

  /** Hit detection at the moment the slash/smash connects. */
  private resolveSwing(mult: number, kind: 'basic' | 'power_strike', facing: number, o: { dir?: 'up' | 'down'; kbMul?: number } = {}): void {
    if (Game.dead || !this.player) return;
    const p = Game.player;
    let best: Monster | null = null;
    let bestD = Infinity;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const py = this.player.y; // feet (mobs too: m.y is their feet)
      let dx = (m.x - this.player.x) * facing;
      if (o.dir === 'up') { // v0.5.18: a box overhead
        const r = COMBAT.upReach;
        if (Math.abs(dx) > r.dx + m.halfW || m.y < py - r.dyMax || m.y - m.displayHeight > py - r.dyMin) continue;
        dx = Math.abs(dx);
      } else if (o.dir === 'down') { // a box under his feet
        const r = COMBAT.downReach;
        if (Math.abs(dx) > r.dx + m.halfW || m.y < py - 20 || m.y - m.displayHeight > py + r.below) continue;
        dx = Math.abs(dx);
      } else {
        const reach = ASSUME.meleeReach + m.halfW;
        if (dx < -18 || dx > reach || Math.abs(m.y - this.player.y) > 60) continue;
      }
      if (dx < bestD) { bestD = dx; best = m; }
    }
    if (!best) {
      if (this.postInMelee()) { this.hitPost(mult, kind); playSfx('hit'); }
      else playSfx('miss');
      return;
    }
    const hitX = best.x, hitY = best.y - best.displayHeight * 0.45;
    if (!rollHit(P.accuracy(p), best.feel.eva, p.level, best.def.level)) {
      this.floatText(...this.hitXY(best), 'MISS', '#c8c8c8', 11);
      playSfx('miss');
      return;
    }
    const atk = Pa.meleeAttack(p); // v0.5.84: + Spot Weakness / Hunter's Spirit
    const rageAtk = this.rageAtkBonus(p, atk); // v0.5.75: % of attack
    const { dmg, crit } = computeHit(atk + rageAtk, mult, best.def.defense, P.critChance(p), 0, p.level, best.def.level);
    this.floatText(...this.hitXY(best), `${dmg}`, crit ? '#ffcf33' : '#ffffff', crit ? 15 : 12);
    playSfx(crit ? 'crit' : 'hit');
    const feel = ATTACK_FEEL[kind];
    if (best.hurt(dmg, this.player.x, feel.kb * (o.kbMul ?? 1), feel.hitstunMs)) this.onKill(best);
    Fx.hitSparks(this, hitX, hitY, crit);
    // v0.5.18: a down-strike that lands bounces him up (0.8x a jump)
    if (o.dir === 'down') (this.player.body as Phaser.Physics.Arcade.Body).setVelocityY(-ASSUME.jumpVelocity * COMBAT.downBounce);
    if (kind === 'power_strike') {
      Fx.impactFlash(this, hitX, hitY, 0xffe066, 34);
      Fx.hitStop(this, crit ? Fx.FX.hitstopSmash + 20 : Fx.FX.hitstopSmash);
    } else {
      Fx.hitStop(this, crit ? Fx.FX.hitstopCrit : Fx.FX.hitstopBasic);
      if (crit) { Fx.impactFlash(this, hitX, hitY, 0xffe066, 24); }
    }
  }

  /** v0.5.2: y of the Hero's feet (the skill sheets' pivot), on the ground or a ledge. */
  feetY(): number { return (this.player.body as Phaser.Physics.Arcade.Body).bottom; }

  private swingFx(kind: string, onImpact?: () => void, force?: string) {
    const clip = heroAttack(this, Math.max(0, this.swingReadyAt - Game.now), kind === 'power_strike' ? 'smash_v2' : force); // trySwing has just set the ready time = this attack's interval
    const s = this.sword;
    this.tweens.killTweensOf(s);
    this.tweens.killTweensOf(this.player);
    this.player.setScale(this.playerBaseScale.x, this.playerBaseScale.y);
    const ox = this.player.x;
    const oy = this.player.y - 26;
    const reach = ASSUME.meleeReach;
    if (kind === 'power_strike') {
      // v0.2.6: a forward axe cut from the rear hip; the body steps into the blow.
      s.setVisible(false);
      // v0.5.2: the painted sheet plays with the heavy swing (smash_v2): its hit frame meets the clip's `hit` event, where damage lands
      const pup = this.heroPuppet, hitAt = pup?.eventAt('smash_v2', 'hit') ?? -1;
      if (pup && hitAt >= 0 && hasSkillSheet(this, 'power_strike') && smashImpact(this, pup, 'smash_v2', onImpact)) {
        playSkillSheet(this, 'power_strike', ox, this.feetY(), this.facing, Math.max(0, hitAt - hitMs('power_strike')));
      } else Fx.axeSwing(this, ox, oy, this.facing, reach, this.groundY + 4, onImpact);
      const pb = this.player.body as Phaser.Physics.Arcade.Body;
      // v0.5.18: the step into the blow only when standing; a running Hero keeps his run speed
      if (classicCombat() || (pb.blocked.down && Math.abs(pb.velocity.x) < 8)) {
        this.knockUntil = Game.now + 110;
        pb.setVelocityX(this.facing * 150);
      }
      this.tweens.add({
        targets: this.player,
        scaleX: this.playerBaseScale.x * 1.1,
        scaleY: this.playerBaseScale.y * 0.95,
        duration: Fx.FX.axeWindupMs + Fx.FX.axeImpactMs * 0.6,
        yoyo: true,
        ease: 'Cubic.easeIn',
        onComplete: () => this.player.setScale(this.playerBaseScale.x, this.playerBaseScale.y),
      });
      return;
    }
    if (kind === 'basic') {
      // v0.2.9: the normal attack is a wide gray crescent swept in front of the Hero, reaching the real melee range (70 px).
      s.setVisible(false);
      // v0.4.4 r2: the arc is a trail built from the drawn blade (bladeFx), and the impact fires on the clip's hit event as drawn
      const pup = this.heroPuppet;
      // v0.4.5: smash_v2 has its smear painted in; only the impact (spark, dust, damage) is timed on its hit event
      const started = pup && (clip === 'slash' || clip === HERO_MORE.attackUp ? bladeTrail(this, pup, clip, onImpact) : clip === 'smash_v2' && smashImpact(this, pup, clip, onImpact));
      if (!started) {
        Fx.sideSlash(this, ox, oy, this.facing, { reach, duration: Fx.FX.basicMs, onImpact });
      }
      // v0.5.18: a small forward step, only when standing
      const bb = this.player.body as Phaser.Physics.Arcade.Body;
      if (!classicCombat() && bb.blocked.down && Math.abs(bb.velocity.x) < 8) { this.knockUntil = Game.now + COMBAT.stepMs; bb.setVelocityX(this.facing * COMBAT.stepVx); }
      this.tweens.add({
        targets: this.player,
        scaleX: this.playerBaseScale.x * 1.06,
        scaleY: this.playerBaseScale.y * 0.97,
        duration: Math.floor(Fx.FX.basicMs * 0.45),
        yoyo: true,
        ease: 'Sine.easeInOut',
        onComplete: () => this.player.setScale(this.playerBaseScale.x, this.playerBaseScale.y),
      });
      return;
    }
    // Skills draw their own FX in castStrike; keep a short body punch so the character reacts.
    s.setVisible(false);
    this.tweens.add({
      targets: this.player,
      scaleX: this.playerBaseScale.x * 1.05,
      scaleY: this.playerBaseScale.y * 0.97,
      duration: 70,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onComplete: () => this.player.setScale(this.playerBaseScale.x, this.playerBaseScale.y),
    });
  }

  useHotbar(slot: number) {
    const id = Sk.barOf(Game.player)[slot];
    if (!id) { Game.toast('Empty slot — bind a skill or a potion from K or I', 'info'); return; }
    if (Sk.isHotbarSkill(id)) this.useSkill(id);
    else if (Sk.isHotbarItem(id)) {
      const p = Game.player;
      const before = p.inventory[id] ?? 0;
      this.useItem(id);
      // Welcome to Sunfield: a berry eaten from the first consumable slot
      if ((p.inventory[id] ?? 0) < before && (id === 'strawberry' || id === 'blueberry')) Q.onAction(p, 'eat_berry', slot);
    }
    else Game.toast('Empty slot', 'info');
  }

  /** v0.5.59: key still held: recast a hotbar skill once it is ready and castable (silent: no toasts, no buffering). Potions never repeat. */
  holdRecast(slot: number): void {
    const id = Sk.barOf(Game.player)[slot];
    if (!id || !Sk.isHotbarSkill(id) || Game.dead) return;
    const s = Sk.skill(id);
    if (!s || !Sk.isActive(Game.player, id)) return;
    if ((Game.cooldowns[id] ?? 0) > Date.now() || Game.now < this.swingReadyAt || Game.player.mp < s.mp_cost) return;
    this.useSkill(id, true);
  }

  /** v0.5.18: a skill press up to 150 ms early is kept and fires the moment it is ready (`buffered` = this is that retry). */
  useSkill(id: string, buffered = false): boolean {
    const s = Sk.skill(id);
    const p = Game.player;
    const now = Date.now();
    if (!s || !Sk.known(p, id)) { Game.toast('Skill not learned yet — visit Calden', 'warn'); return false; }
    if (!Sk.gateOk(p, id)) { Game.toast(Sk.unlockStatus(p, s).reason ?? 'Locked', 'warn'); return false; } // v0.5.84: kept ranks, inactive
    const readyAt = Game.cooldowns[id] ?? 0;
    if (readyAt > now) {
      if (!buffered && !classicCombat() && bufferable(readyAt - now)) { this.bufSkill = { id, until: now + (readyAt - now) + 60 }; return false; }
      // v0.2.6: no queue. A press on cooldown is ignored and silent, except one banner per cooldown
      // when more than 5 seconds remain (Rage's 60 s, Soul Guard's 30 s).
      if (readyAt - now > 5000 && this.cdBanner[id] !== readyAt) {
        this.cdBanner[id] = readyAt;
        Game.toast(`${s.name} is on cooldown`, 'warn');
      }
      return false;
    }
    if (p.mp < s.mp_cost) {
      Game.toast('Not enough MP', 'warn');
      return false;
    }

    const kind = (['power_strike', 'earthbreaker', 'flame_cleave'].includes(id) ? id : 'basic') as keyof typeof ATTACK_FEEL;
    const mul = Sk.damageMul(id, Sk.rankOf(p, id));
    let ok = false, melee = false;
    if (id === 'rage') {
      p.mp -= s.mp_cost;
      this.lastCombatAt = Game.now;
      Game.buffs.rage = now + (s.duration_s ?? 60) * 1000;
      const rg = Sk.rageNumbers(p);
      Game.toast(`Rage! +${rg.atkPct}% melee attack, -${rg.defPct}% defense for ${s.duration_s}s`, 'info');
      Fx.rageBurst(this, this.player.x, this.player.y - 22);
      ok = true;
    } else if (id === 'soul_guard') {
      p.mp -= s.mp_cost;
      this.lastCombatAt = Game.now;
      Game.shield = Sk.shieldAmount(p);
      Game.buffs.soul_guard = now + (s.duration_s ?? 20) * 1000;
      Game.toast(`Soul Guard: ${Game.shield} HP shield`, 'info');
      ok = true;
    } else if (id === 'mana_shield') {
      p.mp -= s.mp_cost;
      this.lastCombatAt = Game.now;
      const dur = s.duration_s ?? 30;
      Game.buffs.mana_shield = now + dur * 1000;
      Game.manaShield = Sk.manaShieldAmount(p); // v0.5.75: a shield layer on top of HP
      Game.toast(`Mana Shield: ${Game.manaShield} shield for ${dur}s`, 'info');
      Fx.wardBurst(this, this.player.x, this.player.y - 22);
      ok = true;
    } else if (id === 'magic_bolt' || id === 'fire_bolt' || id === 'thorn_volley' || id === 'chain_spark') {
      ok = this.castBolt(id, mul, s.mp_cost, s.duration_s ?? 0);
    } else if (id === 'earthbreaker') {
      ok = this.castStrike(mul, s.mp_cost, 'earthbreaker', { aoe: 90, stun: true });
    } else if (id === 'flame_cleave') {
      ok = this.castStrike(mul, s.mp_cost, 'flame_cleave', { wide: SEARING_REACH, single: true, burnS: s.duration_s ?? 3 }); // v0.5.90: Searing Slash, one target
    } else if (id === 'root_lash') {
      ok = this.castStrike(mul, s.mp_cost, 'root_lash', { wide: 110, tint: 0x5a8a3a, magic: true, kbIf: (m) => !m.def.is_boss });
    } else if (id === 'soul_drain') {
      ok = this.castStrike(mul, s.mp_cost, 'soul_drain', { wide: 95, spirit: true, drain: true });
    } else if (id === 'soul_crush') {
      ok = this.castStrike(mul, s.mp_cost, 'soul_crush', { aoe: 80, spirit: true, stun: true });
    } else if (id === 'spirit_flow') {
      p.mp -= s.mp_cost;
      this.lastCombatAt = Game.now;
      Game.buffs.spirit_flow = now + (s.duration_s ?? 60) * 1000;
      const f = Sk.spiritFlow(Sk.rankOf(p, id));
      Game.toast(`Spirit Flow: MP regen x${f.regenMul.toFixed(1)}, +${f.dmgPct}% spirit damage for ${s.duration_s}s`, 'info'); // v0.5.84
      spiritBurst(this, this.player.x, this.player.y - 22, 'flow');
      ok = true;
    } else if (id === 'dig_in') {
      p.mp -= s.mp_cost;
      this.lastCombatAt = Game.now;
      const ms = Sk.digInWindowMs(p);
      Game.buffs.dig_in = now + ms; // wall clock, same as buffActive
      const dn = Sk.digInNumbers(p);
      Game.toast(`Dig In! +${dn.defPct}% defense, ${dn.kbResistPct}% less knockback for ${Math.round(ms / 1000)}s`, 'info');
      Fx.digStamp(this, this.player.x, this.groundY);
      ok = true;
    } else {
      melee = true;
      ok = this.trySwing(mul, s.mp_cost, kind === 'power_strike' ? 'power_strike' : 'basic');
    }
    if (ok && !melee) playSfx('cast'); // v0.5.20: buffs, bolts and strikes (melee swings play their own swing sound)
    // A press while a swing is still recovering is "not ready": ignored (classic) or, v0.5.18, kept if it is within 150 ms of ready.
    if (ok) Game.cooldowns[id] = now + Sk.cooldownFor(p, id); // v0.5.33 two-hander, v0.5.84 Light Footed (shared with the HUD)
    else if (!buffered && !classicCombat() && bufferable(this.swingReadyAt - Game.now)) this.bufSkill = { id, until: now + (this.swingReadyAt - Game.now) + 60 };
    Game.changed();
    return ok;
  }

  /** v0.5.18: per frame, fire a kept skill press once its cooldown and the swing recovery are over. */
  tickSkillBuffer(): void {
    const b = this.bufSkill;
    if (!b) return;
    if (Date.now() > b.until || Game.dead) { this.bufSkill = null; return; }
    if (Game.now >= this.swingReadyAt && (Game.cooldowns[b.id] ?? 0) <= Date.now()) { this.bufSkill = null; this.useSkill(b.id, true); }
  }

  // ───────────── Magician Path projectiles (v0.2.8) ─────────────
  /** Throw a bolt, a thorn volley or a spark from the hands. Damage lands when the projectile arrives. */
  private castBolt(kind: Fx.BoltKind, mul: number, mpCost: number, burnS: number): boolean {
    const p = Game.player;
    const now = Game.now;
    if (now < this.swingReadyAt) return false;
    if (p.mp < mpCost) { Game.toast('Not enough MP', 'warn'); this.swingReadyAt = now + 300; return false; }
    p.mp -= mpCost;
    this.swingReadyAt = now + 300;
    this.lastCombatAt = now;
    const facing = this.facing;
    // v0.5.18: Up / Down held while casting tilts the whole volley (Down only in the air: on the ground it crouches)
    const aim = classicCombat() ? 0 : aimDeg(this.controls.down('up'), this.controls.down('down'), (this.player.body as Phaser.Physics.Arcade.Body).blocked.down);
    const angles = (kind === 'thorn_volley' ? [-BOLT.thornFanDeg, 0, BOLT.thornFanDeg] : [0]).map((a) => a + aim);
    // v0.4.4: the Hero plays his cast clip; the spell appears at the sword tip on the clip's `cast` event
    const release = () => {
      if (Game.dead || !this.player) return;
      // fix round 1: leave from the sword tip as drawn this frame, so there is no gap between blade and bolt
      const tip0 = heroSwordTip(this) ?? { x: this.player.x + facing * BOLT_TIP.dx, y: this.player.y + BOLT_TIP.dy };
      // v0.5.0: spells leave at the belt line, so they hit sheep, crows and beetles instead of flying over them
      const tip = { x: tip0.x, y: this.player.y - BOLT_BELT };
      Fx.castFlash(this, kind, tip.x, tip.y);
      angles.forEach((deg, i) => {
        const launch = () => this.launchBolt(kind, mul, facing, deg, burnS, tip.x, tip.y);
        if (i === 0) launch(); else this.time.delayedCall(i * BOLT.thornStaggerMs, launch);
      });
    };
    if (!heroCast(this, release)) { this.swingFx(kind); release(); } // no rig or clip: the old instant throw
    return true;
  }

  private launchBolt(kind: Fx.BoltKind, mul: number, facing: number, angleDeg: number, burnS: number, x: number, y: number): void {
    if (Game.dead || !this.player) return;
    const a = Phaser.Math.DegToRad(angleDeg);
    const sp = BOLT.speed[kind];
    const vx = facing * Math.cos(a) * sp, vy = Math.sin(a) * sp;
    const head = Fx.boltHead(this, kind, x, y, Math.atan2(vy, vx));
    (head as Phaser.GameObjects.Container & { burnS?: number }).burnS = burnS;
    this.bolts.push({ kind, head, vx, vy, dir: facing, mul, travelled: 0 });
  }

  private updateBolts(delta: number): void {
    if (!this.bolts.length) return;
    this.bolts = this.bolts.filter((b) => {
      const dt = delta / 1000;
      b.head.x += b.vx * dt;
      b.head.y += b.vy * dt;
      b.travelled += Math.hypot(b.vx, b.vy) * dt;
      Fx.boltTick(this, b.kind, b.head, b.dir);
      for (const m of this.monsters) {
        if (!m.alive) continue;
        if (Math.abs(m.x - b.head.x) > m.halfW + BOLT.hitRadius) continue;
        if (b.head.y < m.y - m.displayHeight - 4 || b.head.y > m.y + 6) continue;
        this.boltHit(b, m);
        return false;
      }
      const gone = b.travelled > BOLT.range || b.head.y > this.groundY + 8 || b.head.x < 0 || b.head.x > this.geo.widthTiles * TILE;
      if (gone) {
        // out of range: the bolt fizzles into a few motes
        Fx.boltImpact(this, b.kind === 'fire_bolt' ? 'magic_bolt' : b.kind, b.head.x, b.head.y, false);
        playSfx('miss');
        b.head.destroy();
        return false;
      }
      return true;
    });
  }

  private boltHit(b: Bolt, m: Monster): void {
    const burnS = (b.head as Phaser.GameObjects.Container & { burnS?: number }).burnS ?? 0;
    const x = b.head.x, y = b.head.y;
    b.head.destroy();
    const out = this.skillHit(m, b.mul, b.kind, this.player.x, { burnS });
    Fx.boltImpact(this, b.kind, x, y, out.crit);
    if (out.landed) {
      Fx.hitStop(this, out.crit ? 56 : 36);
      if (b.kind === 'chain_spark') this.chainJump(m, b.mul, new Set([m]), BOLT.chainJumps);
    }
  }

  /** Chain Spark: leap from foe to foe, each jump a beat later and 25% weaker. */
  private chainJump(from: Monster, mul: number, seen: Set<Monster>, left: number): void {
    if (left <= 0) return;
    let best: Monster | null = null;
    let bd = Infinity;
    for (const m of this.monsters) {
      if (!m.alive || seen.has(m)) continue;
      const dx = Math.abs(m.x - from.x), dy = Math.abs(m.y - from.y);
      if (dx > BOLT.chainReachPx || dy > 90) continue;
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = m; }
    }
    if (!best) return;
    const next = best;
    seen.add(next);
    const x0 = from.x, y0 = from.y - from.displayHeight * 0.5;
    this.time.delayedCall(BOLT.chainDelayMs, () => {
      if (!next.alive || Game.dead) return;
      const x1 = next.x, y1 = next.y - next.displayHeight * 0.5;
      Fx.lightningLink(this, x0, y0, x1, y1);
      const m2 = mul * BOLT.chainFalloff;
      const out = this.skillHit(next, m2, 'chain_spark', x0);
      Fx.boltImpact(this, 'chain_spark', x1, y1, out.crit);
      this.chainJump(next, m2, seen, left - 1);
    });
  }

  /** One skill hit on one monster: hit roll, affinity, damage, knockback, burn. Used by projectiles. */
  private skillHit(m: Monster, mul: number, kind: keyof typeof ATTACK_FEEL, fromX: number, opt: { burnS?: number } = {}): { landed: boolean; crit: boolean } {
    const p = Game.player;
    const hitY = m.y - m.displayHeight * 0.45;
    if (!rollHit(P.accuracy(p), m.feel.eva, p.level, m.def.level)) { this.floatText(...this.hitXY(m), 'MISS', '#c8c8c8', 11); return { landed: false, crit: false }; }
    const aff = affinityOf(m.def.id, SKILL_SCHOOL[kind]);
    if (aff === 'immune') { this.floatText(...this.hitXY(m), 'Immune', '#9fd8ff', 11); m.provoke(); return { landed: false, crit: false }; }
    // issue #240: Rage is melee only, so projectile spells (Magic Bolt, Fire Bolt, Thorn Volley, Chain Spark) get none.
    let { dmg, crit } = computeHit(P.magicAttack(p), mul, m.def.defense, P.critChance(p), 0, p.level, m.def.level);
    if (aff === 'weak') { dmg = weakDamage(dmg); this.floatText(...this.hitXY(m, -20), 'Weak!', '#ff9a3a', 9); }
    dmg = Math.round(dmg * (1 + Sk.skillDamagePct(p, kind, this.buffActive('spirit_flow')) / 100)); // v0.5.12 Unique gear; v0.5.84 path passives, Spirit Flow
    const color = crit ? '#ffcf33' : aff === 'weak' ? '#ff9a3a' : ({ magic_bolt: '#cfe6ff', fire_bolt: '#ffb070', thorn_volley: '#b6ee86', chain_spark: '#a6ecff' } as Record<string, string>)[kind] ?? '#ffffff';
    this.floatText(...this.hitXY(m), `${dmg}`, color, crit ? 15 : aff === 'weak' ? 14 : 12);
    playSfx(crit ? 'crit' : 'hit');
    const feel = ATTACK_FEEL[kind];
    if (m.hurt(dmg, fromX, feel.kb, feel.hitstunMs)) this.onKill(m);
    else if (opt.burnS && m.alive) this.applyBurn(m, Math.max(1, Math.floor(dmg * 0.35)), opt.burnS);
    Fx.hitSparks(this, m.x, hitY, crit, Fx.BOLT_COLORS[kind as Fx.BoltKind]?.glow ?? 0xfff2c0);
    return { landed: true, crit };
  }

  /** Skill strike: Earthbreaker AoE, Root Lash / Soul Drain wide, Soul Crush burst; Searing Slash (`single`) one target. */
  private castStrike(mul: number, mpCost: number, kind: keyof typeof ATTACK_FEEL, opt: StrikeOpt): boolean {
    const p = Game.player;
    const now = Game.now;
    if (now < this.swingReadyAt) return false;
    if (p.mp < mpCost) { Game.toast('Not enough MP', 'warn'); this.swingReadyAt = now + 300; return false; }
    p.mp -= mpCost;
    this.swingReadyAt = now + 250;
    this.lastCombatAt = now;
    const facing = this.facing;
    this.swingFx(kind);
    // v0.5.2: the painted sheets (feet pivot, belt height); the code-drawn effects stay as the fallback without the art
    if (opt.single) {
      // v0.5.90 (issue #251): Searing Slash picks its one target now and the fiery slash lands on it; the burn stays on it
      const target = pickSearingTarget(this.monsters, this.player.x, this.player.y, facing, opt.wide);
      // PR #252: centred on the hit mob's drawn mid-body (y is its feet, visH its drawn height); no target: weapon height in front
      if (target) playSearingSlash(this, target.x, target.y - target.visH * 0.5, facing, target.visH);
      else playSearingSlash(this, this.player.x + facing * 40, this.feetY() - 22, facing);
      this.time.delayedCall(SEARING_HIT_MS, () => this.resolveStrike(mul, kind, facing, opt, { targets: target ? [target] : [], post: true }));
      return true; // spent MP even if nobody was in range
    }
    const sheet = (kind === 'earthbreaker' || kind === 'root_lash') && hasSkillSheet(this, kind);
    if (sheet) {
      playSkillSheet(this, kind, this.player.x, this.feetY(), facing);
      if (kind === 'earthbreaker') Fx.earthShock(this, this.player.x, this.groundY, facing, opt.aoe ?? 90); // v0.5.33: crisp ground cracks + ring with the sheet
    }
    else {
      if (kind === 'soul_drain' || kind === 'soul_crush') spiritBurst(this, this.player.x + (kind === 'soul_drain' ? facing * 30 : 0), this.player.y - 24, kind === 'soul_drain' ? 'drain' : 'crush', facing, opt.wide ?? opt.aoe);
      if (kind === 'earthbreaker') Fx.earthShock(this, this.player.x, this.groundY, facing, opt.aoe ?? 90);
      if (kind === 'root_lash') Fx.rootWhip(this, this.player.x, this.groundY, facing, opt.wide ?? 110);
    }
    if (kind === 'earthbreaker' && sheet) {
      // v0.2.6: damage is timed to the effect reaching each target, not to the key press (v0.5.2: on the sheet's frames).
      const ox = this.player.x;
      for (const m of this.monsters) {
        if (!m.alive) continue;
        const dx = m.x - ox;
        if (Math.hypot(dx, m.y - this.player.y) > (opt.aoe ?? 90) + m.halfW) continue;
        this.time.delayedCall(reachMs('earthbreaker', Math.abs(dx)), () => this.resolveStrike(mul, kind, facing, opt, { targets: [m], post: false }));
      }
      this.time.delayedCall(hitMs('earthbreaker'), () => this.resolveStrike(mul, kind, facing, opt, { targets: [], post: true }));
      return true;
    }
    const impactMs = kind === 'earthbreaker' ? Fx.FX.earthImpactMs : sheet ? hitMs('root_lash') : Fx.FX.rootImpactMs;
    this.time.delayedCall(impactMs, () => this.resolveStrike(mul, kind, facing, opt));
    return true; // spent MP even if nobody was in range
  }

  private resolveStrike(mul: number, kind: keyof typeof ATTACK_FEEL, facing: number, opt: StrikeOpt, only?: { targets: Monster[]; post: boolean }): void {
    if (Game.dead || !this.player) return;
    const p = Game.player;
    const feel = ATTACK_FEEL[kind] ?? ATTACK_FEEL.basic;
    const baseAtk = opt.spirit ? P.spiritAttack(p) : opt.magic ? P.magicAttack(p) : Pa.meleeAttack(p); // v0.5.83: Root Lash on Magic Attack; v0.5.84: melee bonus
    const rageAtk = opt.spirit || opt.magic ? 0 : this.rageAtkBonus(p, baseAtk); // v0.5.75: % of attack; issue #240: melee only (not Root Lash / Spirit skills)
    let any = false;
    let anyCrit = false;
    for (const m of only ? only.targets : this.monsters) {
      if (!m.alive) continue;
      const dx = m.x - this.player.x;
      const dy = Math.abs(m.y - this.player.y);
      const inAoe = opt.aoe != null && Math.hypot(dx, dy) <= opt.aoe + m.halfW;
      const inWide = opt.wide != null && dx * facing > -20 && Math.abs(dx) <= opt.wide + m.halfW && dy < 70;
      if (!only && !inAoe && !inWide) continue;
      const hitX = m.x, hitY = m.y - m.displayHeight * 0.45;
      if (!rollHit(P.accuracy(p), m.feel.eva, p.level, m.def.level)) { this.floatText(...this.hitXY(m), 'MISS', '#c8c8c8', 11); continue; }
      // v0.2.6 affinity: Weak = ×1.5, Immune = nothing lost.
      const aff = affinityOf(m.def.id, SKILL_SCHOOL[kind]);
      if (aff === 'immune') {
        this.floatText(...this.hitXY(m), 'Immune', '#9fd8ff', 11);
        m.provoke();
        if (kind === 'flame_cleave') Fx.impactFlash(this, hitX, hitY, 0x9fd8ff, 14);
        continue;
      }
      let { dmg, crit } = computeHit(baseAtk + rageAtk, mul, m.def.defense, P.critChance(p), 0, p.level, m.def.level);
      if (aff === 'weak') { dmg = weakDamage(dmg); this.floatText(...this.hitXY(m, -20), 'Weak!', '#ff9a3a', 9); }
      dmg = Math.round(dmg * (1 + Sk.skillDamagePct(p, kind, this.buffActive('spirit_flow')) / 100)); // v0.5.12 Unique gear; v0.5.84 path passives, Spirit Flow
      this.floatText(...this.hitXY(m), `${dmg}`, crit ? '#ffcf33' : aff === 'weak' ? '#ff9a3a' : opt.spirit ? '#d6b8ff' : '#ffb070', crit ? 15 : aff === 'weak' ? 14 : 12);
      if (opt.drain) this.siphon(dmg, m);
      const painted = kind === 'earthbreaker' && hasSkillSheet(this, kind); // v0.5.2: the sheet is the effect (v0.5.90: Searing Slash draws its own slash)
      const stun = feel.hitstunMs;
      const kb = opt.kbIf && !opt.kbIf(m) ? 0 : feel.kb;
      if (m.hurt(dmg, this.player.x, kb, stun)) this.onKill(m);
      else if (opt.burnS && m.alive) this.applyBurn(m, Math.max(1, Math.floor(dmg * 0.35)), opt.burnS);
      Fx.hitSparks(this, hitX, hitY, crit, kind === 'flame_cleave' ? 0xff8020 : kind === 'root_lash' ? 0x8abc4a : 0xe8d2a0);
      if (kind === 'earthbreaker' && !painted) Fx.impactFlash(this, hitX, this.groundY - 8, 0xdbc08a, 26);
      any = true;
      if (crit) anyCrit = true;
    }
    if (any) Fx.hitStop(this, anyCrit ? Fx.FX.hitstopSkill + 20 : Fx.FX.hitstopSkill);
    if ((!only || only.post) && this.postInStrike(opt)) this.hitPost(mul, kind === 'basic' || kind === 'power_strike' ? kind : 'basic');
  }

  /** v0.5.34 Soul Drain: heal 15% and restore MP for 6% of the damage dealt. */
  private siphon(dmg: number, m: Monster): void {
    const p = Game.player;
    const hp = Math.max(1, Math.round(dmg * 0.15)), mp = Math.max(1, Math.round(dmg * 0.06));
    p.hp = Math.min(P.maxHp(p), p.hp + hp);
    p.mp = Math.min(P.maxMp(p), p.mp + mp);
    this.floatText(...this.hitXY(m, 22), `+${hp} HP +${mp} MP`, '#9fe8c0', 9);
  }

  private applyBurn(m: Monster, total: number, seconds: number) {
    this.burns = this.burns.filter((b) => b.m !== m);
    const ticks = Math.max(1, Math.round(seconds / 0.5));
    this.burns.push({ m, perTick: Math.max(1, Math.floor(total / ticks)), next: Game.now + 500, until: Game.now + seconds * 1000 });
    m.setTint(0xff6020);
  }
  private tickBurns(now: number) {
    this.burns = this.burns.filter((b) => {
      if (!b.m.active || !b.m.alive || now > b.until) { if (b.m.active && b.m.alive && !this.buffActive('rage')) b.m.restoreTint(); return false; }
      if (now >= b.next) {
        b.next = now + 500;
        if (b.m.hurt(b.perTick, b.m.x, 0, 0)) this.onKill(b.m);
        else this.floatText(...this.hitXY(b.m, 12), `${b.perTick}`, '#ff8020', 9);
      }
      return true;
    });
  }

  /** Body-on-body overlap between a mob and the player. */
  private touching(m: Monster): boolean {
    const a = m.body2;
    const b = this.player.body as Phaser.Physics.Arcade.Body;
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  }

  /** v0.5.75: Rage adds a % of the base attack. Issue #240: callers pass only melee hits (basic attack, melee skills). */
  rageAtkBonus(p: P.PlayerData, base: number): number {
    return this.buffActive('rage') ? Math.round((base * Sk.rageNumbers(p).atkPct) / 100) : 0;
  }

  /** A swing, a pebble, or (contact) a bump. A bump is CONTACT.fraction of a swing, physical, with a small nudge and no miss roll. */
  monsterSwings(m: Monster, fromX = m.x, contact = false, mult = 1) {
    const p = Game.player;
    if (Game.dead || Game.now < Game.invulnUntil) return;
    // v0.5.17: the Hero never trades a hit with a mob on the same frame: if he just hit it, its blow is dropped
    if (Date.now() - m.heroHitAt < STAGGER.tieMs) return;
    if (!contact && !rollHit(m.feel.acc, P.evasion(p), m.def.level, p.level, HIT_MONSTER)) {
      this.floatText(this.player.x, this.player.y - 60, 'MISS', '#c8c8c8', 14);
      return;
    }
    this.lastCombatAt = Game.now;
    // v0.5.75: Rage -10% and Dig In +% are shares of defense (added together)
    const digging = this.buffActive('dig_in');
    const dn = digging ? Sk.digInNumbers(p) : null;
    const defMul = 1 + (dn ? dn.defPct : 0) / 100 - (this.buffActive('rage') ? Sk.rageNumbers(p).defPct : 0) / 100;
    const matk = rollMonsterAttack(m.def.attack, m.def.attack_min, m.def.attack_max) * (contact ? CONTACT.fraction : 1) * mult;
    let dmg = p.cheats.god ? 0 : incomingDamage(matk, levelDefense(Math.max(0, P.defense(p) * defMul), m.def.level, p.level), 0, m.def.level, p.level);
    let soaked = 0; // #232: shield absorption, shown once beside the damage number
    if (Game.shield > 0 && (Game.buffs.soul_guard ?? 0) > Date.now()) {
      const absorbed = Math.min(Game.shield, dmg);
      Game.shield -= absorbed;
      dmg -= absorbed;
      soaked += absorbed;
      if (Game.shield <= 0) { Game.shield = 0; delete Game.buffs.soul_guard; }
    }
    // v0.5.75 Mana Shield: a layer on top of HP; damage hits it first, then HP
    if (Game.manaShield > 0 && dmg > 0 && this.buffActive('mana_shield')) {
      const absorbed = Math.min(Game.manaShield, dmg);
      Game.manaShield -= absorbed;
      dmg -= absorbed;
      soaked += absorbed;
      if (Game.manaShield <= 0) { Game.manaShield = 0; delete Game.buffs.mana_shield; }
    }
    p.hp -= dmg;
    Game.invulnUntil = Game.now + ASSUME.hurtInvulnMs;
    this.hurtFlashUntil = Game.now + ASSUME.hurtInvulnMs; // v0.5.21a: only a real hit blinks (dash i-frames stay invisible)
    this.knockUntil = Game.now + 200;
    heroHurt(this, contact);
    if (dmg > 0) playSfx('hurt');
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const nudge = contact ? CONTACT.kbScale : 1;
    const kbMul = dn ? 1 - dn.kbResistPct / 100 : 1; // v0.5.75: Dig In knockback resistance
    // v0.5.63: a hit on a rope/ladder knocks him off with gravity back on, a small sideways nudge and no upward launch
    const wasClimbing = !!this.climbing;
    if (wasClimbing) { letGo(this); this.climbCooldownUntil = Game.now + 400; }
    body.setVelocity(Math.sign(this.player.x - fromX || 1) * PLAYER_HIT_KB.vx * (wasClimbing ? 0.4 : nudge) * kbMul, wasClimbing ? 0 : PLAYER_HIT_KB.vy * nudge * kbMul);
    // #232: the number is the whole hit (HP damage + absorbed), so a fully soaked hit never reads "-0"
    const hitTxt = p.cheats.god ? 'GOD' : `-${dmg + soaked}`;
    this.floatText(this.player.x, this.player.y - 60, hitTxt, digging ? '#c4a06a' : '#ff6b6b', 16);
    // #232: "8 absorbed" sits small and blue just right of the damage number (glyphs are 0.75 em wide, centred)
    if (soaked) {
      const tag = `${soaked} absorbed`;
      this.floatText(this.player.x + (hitTxt.length * 16 + tag.length * 9) * 0.375 + 4, this.player.y - 58, tag, '#9fd0ff', 9);
    }
    if (p.hp <= 0) die(this);
  }

  onKill(m: Monster) {
    const p = Game.player;
    playSfx('mob_death');
    // v0.5.10: chained kills build a streak with a small bonus XP% (systems/Streak.ts)
    const streak = registerKill(Date.now());
    const pct = bonusPct(streak);
    const xp = Math.round(m.def.xp * (1 + pct / 100));
    const lv = P.gainXp(p, xp);
    Game.events.emit('xpgain', xp);
    Game.events.emit('streak', streak, pct);
    if (lv > 0) this.levelUpFx(lv);
    if (isSlowRespawn(m.def)) (p.respawns ??= {})[m.def.id] = Date.now();
    const questDrops = Q.onKill(p, m.def.id);
    Q.onLevel(p);
    // v0.2.3: guaranteed 5–15 Copper on Wool-Shoulder, in on-kill so a droprate bonus cannot multiply it.
    if (m.def.id === 'wool_shoulder' || m.def.id === 'golden_sheep') { // v0.5.36: the Golden Sheep pays the same small Copper bonus
      const n = 5 + Math.floor(Math.random() * 11);
      p.coins += n;
      playSfx('coin_pickup');
      Game.toast(`${n} Copper`, 'loot', 'copper_coin');
    }
    const rolled = rollDrops(m.def.id, p.cheats.dropMul, p);
    // v0.2.6: the first Ember Beetle killed at level 6+ (once Ember in the Scale can start) always drops a Smoldering Scale
    // (once per character); v0.2.9: the same for the first Burrow Mole at level 5+ and a Cracked Bank Stone, so a ready
    // player can never be locked out of those quests.
    if (['ember_beetle', 'cinderback'].includes(m.def.id) && Q.isDone(p, 'ql_crack') && !p.questFlags.scale_seen && !(p.inventory.smoldering_scale ?? 0)
      && !rolled.some((d) => d.itemId === 'smoldering_scale')) {
      rolled.push({ itemId: 'smoldering_scale', qty: 1, rare: true });
    }
    if (p.level >= 6 && Q.isDone(p, 'ql_crack') && rolled.some((d) => d.itemId === 'smoldering_scale')) p.questFlags.scale_seen = true;
    if (['burrow_mole', 'bank_cracker'].includes(m.def.id) && p.level >= 5 && Q.isDone(p, 'ql_dirt_path') && !p.questFlags.stone_seen && !(p.inventory.cracked_bank_stone ?? 0)
      && !rolled.some((d) => d.itemId === 'cracked_bank_stone')) {
      rolled.push({ itemId: 'cracked_bank_stone', qty: 1, rare: true });
    }
    if (p.level >= 5 && Q.isDone(p, 'ql_dirt_path') && rolled.some((d) => d.itemId === 'cracked_bank_stone')) p.questFlags.stone_seen = true;
    // v0.5.3: fur errand: each mouse gives a Fur while the bag is short of 10
    if (rolled.some((d) => d.bonus)) Game.toast("Hunter's Luck: a bonus roll", 'info');
    for (const id of questDrops) rolled.push({ itemId: id, qty: 1, rare: false });
    if (firstWinRelic(p, m.def.id)) rolled.push({ itemId: 'ancient_relic', qty: 1, rare: true }); // v0.5.104: the Elder Cairn's first win
    for (const d of rolled) this.spawnDrop(m.x, m.y - 20, d.itemId, d.qty, d.rare, d.inst);
    Game.changed();
  }

  levelUpFx(levels: number) {
    const p = Game.player;
    Game.invulnUntil = Game.now + ASSUME.levelUpInvulnMs;
    Game.events.emit('levelup', p.level, f('player_points_per_level') * levels);
    Q.onLevel(p);
    playSfx('levelup');
    // v0.4.4: the painted levelup_burst (ground ring, light column, sparkles) around the Hero; the drawn burst is the fallback
    if (!playSheet(this, 'levelup_burst', this.player.x, this.player.y, 1)) {
      // burst: golden ring + sparks around the player
      const cx = this.player.x, cy = this.player.y - 24;
      const ring = this.add.circle(cx, cy, 10, 0xffe066, 0).setStrokeStyle(4, 0xffe066, 0.9).setDepth(13);
      this.tweens.add({ targets: ring, radius: 90, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onUpdate: () => ring.setStrokeStyle(4 * ring.alpha + 1, 0xffe066, ring.alpha), onComplete: () => ring.destroy() });
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const sp = this.add.rectangle(cx, cy, 4, 4, i % 2 ? 0xffe066 : 0xffffff).setDepth(13);
        this.tweens.add({ targets: sp, x: cx + Math.cos(a) * (60 + Math.random() * 40), y: cy + Math.sin(a) * (50 + Math.random() * 30) - 10, alpha: 0, angle: 180, duration: 700 + Math.random() * 300, ease: 'Cubic.easeOut', onComplete: () => sp.destroy() });
      }
      const beam = this.add.rectangle(cx, this.player.y, 46, 220, 0xfff2a8, 0.35).setOrigin(0.5, 1).setDepth(7);
      this.tweens.add({ targets: beam, alpha: 0, scaleX: 0.2, duration: 900, onComplete: () => beam.destroy() });
    }
    this.saveLater();
  }

  /** v0.5.10: a small twinkle that rides a dropped piece of gear until it is picked up or expires. */
  private gearSparkle(d: Drop, unique = false) {
    const sp = this.add.rectangle(d.x, d.y, unique ? 4 : 3, unique ? 4 : 3, unique ? 0xffb347 : 0xffffff).setDepth(10).setAngle(45).setAlpha(0);
    const tw = this.tweens.add({
      targets: sp, alpha: 1, scale: unique ? 2.2 : 1.6, yoyo: true, repeat: -1, duration: unique ? 320 : 450, repeatDelay: unique ? 250 : 700,
      onUpdate: () => { if (d.active) sp.setPosition(d.x + 7, d.y - 7); },
    });
    d.once('destroy', () => { tw.remove(); sp.destroy(); });
  }

  /**
   * v0.5.53: a soft pool of light on the ground under gear (white; blue magic; amber unique) and quest items (warm gold), so the
   * drops that matter are easy to see. They also wait for E instead of being picked up by walking over them (see autoPicks).
   */
  private dropGlow(d: Drop, unique: boolean) {
    const quest = !d.inst && isQuestItem(d.itemId);
    if (!d.inst && !quest) return;
    if (!this.textures.exists('drop_glow')) {
      const c = this.textures.createCanvas('drop_glow', 64, 32);
      const ctx = c!.getContext();
      ctx.translate(32, 16); ctx.scale(1, 0.5);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(-32, -32, 64, 64);
      c!.refresh();
    }
    const tint = quest ? 0xffe27a : unique ? 0xffb347 : d.inst?.magic ? 0x9ec8ff : 0xffffff;
    const glow = this.add.image(d.x, d.y, 'drop_glow').setDepth(8).setTint(tint).setAlpha(0.55).setScale(1.1);
    const tw = this.tweens.add({
      targets: glow, alpha: d.inst && !d.inst.magic && !unique ? 0.65 : 0.95, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut',
      onUpdate: () => { if (d.active) glow.setPosition(d.x, d.y + d.displayHeight / 2 - 1); },
    });
    d.once('destroy', () => { tw.remove(); glow.destroy(); });
  }

  /** Drop a stack (or a gear instance, if `uid` is given) onto the ground. */
  dropFromBag(itemId: string, qty: number, uid?: string): boolean {
    if (Game.dead) return false;
    let inst: GearInstance | undefined;
    if (uid) {
      inst = P.removeGear(Game.player, uid) ?? undefined;
      if (!inst) return false;
      itemId = inst.itemId; qty = 1;
    } else if (!P.removeItem(Game.player, itemId, qty)) return false;
    const d = this.spawnDrop(this.player.x + this.facing * 26, this.player.y - 30, itemId, qty, !!inst?.magic, inst);
    d.setVelocity(this.facing * 60, -180);
    d.holdUntil = Game.now + 8000; // v0.5.10: do not vacuum back what the player just dropped
    Game.changed();
    this.saveLater();
    return true;
  }

  spawnDrop(x: number, y: number, itemId: string, qty: number, rare: boolean, inst?: GearInstance): Drop {
    const key = iconKey(itemId);
    const d = this.drops.create(x + (Math.random() - 0.5) * 30, y, key) as Drop;
    fitSlot(this, d, key, { w: DROP_SIZE / 2, h: DROP_SIZE / 2 }); // v0.5.0: half size, smaller than a sheep or crow
    d.setDepth(9);
    d.itemId = itemId;
    d.qty = qty;
    d.rare = rare;
    d.inst = inst;
    const unique = !!inst && isUnique(inst.itemId);
    if (inst?.magic) d.setTint(0x9ec8ff);
    if (unique) d.setTint(0xffb347); // v0.5.12: amber, not the blue Magic look
    if (inst) this.gearSparkle(d, unique); // v0.5.10
    this.dropGlow(d, unique); // v0.5.53
    d.expireAt = Game.now + ASSUME.dropLifetimeMs;
    d.setVelocity((Math.random() - 0.5) * 160, -260);
    d.setBounce(0.2);
    d.setDragX(300);
    if (rare) {
      d.setTint(0xffe9a8);
      this.tweens.add({ targets: d, alpha: 0.55, yoyo: true, repeat: -1, duration: 400 });
    }
    return d;
  }

  /** Use a consumable (from hotkey or inventory). */
  useItem(id: string) {
    const p = Game.player;
    if (Game.dead) return;
    if ((Game.cooldowns.potion ?? 0) > Date.now()) return;
    if (id === 'town_scroll') { // v0.5.33: fast travel to the nearest town / camp (not from one)
      const stop = nearestStop(this.areaId, p.level);
      if (stop === this.areaId) { Game.toast('You are already in a safe place', 'warn'); return; }
      if (!P.removeItem(p, id)) return;
      Game.toast(`Town Scroll: ${DB.areas[stop]?.name ?? 'town'}`, 'info');
      this.travel(stop, AREAS[stop].spawnX);
      return;
    }
    if (id === 'book_of_a_hero') { Game.events.emit('ask-respec'); return; } // v0.5.59: the HUD asks, then consumes
    const eff = consumableEffect(id);
    if (!eff.hp && !eff.mp && !eff.buff) return;
    if (eff.buff && this.buffActive(id)) { Game.toast(`${DB.items[id].name} is already active`, 'warn'); return; }
    if (!P.removeItem(p, id)) return;
    P.applyConsumable(p, eff);
    if (eff.buff) Game.buffs[id] = Date.now() + eff.buff.durationS * 1000;
    Game.cooldowns.potion = Date.now() + ASSUME.potionCooldownMs;
    playSfx('potion');
    const parts = [eff.hp && `+${eff.hp} HP`, eff.mp && `+${eff.mp} MP`, eff.buff && `+${eff.buff.speedPct}% speed`].filter(Boolean);
    this.floatText(this.player.x, this.player.y - 60, parts.join(' '), '#7dff9b', 14);
    Game.changed();
  }

  /** v0.5.64: slots already promised to drops still flying in (addItem only runs when the tween ends). */
  private reserveSlot(d: Drop): boolean {
    const p = Game.player;
    if (d.itemId === 'copper_coin' || d.itemId === 'silver_coin') return true;
    const flying = (this.drops.getChildren() as Drop[]).filter((o) => o !== d && o.picking && o.active);
    const stacks = new Set<string>();
    let pending = 0;
    for (const o of flying) {
      if (o.itemId === 'copper_coin' || o.itemId === 'silver_coin') continue;
      if (o.inst) pending++;
      else if ((p.inventory[o.itemId] ?? 0) <= 0 && !stacks.has(o.itemId)) { stacks.add(o.itemId); pending++; }
    }
    if (d.inst) return P.bagUsed(p) + pending < P.BAG_CAP;
    if ((p.inventory[d.itemId] ?? 0) > 0 || stacks.has(d.itemId) || P.hbAccepts(p, d.itemId)) return true; // v0.5.73
    return P.bagUsed(p) + pending < P.BAG_CAP;
  }

  /** Pop up, then fly to the player along a short arc (same bounce-y feel as a drop), then toast. */
  private pickupDrop(d: Drop, delay = 0) {
    if (!P.canCarry(Game.player, d.itemId, !!d.inst) || !this.reserveSlot(d)) { // v0.5.33: 35-slot bag; v0.5.64: counts in-flight drops
      if (Game.now - this.fullToastAt > 1500) { this.fullToastAt = Game.now; Game.toast(`Inventory full (${P.bagUsed(Game.player)}/${P.BAG_CAP})`, 'warn'); }
      return;
    }
    d.picking = true;
    const body = d.body as Phaser.Physics.Arcade.Body | undefined;
    if (body) body.enable = false;
    const popY = d.y - 28;
    this.tweens.add({
      targets: d, y: popY, duration: 140, delay, ease: 'Quad.easeOut',
      onComplete: () => {
        const baseScale = d.scaleX; // v0.5.14: shrink from the drop's own size (a flat 1 blew icons up)
        const fromX = d.x;
        const fromY = d.y;
        const fly = { t: 0 };
        this.tweens.add({
          targets: fly, t: 1, duration: 400, ease: 'Cubic.easeInOut',
          onUpdate: () => {
            if (!d.active) return;
            const t = fly.t;
            const tx = this.player.x;
            const ty = this.player.y - 28;
            const arc = Math.sin(t * Math.PI) * 26;
            d.x = fromX + (tx - fromX) * t;
            d.y = fromY + (ty - fromY) * t - arc;
            d.setScale(baseScale * (1 - t * 0.28));
            d.setAlpha(1 - t * 0.12);
          },
          onComplete: () => {
            if (!d.active) return;
            if (d.inst) P.addGear(Game.player, d.inst);
            else {
              P.addItem(Game.player, d.itemId, d.qty);
              Q.onItem(Game.player, d.itemId);
            }
            const name = d.inst ? displayName(d.inst) : (DB.items[d.itemId].name === 'Copper Coin' ? 'Copper' : DB.items[d.itemId].name);
            const suffix = d.inst ? (isUnique(d.inst.itemId) ? '  (Unique)' : d.inst.magic ? '  (magic)' : '') : ` ×${d.qty}`;
            Game.toast(`${name}${suffix}`, d.inst?.magic || d.rare || (d.inst && isUnique(d.inst.itemId)) ? 'rare' : 'loot', d.itemId);
            playSfx(d.itemId === 'copper_coin' ? 'coin_pickup' : 'loot_pickup');
            d.destroy();
            Game.changed();
          },
        });
      },
    });
  }

  // ───────────────────────── interaction ─────────────────────────
  private dropsFrame = -1;
  private dropsNear: Drop[] = [];
  private nearbyDrops(): Drop[] {
    // v0.5.54: update() clears the stamp at the top of the frame; later callers (hint, prompt) reuse the list unless a drop was
    // picked / destroyed since (then it is rebuilt, cheap)
    const n = this.drops.getLength();
    if (this.dropsFrame === n) return this.dropsNear.filter((d) => d.active);
    const px = this.player.x, py = this.player.y - 20, r = ASSUME.pickupRadius;
    this.dropsNear = (this.drops.getChildren() as Drop[]).filter((d) => Phaser.Math.Distance.Between(d.x, d.y, px, py) < r);
    this.dropsFrame = n;
    return this.dropsNear;
  }
  /** v0.5.10: walking over a drop picks it up (E still works); what the Hero just dropped from the bag waits for E.
   *  v0.5.53: gear and quest items also wait for E, so the Hero sees them (and their glow) before taking them. */
  private autoPicks(d: Drop): boolean { return (d.holdUntil ?? 0) <= Game.now && !d.inst && !isQuestItem(d.itemId); }
  private nearNpc() { return this.npcs.find((n) => Math.abs(n.x - this.player.x) < 40); }
  private nearChest() { return this.chestX !== null && Math.abs(this.chestX - this.player.x) < 36; }
  private nearPortal() { return this.portals.find((pt) => Math.abs(pt.x - this.player.x) < 34 && Math.abs(pt.y - this.player.y) < 40); }
  /** Close enough to talk to / arrive at the practice post (interact and quest-reach). */
  private nearPost() { return this.postX !== null && Math.abs(this.postX - this.player.x) < 40; }

  /** Same melee window as a monster: in front, within reach, not only while standing on the post. */
  private postInMelee(): boolean {
    if (this.postX === null) return false;
    const dx = (this.postX - this.player.x) * this.facing;
    const reach = ASSUME.meleeReach + 20; // practice_post is 40px wide
    return dx >= -18 && dx <= reach && Math.abs(this.player.y - (this.groundY + 4)) < 80;
  }

  /** Roll a real hit against the post (defense 0) and count a dummy swing if the quest needs one. */
  private hitPost(mult: number, kind: string) {
    const p = Game.player;
    const atk = Pa.meleeAttack(p); // v0.5.84
    const rageAtk = this.rageAtkBonus(p, atk); // v0.5.75: % of attack
    const { dmg, crit } = computeHit(atk + rageAtk, mult, 0, P.critChance(p));
    const x = this.postX ?? this.player.x;
    wobblePost(this, this.player.x);
    const weak = kind === 'basic' && Q.dummyNeeded(p) && dmg < DUMMY_MIN_DMG;
    const top = this.postImg ? this.postImg.y - this.postImg.displayHeight : this.player.y - 80; // above the "Practice Post" label and the E prompt
    this.floatText(x, top - 62, weak ? '0' : `${dmg}`, weak ? '#c8c8c8' : crit ? '#ffcf33' : '#ffffff', crit ? 15 : 12);
    if (kind === 'basic' && Q.dummyNeeded(p)) {
      if (!Q.onDummyHit(p, dmg)) this.floatText(x, top - 80, 'Too weak', '#c8c8c8', 10); // v0.5.14: nullified (shown as 0)
    }
  }

  /** AoE / wide skills can also tag the post. */
  private postInStrike(opt: { aoe?: number; wide?: number }): boolean {
    if (this.postX === null) return false;
    const dx = this.postX - this.player.x;
    const dy = Math.abs(this.player.y - (this.groundY + 4));
    if (opt.aoe != null && Math.hypot(dx, dy) <= opt.aoe + 20) return true;
    if (opt.wide != null && dx * this.facing > -20 && Math.abs(dx) <= opt.wide + 20 && dy < 70) return true;
    return this.postInMelee();
  }

  interact() {
    const drops = this.nearbyDrops().filter((d) => !d.picking && !this.autoPicks(d));
    if (drops.length) {
      drops.forEach((d, i) => this.pickupDrop(d, i * 40));
      return;
    }
    if (this.nearPost()) {
      const msg = Q.interactPost(Game.player);
      if (msg) Game.toast(msg, 'info');
      return;
    }
    const npc = this.nearNpc();
    if (npc) { Game.events.emit('npc', npc.id, npc.role, npc.name); return; }
    if (this.nearChest()) { Game.events.emit('chest'); return; }
    const sec = nearSecret(this); // v0.5.36: hidden landmark: enter (to) or inspect (a quest hook)
    if (sec) {
      if (sec.to) this.travel(sec.to, sec.arriveX! * TILE, sec.arriveY);
      else Q.onInspect(Game.player, sec.id);
      return;
    }
    const portal = this.nearPortal();
    if (portal) {
      if (!portal.target) { Game.toast('That path is not open yet.', 'info'); return; }
      // v0.3.0: the Whisperwood road opens with Mist on the North Road.
      if (portal.target === 'whisperwood' && !Q.roadOpen(Game.player)) { Game.toast('The mist is too thick to follow. Pell might know the way.', 'info'); return; }
      if (portal.target === 'solhaven' && !gateOpen(Game.player.level)) { Game.toast(GATE_CLOSED_MSG, 'info'); return; } // v0.5.37: Solhaven's gate opens at Lv 10
      this.travel(portal.target, portal.arriveX, portal.arriveY);
    }
  }

  travel(area: string, x?: number, y?: number) {
    playSfx('portal');
    perfEvent('area-change');
    entryStart(this.areaId, area);
    Game.events.emit('close-all');
    this.scene.restart({ area, x: x ?? AREAS[area]?.spawnX, y });
  }

  private updatePrompt() {
    let text = '';
    if (this.nearbyDrops().some((d) => !d.picking && !this.autoPicks(d))) text = 'E: pick up';
    else if (this.nearPost()) text = 'E: practice';
    else if (this.nearNpc()) text = `E: talk to ${this.nearNpc()!.name.split(' (')[0]}`;
    else if (this.nearChest()) text = 'E: open storage';
    else if (nearSecret(this) && !nearSecret(this)!.quiet) text = nearSecret(this)!.to ? 'E: enter' : 'E: inspect';
    else if (this.nearPortal()) text = !this.nearPortal()!.target ? 'Closed (later)' : this.nearPortal()!.target === 'whisperwood' && !Q.roadOpen(Game.player) ? 'Too misty' : this.nearPortal()!.target === 'solhaven' && !gateOpen(Game.player.level) ? '' : 'E: enter';
    const keyed = text.startsWith('E: ');
    const show = !!text && !Game.dead && !Game.menuOpen;
    // v0.5.21d: setText redraws the canvas + re-uploads the texture, so only on change; nothing to place while hidden
    if (!show) {
      if (this.prompt.visible) this.prompt.setVisible(false);
      this.drawPromptTag(false, keyed);
      for (const l of this.worldLabels) if (!l.visible) l.setVisible(true);
      return;
    }
    const next = keyed ? 'E  ' + text.slice(3) : text;
    if (this.prompt.text !== next) this.prompt.setText(next);
    // v0.5.9: the drawn text box starts at the pivot and runs ZOOM x further right/down (see textBox), so the prompt uses origin
    // (0,0) and is placed by its real size: centred on cx, resting on `bottom`, clamped inside the world.
    const nearNpc = this.nearNpc();
    const tx = this.nearPost() ? this.postX : nearNpc?.x ?? (this.nearChest() ? this.chestX : null);
    const portal = this.nearPortal();
    let cx = this.player.x, bottom = this.player.y - 64, own: Phaser.GameObjects.Text | undefined;
    if (!text.startsWith('E: pick up')) {
      // ride just above the target's name label (its real drawn top), over the "!"/"?" marker when one shows, over a portal's exit label
      const ax = tx ?? (portal ? portal.x : null);
      own = ax == null ? undefined : this.worldLabels.find((l) => Math.abs((l.getData('ax') ?? l.x) - ax) < 2);
      if (own) { const ob = textBox(own); cx = ob.centerX; bottom = ob.y - 3; } // centre on the name's real drawn box, not its anchor x
      else if (tx != null && this.postImg) { cx = tx; bottom = this.postImg.y - this.postImg.displayHeight - 30; }
      else if (ax != null) { cx = ax; bottom = portal!.y - 100; }
      const mk = nearNpc && this.npcs.find((n) => n.x === nearNpc.x)?.marker;
      if (mk?.visible) bottom = Math.min(bottom, textBox(mk).y + ((mk.getData('y0') ?? mk.y) - mk.y) - 6 - 3); // clear the top of the bob
    }
    const rw = this.prompt.displayWidth * ZOOM, rh = this.prompt.displayHeight * ZOOM, edge = 8;
    const wb = this.cameras.main.getBounds();
    this.prompt.setOrigin(0, 0).setPosition(Phaser.Math.Clamp(cx - rw / 2, wb.x + edge, wb.right - edge - rw), bottom - rh);
    this.prompt.setVisible(show);
    this.drawPromptTag(show, keyed);
    // the prompt must not cover another name label it overlaps; never the target's own label
    const pb = textBox(this.prompt);
    Phaser.Geom.Rectangle.Inflate(pb, 2, 1);
    for (const l of this.worldLabels) l.setVisible(!(show && l !== own && Phaser.Geom.Rectangle.Overlaps(pb, textBox(l))));
  }

  /** v0.5.9: the dark rounded tag behind the prompt, plus a key-cap behind the leading "E". */
  private drawPromptTag(show: boolean, keyed: boolean) {
    const g = this.promptBg.clear().setVisible(show);
    if (!show) return;
    const b = textBox(this.prompt), px = 4, py = 2.5;
    g.fillStyle(0x2b1a0e, 0.88).fillRoundedRect(b.x - px, b.y - py, b.width + px * 2, b.height + py * 2, 4);
    g.lineStyle(0.8, 0xd9b36a, 0.9).strokeRoundedRect(b.x - px, b.y - py, b.width + px * 2, b.height + py * 2, 4);
    if (keyed) {
      // the canvas holds the glyphs inset by half the stroke; the key-cap wraps the first monospace cell ("E") exactly
      const k = this.prompt.scaleX * ZOOM, pad = (this.prompt.style.strokeThickness / 2) * k;
      const cw = (b.width - pad * 2) / this.prompt.text.length, cx = b.x + pad;
      g.fillStyle(0x6b4524, 1).fillRoundedRect(cx - 0.5, b.y + pad * 0.6, cw + 1, b.height - pad * 1.2, 2.5);
      g.lineStyle(0.7, 0xfff6c2, 0.9).strokeRoundedRect(cx - 0.5, b.y + pad * 0.6, cw + 1, b.height - pad * 1.2, 2.5);
    }
  }

  /**
   * v0.5.3: where a hit number appears: above the mob, over its name label (v0.5.14; was beside it). `dy` nudges it (a "Weak!" tag goes up, a burn tick down).
   */
  hitXY(m: Monster, dy = 0): [number, number] {
    // v0.5.14: above the mob's name, HP bar and alert mark (its drawn top, visH), not over them.
    return [m.x + (Math.random() - 0.5) * 10, m.y - m.visH - 46 + dy + (Math.random() - 0.5) * 4];
  }

  /** v0.5.23: defer localStorage writes during active combat so saves never hitch a swing frame. */
  private saveIdle = false;
  saveLater() {
    this.savePending = true;
    if (this.time.now - this.lastCombatAt >= 2500) {
      // v0.5.77: out of combat too, write when the browser is idle (after this frame), several requests in one go
      if (this.saveIdle) return;
      this.saveIdle = true;
      const run = () => { this.saveIdle = false; if (this.savePending) { this.savePending = false; Game.save(); } };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1000 }); else setTimeout(run, 0);
      return;
    }
    this.saveTimer?.remove(false);
    this.saveTimer = this.time.delayedCall(2500, () => {
      this.saveTimer = undefined;
      if (this.savePending) { this.savePending = false; Game.save(); }
    });
  }

  floatText(x: number, y: number, text: string, color: string, size: number) {
    if (!text) return;
    // v0.5.60: bitmap-font numbers (hitText.ts): text + tint + size only, zero canvas redraws / GPU uploads per hit
    const t = this.floatPool.pop() ?? makeHitText(this);
    t.setPosition(x, y).setText(text).setTint(tintOf(color)).setFontSize(size).setAlpha(1).setVisible(true);
    this.tweens.add({
      targets: t, y: y - 36, alpha: 0, duration: 900, ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!this.sys?.isActive()) return;
        if (this.floatPool.length < 24) { t.setVisible(false); this.floatPool.push(t); }
        else t.destroy();
      },
    });
  }
}
