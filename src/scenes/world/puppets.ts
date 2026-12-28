import Phaser from 'phaser';
import { ASSUME } from '../../data/assumptions';
import { Game } from '../../systems/GameState';
import { Puppet, hideHost, mirror } from '../../anim/Puppet';
import { isAttackClip, HERO_CLIPS, HERO_CLIMB, HERO_HEIGHT, HERO_MORE, HERO_TOWN_WALK } from '../../anim/clipMap';
import { rigReady } from '../../anim/assets';
import { outfitWorn } from '../../anim/outfit';
import { classicCombat } from '../../systems/combatFeel';
import type { WorldScene } from '../WorldScene';

/** v0.4.3: what the Hero is doing for the animation choice (reset with every scene). */
const homeFlip = new WeakMap<object, boolean>();
export interface HeroState {
  sitting: boolean;
  /** index of the next basic attack clip (slash, smash, ...) and when the last one started (Date.now) */
  atk: number;
  lastAtkAt: number;
  /** in the air since (Date.now), or 0 on the ground */
  airSince: number;
  /** v0.5.17: Down held on the ground (set by playerInput) */
  crouching: boolean;
  /** v0.5.17: the last basic attacks picked, newest last (no third identical in a row) */
  recent: string[];
}
export const newHeroState = (): HeroState => ({ sitting: false, atk: 0, lastAtkAt: 0, airSince: 0, crouching: false, recent: [] });

/** v0.4.0: the Hero is drawn by his rig; the physics sprite stays as the invisible truth. */
export function buildHero(scene: WorldScene): void {
  scene.heroState = newHeroState();
  scene.heroClimb = undefined;
  if (!rigReady(scene, 'hero')) return;
  hideHost(scene.player);
  scene.heroPuppet = new Puppet(scene, 'hero', HERO_HEIGHT, 10);
  scene.heroPuppet.play(HERO_CLIPS.stand);
  scene.heroPuppet.heldWeapon = true;
  // v0.4.3: the back-view rig for ladders and ropes, same height, shown only while climbing
  if (rigReady(scene, HERO_CLIMB.rig)) {
    scene.heroClimb = new Puppet(scene, HERO_CLIMB.rig, HERO_HEIGHT, 10);
    scene.heroClimb.setDepth(10.7); // v0.5.21: above DEPTH.front (10.5), so the grass overhang draws behind the climber
    scene.heroClimb.visible = false;
  }
  const cheer = () => heroCheer(scene);
  Game.events.on('quest-complete', cheer);
  scene.events.once('shutdown', () => Game.events.off('quest-complete', cheer));
}

/** The combo restarts after ~1.5x the current attack interval with no attack (a fixed 700 ms was shorter than the 830 ms base interval). */
export const shouldResetCombo = (sinceLastMs: number, intervalMs: number): boolean => sinceLastMs > intervalMs * HERO_MORE.comboResetMul;

/**
 * v0.5.17: pick the next basic attack at random, but never a third identical one in a row (`recent` = what was played).
 * `roll` is injectable for tests.
 */
export function pickAttack(recent: string[], roll: () => number = Math.random): string {
  const all = HERO_MORE.attacks;
  const last = recent[recent.length - 1];
  if (recent.length >= 2 && last === recent[recent.length - 2]) {
    const other = all.filter((c) => c !== last);
    return other[Math.floor(roll() * other.length)];
  }
  return all[Math.floor(roll() * all.length)];
}

/** v0.4.3: basic attacks; v0.5.17: random slash / smash (max 2 alike in a row) instead of a fixed order. A real pause forgets the streak. */
export function heroAttack(scene: WorldScene, intervalMs: number, force?: string): string {
  const st = scene.heroState, now = Date.now();
  if (shouldResetCombo(now - st.lastAtkAt, intervalMs)) st.recent = [];
  const clip = force ?? pickAttack(st.recent); // v0.5.2: Power Strike forces the heavy swing
  st.recent = [...st.recent, clip].slice(-2);
  st.atk++; st.lastAtkAt = now; st.sitting = false;
  scene.heroPuppet?.play(clip, { restart: true, once: true });
  return clip; // v0.4.4: so the matching painted arc (slash trail / smash_v2) can be chosen
}
/** v0.4.4: where the raised sword's tip is right now (world units), or null without a rig. Bolts leave from here. */
export function heroSwordTip(scene: WorldScene): { x: number; y: number } | null {
  return scene.heroPuppet?.tipOf('sword') ?? null;
}
/**
 * v0.4.4: play the Hero's cast clip; `onCast` runs once, on the clip's `cast` event (or shortly after the time it is due,
 * if the clip is cut short). Returns false (and does nothing) without a rig or clip, so the caller can fire at once.
 */
export function heroCast(scene: WorldScene, onCast: () => void): boolean {
  const h = scene.heroPuppet;
  if (!h || !h.has(HERO_MORE.cast)) return false;
  const at = h.eventAt(HERO_MORE.cast, HERO_MORE.castEvent);
  if (at < 0) return false;
  scene.heroState.sitting = false;
  let fired = false;
  const fire = () => { if (!fired) { fired = true; onCast(); } };
  // r2: release right after the frame with the cast event is drawn, so the sword tip read then is the one on screen
  h.play(HERO_MORE.cast, { restart: true, once: true, onEvent: (e) => { if (e === HERO_MORE.castEvent) h.onceDrawn(fire); } });
  scene.time.delayedCall(at + 150, fire); // safety net: an interrupted clip must not eat the spell (and its MP)
  return true;
}
export function heroHurt(scene: WorldScene, contact = false): void {
  scene.heroState.sitting = false;
  // v0.5.18: a contact bump never replaces the swing or cast pose (a real hit still does); classic keeps the old behaviour
  const h = scene.heroPuppet;
  if (contact && !classicCombat() && h?.busy && (isAttackClip(h.name) || h.name === HERO_MORE.cast)) return;
  scene.heroPuppet?.play(HERO_CLIPS.hurt, { restart: true, once: true });
}
/** v0.4.3: the X key. Sitting is only for a Hero standing on the ground. */
export function toggleSit(scene: WorldScene): void {
  const body = scene.player.body as Phaser.Physics.Arcade.Body;
  const st = scene.heroState;
  st.sitting = !st.sitting && !Game.dead && !scene.climbing && body.blocked.down && Math.abs(body.velocity.x) < 8;
}
/** v0.4.3: a quest was completed: cheer once if he stands safely on the ground (moving or attacking cuts it short). */
function heroCheer(scene: WorldScene): void {
  const body = scene.player?.body as Phaser.Physics.Arcade.Body | undefined;
  if (!body || Game.dead || scene.climbing || !body.blocked.down || Game.now - scene.lastCombatAt < 1500) return;
  scene.heroState.sitting = false;
  scene.heroPuppet?.play(HERO_MORE.cheer, { restart: true, once: true });
}

/** v0.5.4: world units (19 px of the 160 px Hero) the death2 lying frames are raised. */
const DEATH_LIFT = 5.9;
const HARD = new Set<string>([...HERO_MORE.attacks, HERO_MORE.attackUp, HERO_MORE.cast, HERO_CLIPS.hurt!]);
/** Clips that stop as soon as he moves or leaves the ground. */
const SOFT = new Set<string>([HERO_MORE.air.land, HERO_MORE.cheer]);

let wornKey = '';
let wornCache: ReturnType<typeof outfitWorn> | undefined;

/** Per frame: pick the Hero's clip from what he is doing, then draw him and the NPCs. */
export function updatePuppets(scene: WorldScene, delta: number): void {
  const h = scene.heroPuppet;
  if (h) {
    const body = scene.player.body as Phaser.Physics.Arcade.Body;
    const st = scene.heroState;
    mirror(h, scene.player, scene.playerBaseScale);
    const grounded = body.blocked.down, vx = Math.abs(body.velocity.x), vy = body.velocity.y;
    const climbing = !!scene.climbing && !!scene.heroClimb;
    if (Game.dead) { st.sitting = false; h.play(HERO_CLIPS.death, { once: true }); }
    else if (climbing) {
      st.airSince = 0; st.sitting = false;
    } else {
      // v0.5.21a: startDash cancels a swing already playing; one begun during the dash is kept (so no `!dashing` here)
      const dashing = Game.now < scene.dashUntil;
      const busy = h.busy && (HARD.has(h.name) || (SOFT.has(h.name) && grounded && vx <= 8));
      if (!grounded) {
        st.sitting = false;
        if (!st.airSince) { // just left the ground: a jump if rising, else (walked off a ledge) fall
          st.airSince = Date.now();
          if (!busy) h.play(vy < -20 ? HERO_MORE.air.jump : HERO_MORE.air.fall, { restart: true });
        }
        if (!busy) h.play(vy < -10 ? HERO_MORE.air.jump : HERO_MORE.air.fall);
      } else {
        const landed = st.airSince && Date.now() - st.airSince >= HERO_MORE.landMinAirMs;
        st.airSince = 0;
        if (landed && !dashing && !(h.busy && HARD.has(h.name)) && !Game.dead) h.play(HERO_MORE.air.land, { restart: true, once: true });
        else if (!busy && !(h.busy && h.name === HERO_MORE.air.land && vx <= 8)) {
          // v0.5.26: a dash shows the low, forward-leaning `crouch` pose; a swing started in the dash is `busy` and keeps its attack clip
          if (dashing) h.play(HERO_MORE.crouch);
          else if (st.crouching) h.play(vx > 8 && h.has(HERO_MORE.crouchWalk) ? HERO_MORE.crouchWalk : HERO_MORE.crouch); // v0.5.17, v0.5.21a
          else if (st.sitting && vx < 8) h.play(HERO_MORE.sit);
          else if (vx > 8 && HERO_CLIPS.move) {
            // v0.5.2: towns walk (`walk`, 78 px/s, 1.33x playback); the field runs `run_v2` at normal playback
            const town = !!scene.geo.town;
            const k = town ? HERO_TOWN_WALK.playback * vx / ASSUME.townSpeed : vx / ASSUME.playerSpeed;
            h.play(town ? HERO_TOWN_WALK.clip : HERO_CLIPS.move, { speed: Math.min(2, Math.max(0.6, k)) });
          }
          else h.play(HERO_CLIPS.stand);
        }
      }
    }
    // back view on ladders and ropes, side view otherwise
    const c = scene.heroClimb;
    if (c && (climbing || c.visible)) {
      if (climbing) {
        const set = scene.climbing!.kind === 'ladder' ? HERO_CLIMB.ladder : HERO_CLIMB.rope;
        c.play(Math.abs(body.velocity.y) > 1 ? set.move : set.still);
      }
      c.alpha = h.alpha;
      c.visible = climbing && h.visible;
      const cl = scene.climbing;
      const feet = body.bottom, near = cl ? Math.min(1, Math.max(0, (HERO_CLIMB.lift.liftZone - (cl.bottom - feet)) / HERO_CLIMB.lift.liftZone)) : 0;
      c.update(delta, scene.player.x, scene.player.y - (cl ? HERO_CLIMB.lift[cl.kind === 'ladder' ? 'ladder' : 'rope'] * near : 0));
    }
    if (climbing) h.visible = false;
    // v0.4.7: read the worn gear every frame, so equip, unequip and load all show at once
    const eq = Game.player?.equipment, gi = Game.player?.gearItems;
    const ids = eq ? Object.values(eq).map((u) => (u ? gi?.[u]?.itemId : undefined)) : [];
    const key = ids.join('|');
    if (key !== wornKey || !wornCache) { wornKey = key; wornCache = outfitWorn(ids); } // v0.5.21a: only when the equipped ids change
    h.worn = wornCache;
    h.weapon = eq?.weapon && gi ? gi[eq.weapon]?.itemId : undefined;
    // v0.5.4: lying on his back the body reaches ~19 px (of 160) below the feet line, into the dirt; lift it onto the walking surface
    const lie = Game.dead && h.name === HERO_CLIPS.death ? Math.min(1, Math.max(0, (h.time - 300) / 200)) * DEATH_LIFT : 0;
    h.update(delta, scene.player.x, scene.player.y - lie);
  }
  // NPCs: talk while their conversation is open (the nearest one, as for E), else idle.
  const near = Game.talking ? scene.npcs.find((n) => Math.abs(n.x - scene.player.x) < 40) : undefined;
  const view = scene.cameras.main.worldView; // v0.5.54: off-screen NPCs are not posed (Puppet hides them while culled)
  for (const n of scene.npcs) {
    if (!n.puppet) continue;
    n.puppet.culled = near !== n && (n.x < view.x - 120 || n.x > view.right + 120);
    // v0.5.40: the speaking NPC turns toward the hero, and goes back to their usual facing afterwards
    if (!homeFlip.has(n)) homeFlip.set(n, n.puppet.flip);
    n.puppet.flip = near === n ? scene.player.x < n.x : homeFlip.get(n)!;
    const talk = near === n && n.clips.talk;
    n.puppet.play(talk ? n.clips.talk : n.clips.stand);
    n.puppet.update(delta, n.x, scene.groundY + 4 - n.lift);
  }
}
