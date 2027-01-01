/**
 * Proof of concept: the world on one player's screen.
 * Own Hero: real Arcade physics and the game's own input rules (copied from scenes/world/player.ts and WorldScene.trySwing),
 * never waiting for the server. Everything else is drawn from server reports, 0.1 s behind.
 */
import Phaser from 'phaser';
import { ASSUME, CONTACT, PLAYER_HIT_KB, TILE } from '../../src/data/assumptions';
import { DB } from '../../src/data/db';
import { Puppet, hideHost } from '../../src/anim/Puppet';
import { HERO_CLIPS, HERO_HEIGHT, HERO_MORE, MOB_RIGS, isAttackClip } from '../../src/anim/clipMap';
import { queueRigs } from '../../src/anim/assets';
import { outfitWorn } from '../../src/anim/outfit';
import { WEAPON_ART } from '../../src/anim/weapons';
import { applyBody, buildPlaceholderTextures, fitSlot, preloadSprites } from '../../src/art/SpriteFactory';
import { bladeTrail, smashImpact } from '../../src/scenes/world/bladeFx';
import { queueBackdrops } from '../../src/scenes/world/backdrops';
import { makeHitText, tintOf } from '../../src/scenes/world/hitText';
import { kitBackdropKeys, kitParallax, kitTerrain, preloadKits } from '../../src/scenes/world/kit';
import { kitProps, preloadProps } from '../../src/scenes/world/kitProps';
import type { WorldScene } from '../../src/scenes/WorldScene';
import * as Fx from '../../src/systems/CombatFx';
import { COMBAT, chainRecoveryMs, nextChainStep } from '../../src/systems/combatFeel';
import { Controls } from '../../src/systems/Controls';
import { Game } from '../../src/systems/GameState';
import * as P from '../../src/systems/Player';
import { playSfx } from '../../src/systems/Sfx';
import { isTwoHanded } from '../../src/systems/weaponClass';
import { stepUpTo } from '../../src/world/surface';
import { ZOOM, restScrollY } from '../../src/view';
import { AREA, FEET_Y, GEO, GROUND_Y, H, INTERP_MS, MOB_STATES, MOVE_MS, W, mobSlot, pickTarget,
  type DropMsg, type HitMsg, type HurtMsg, type MeMsg, type MoveMsg, type SnapMsg, type SwingMsg } from '../shared';
import { DELAYS, LOSSES, type Link } from './link';

interface MobView { uid: number; id: string; x: number; y: number; hp: number; state: string; seq: number; windupMs: number; flip: boolean; pup: Puppet; bar: Phaser.GameObjects.Graphics; name: Phaser.GameObjects.Text; flashUntil: number; deadAt: number; fade: number; hold: number; drawnX: number }
interface Other { sid: string; pup: Puppet; as: number; name: Phaser.GameObjects.Text; x: number; y: number }
interface Hello { sid: string; p: P.PlayerData; mobs: [number, string][]; x: number; y: number; ep: number }
const $ = (id: string) => document.getElementById(id)!;
const HARD = new Set<string>([...HERO_MORE.attacks, HERO_MORE.attackUp, HERO_CLIPS.hurt!]);
const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);

export class AttackScene extends Phaser.Scene {
  // the fields the game's own drawing code reads from WorldScene
  areaId = AREA; geo = GEO; groundY = GROUND_Y; climbs: unknown[] = []; postX = null;
  private hero!: Phaser.Physics.Arcade.Sprite;
  private pup!: Puppet;
  private controls!: Controls;
  private hello?: Hello;
  private dead = false; private ep = 1; private facing = -1;
  private swingReadyAt = 0; private faceLockUntil = 0; private knockUntil = 0; private dashUntil = 0; private dashReadyAt = 0; private dashDir = 1;
  private dropUntil = 0; private flashUntil = 0; private pending = false; private chainStep = -1; private lastBasicAt = 0; private airSince = 0;
  private crouching = false; private dashSent = false;
  private animSeq = 0; private swingNo = 0; private lastMoveAt = 0;
  private snaps: SnapMsg[] = []; private offsets: number[] = []; private offset: number | null = null; private renderT = 0;
  private mobs = new Map<number, MobView>();
  private others = new Map<string, Other>();
  private looks = new Map<string, { worn: ReturnType<typeof outfitWorn>; weapon?: string }>();
  private drops = new Map<number, { dot: Phaser.GameObjects.Arc; txt: Phaser.GameObjects.Text; qty: number; name: string }>();
  private later: { t: number; run: () => void }[] = [];
  private texts: Phaser.GameObjects.BitmapText[] = [];
  private guesses = new Map<number, { uid: number; at: number }>();
  private hitStopUntil = 0;
  /** what the notes are written from */
  readonly stats = { swings: 0, answerMs: [] as number[], shoveMs: [] as number[], wrong: 0, fixes: 0, hurt: 0, kills: 0, deaths: 0, worstGap: 0 };
  private shoveWatch = new Map<number, { at: number; x: number }>();
  private lastSnapAt = 0;

  constructor(readonly link: Link) { super('World'); }

  preload() {
    preloadSprites(this); preloadKits(this); preloadProps(this);
    queueBackdrops(this, kitBackdropKeys(GEO.kit, false));
    for (const w of WEAPON_ART) this.load.image(w.key, w.file);
    queueRigs(this, ['hero', 'sun_ram', 'wool_sheep']);
  }

  create() {
    buildPlaceholderTextures(this);
    this.physics.world.setBounds(0, 0, W, H);
    this.physics.world.gravity.y = ASSUME.gravity;
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W, H).setZoom(ZOOM);
    cam.scrollY = restScrollY(H);
    const as = this as unknown as WorldScene;
    kitParallax(as, GEO.kit, W, H);
    kitTerrain(as, GEO.kit, W, H, FEET_Y);
    kitProps(as, GEO.kit, FEET_Y);
    const solid = this.physics.add.staticGroup(), ledges = this.physics.add.staticGroup();
    const box = (x: number, y: number, w: number, h: number) => this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
    solid.add(box(0, FEET_Y, W, 64));
    for (const b of GEO.blocks ?? []) solid.add(box(b.x * TILE, FEET_Y - b.h * TILE, b.w * TILE, b.h * TILE));
    for (const p of GEO.platforms) ledges.add(box(p.x * TILE, GROUND_Y - p.y * TILE, p.w * TILE, 16));

    this.hero = this.physics.add.sprite(W - 200, FEET_Y - 2, 'player.warrior').setOrigin(0.5, 1);
    fitSlot(this, this.hero, 'player.warrior');
    applyBody(this.hero, 'player.warrior');
    hideHost(this.hero);
    this.hero.setCollideWorldBounds(true);
    this.physics.add.collider(this.hero, solid);
    this.physics.add.collider(this.hero, ledges, undefined, (h, l) => {
      if (this.time.now < this.dropUntil) return false;
      const b = (h as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.Body, t = ((l as Phaser.GameObjects.Rectangle).body as Phaser.Physics.Arcade.StaticBody).top;
      return b.velocity.y >= 0 && (b.bottom <= t + 12 || b.prev.y + b.height <= t + 6);
    });
    this.pup = new Puppet(this, 'hero', HERO_HEIGHT, 10);
    this.pup.heldWeapon = true;
    this.pup.play(HERO_CLIPS.stand);
    cam.startFollow(this.hero, false, 0.12, 0.12, 0, 60);
    this.controls = new Controls(this);
    for (let i = 0; i < 16; i++) this.texts.push(makeHitText(this));
    this.events.on('postupdate', (_t: number, d: number) => this.draw(d));
    this.listen();
    this.buildPanel();
    this.link.send('ready', 0);
  }

  // ── from the server ──
  private listen() {
    const on = this.link.on.bind(this.link);
    on<Hello>('hello', (m) => {
      this.hello = m; this.ep = m.ep; Game.player = m.p;
      this.hero.setPosition(m.x, m.y - 2);
      for (const [uid, id] of m.mobs) this.addMob(uid, id);
      this.wear();
    });
    on<[string, (string | undefined)[], string | undefined][]>('who', (list) => {
      this.looks = new Map(list.map(([sid, items, weapon]) => [sid, { worn: outfitWorn(items), weapon }]));
      for (const [sid, o] of this.others) if (!this.looks.has(sid)) { o.pup.destroy(); o.name.destroy(); this.others.delete(sid); }
      this.wear();
    });
    on<SnapMsg>('snap', (s) => {
      const now = performance.now();
      if (this.lastSnapAt) this.stats.worstGap = Math.max(this.stats.worstGap, now - this.lastSnapAt);
      this.lastSnapAt = now;
      this.snaps.push(s);
      if (this.snaps.length > 60) this.snaps.shift();
      // the server clock as this screen receives it: the quickest of the last 2 s, so one late report does not shift time
      this.offsets.push(s.t - now);
      if (this.offsets.length > 40) this.offsets.shift();
      const want = Math.max(...this.offsets);
      this.offset = this.offset == null || Math.abs(want - this.offset) > 400 ? want : this.offset + (want - this.offset) * 0.1;
    });
    on<HitMsg>('hit', (m) => (m.by === this.hello?.sid ? this.myHit(m) : m.uid && this.later.push({ t: m.t, run: () => this.otherHit(m) })));
    on<HurtMsg>('hurt', (m) => this.hurt(m));
    on<MeMsg>('me', (m) => {
      $('lv').textContent = `Lv ${m.level}   HP ${m.hp} / ${m.maxHp}   XP ${m.xp} / ${m.next}`;
      ($('bar').firstElementChild as HTMLElement).style.width = `${(100 * m.hp) / m.maxHp}%`;
      if (m.gained) { this.log(`+${m.gained} XP`); this.stats.kills++; }
      if (m.lost != null) { this.log(`You fell. Lost ${m.lost} XP.`); this.die(); }
    });
    on<DropMsg>('drop', (d) => {
      const dot = this.add.circle(d.x, d.y - 20, 4, 0xffe08a).setStrokeStyle(1, 0x603818).setDepth(9);
      const txt = this.label(d.x, d.y - 12, d.qty > 1 ? `${d.name} x${d.qty}` : d.name).setVisible(true);
      this.tweens.add({ targets: dot, y: d.y - 5, duration: 380, ease: 'Bounce.easeOut' });
      this.drops.set(d.id, { dot, txt, qty: d.qty, name: d.name });
    });
    on<number>('got', (id) => {
      const d = this.drops.get(id);
      if (!d) return;
      this.log(`${d.name} x${d.qty}`); playSfx('pickup');
      d.dot.destroy(); d.txt.destroy(); this.drops.delete(id);
    });
    on<{ x: number; y: number; ep: number }>('respawn', (m) => { this.dead = false; this.ep = m.ep; this.hero.setPosition(m.x, m.y - 2).setVelocity(0, 0); this.pup.play(HERO_CLIPS.stand, { restart: true }); this.flashUntil = this.time.now + 1500; });
    on<{ x: number; y: number; ep: number }>('fix', (m) => { this.ep = m.ep; this.stats.fixes++; this.hero.setPosition(m.x, m.y); });
  }

  private label(x: number, y: number, s: string) {
    return this.add.text(x, y, s, { fontFamily: 'system-ui', fontSize: '34px', fontStyle: 'bold', color: '#ffffff', stroke: '#3a2410', strokeThickness: 7 }).setOrigin(0.5, 1).setScale(0.55 / ZOOM).setDepth(20);
  }
  private addMob(uid: number, id: string) {
    const rig = MOB_RIGS[id];
    const pup = new Puppet(this, rig.rig, mobSlot(id).h * ZOOM * rig.size, 8);
    pup.play(rig.clips.stand);
    this.mobs.set(uid, { uid, id, x: -999, y: 0, hp: 0, state: '', seq: -1, windupMs: 0, flip: false, pup, bar: this.add.graphics().setDepth(19), name: this.label(0, 0, `Lv${DB.monsters[id].level} ${DB.monsters[id].name}`), flashUntil: 0, deadAt: 0, fade: 1, hold: 0, drawnX: 0 });
  }
  private wear() {
    const l = this.hello && this.looks.get(this.hello.sid);
    if (l) { this.pup.worn = l.worn; this.pup.weapon = l.weapon; }
    for (const [sid, o] of this.others) { const q = this.looks.get(sid); if (q) { o.pup.worn = q.worn; o.pup.weapon = q.weapon; } }
  }

  private float(x: number, y: number, s: string, color: string, size: number) {
    const t = this.texts.shift()!; this.texts.push(t);
    this.tweens.killTweensOf(t);
    t.setText(s).setTint(tintOf(color)).setFontSize(size).setPosition(x, y).setAlpha(1).setVisible(true);
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, duration: 750, ease: 'Cubic.easeOut', onComplete: () => t.setVisible(false) });
  }
  private log(s: string) { const el = $('log'); el.innerHTML = [...el.innerHTML.split('<br>').filter(Boolean), s].slice(-4).join('<br>'); }

  /** The answer to my own swing: the number, and anything I guessed wrong. */
  private myHit(m: HitMsg) {
    const g = this.guesses.get(m.n);
    this.guesses.delete(m.n);
    if (g) { this.stats.answerMs.push(performance.now() - g.at); if (this.stats.answerMs.length > 50) this.stats.answerMs.shift(); if (g.uid !== m.uid) this.stats.wrong++; }
    const v = this.mobs.get(m.uid);
    if (!v) return;
    const y = v.y - v.pup.height - 4;
    if (m.miss) { this.float(v.x, y, 'MISS', '#c8c8c8', 11); return; }
    this.float(v.x, y, `${m.dmg}`, m.crit ? '#ffcf33' : '#ffffff', m.crit ? 15 : 12);
    if (m.crit) Fx.impactFlash(this, v.x, v.y - 20, 0xffe066, 24);
    v.hp = m.hp;
    if (m.dead) this.killView(v); else if (g) this.shoveWatch.set(v.uid, { at: g.at, x: v.x });
  }
  private otherHit(m: HitMsg) {
    const v = this.mobs.get(m.uid);
    if (!v) return;
    this.float(v.x, v.y - v.pup.height - 4, m.miss ? 'MISS' : `${m.dmg}`, m.miss ? '#c8c8c8' : '#bcd8ff', 10);
    if (!m.miss) { Fx.hitSparks(this, v.x, v.y - 20, m.crit); v.flashUntil = this.time.now + 70; }
  }
  private killView(v: MobView) {
    if (v.deadAt) return;
    v.deadAt = this.renderT;
    playSfx('mob_death');
    v.pup.play(MOB_RIGS[v.id].clips.death, { restart: true, once: true });
  }

  /** A mob's blow: the server says it landed, my Hero does the falling back (WorldScene.monsterSwings). */
  private hurt(m: HurtMsg) {
    const mine = m.sid === this.hello?.sid, o = this.others.get(m.sid);
    const x = mine ? this.hero.x : o?.x ?? 0, y = mine ? this.hero.y : o?.y ?? 0;
    if (m.miss) { this.float(x, y - 60, 'MISS', '#c8c8c8', 14); return; }
    this.float(x, y - 60, `-${m.dmg}`, mine ? '#ff6b6b' : '#ffb0a0', mine ? 16 : 11);
    if (!mine || this.dead) return;
    this.stats.hurt++;
    playSfx('hurt');
    const now = this.time.now;
    this.knockUntil = now + 200; this.flashUntil = now + ASSUME.hurtInvulnMs;
    if (!(m.contact && this.pup.busy && isAttackClip(this.pup.name))) this.act(HERO_CLIPS.hurt!);
    const k = m.contact ? CONTACT.kbScale : 1;
    this.hero.setVelocity(Math.sign(this.hero.x - m.fromX || 1) * PLAYER_HIT_KB.vx * k, PLAYER_HIT_KB.vy * k);
  }
  private die() { this.dead = true; this.stats.deaths++; this.hero.setVelocityX(0); this.pup.play(HERO_CLIPS.death, { restart: true, once: true }); }

  // ── my Hero, at once ──
  private act(clip: string) { this.pup.play(clip, { restart: true, once: true }); this.animSeq++; this.sendMove(true); }

  update(now: number, delta: number) {
    if (!this.hello) return;
    Game.now = now;
    if (!this.dead) this.input2(now);
    if (performance.now() - this.lastMoveAt >= MOVE_MS) this.sendMove();
    if (this.offset != null) {
      const want = performance.now() + this.offset - INTERP_MS;
      this.renderT = Math.abs(want - this.renderT) > 500 ? want : Math.max(this.renderT, want);
    }
    void delta;
  }
  private get seen() { const l = this.snaps[this.snaps.length - 1]; return l ? Math.min(this.renderT, l.t) : 0; }

  private input2(now: number) {
    const c = this.controls, body = this.hero.body as Phaser.Physics.Arcade.Body;
    const vx = (c.down('right') ? 1 : 0) - (c.down('left') ? 1 : 0), grounded = body.blocked.down;
    if (c.pressed('dash') && now >= this.dashReadyAt && now >= this.knockUntil) {
      this.dashDir = this.facing = vx || this.facing;
      this.dashUntil = now + COMBAT.dash.ms; this.dashReadyAt = now + COMBAT.dash.cooldownMs;
      this.faceLockUntil = this.knockUntil = 0; this.swingReadyAt = Math.min(this.swingReadyAt, now);
      if (this.pup.busy && isAttackClip(this.pup.name)) this.pup.play(HERO_CLIPS.stand, { restart: true });
      playSfx('dash'); this.dashSent = false; this.sendMove(true);
    }
    const dashing = now < this.dashUntil;
    this.crouching = grounded && c.down('down') && !dashing;
    if (dashing) body.setVelocityX(this.dashDir * COMBAT.dash.speed);
    else if (now >= this.knockUntil) body.setVelocityX(vx * ASSUME.playerSpeed * (this.crouching ? 0.45 : 1));
    if (vx && now >= this.faceLockUntil && !dashing) this.facing = vx;
    if (c.pressed('jump') && grounded) {
      const onLedge = GEO.platforms.some((p) => Math.abs(body.bottom - (GROUND_Y - p.y * TILE)) < 4 && this.hero.x > p.x * TILE && this.hero.x < (p.x + p.w) * TILE);
      if (c.down('down') && onLedge) { this.dropUntil = now + 260; body.setVelocityY(80); } else { body.setVelocityY(-ASSUME.jumpVelocity); playSfx('jump'); }
    }
    if (vx && !this.crouching && grounded && (vx < 0 ? body.blocked.left : body.blocked.right)) {
      const top = stepUpTo(GEO, FEET_Y, this.hero.x + vx * (body.halfWidth + 3), body.bottom);
      if (top != null) this.hero.y = top - 0.5;
    }
    const dir = c.down('up') ? 'up' as const : !grounded && c.down('down') ? 'down' as const : undefined;
    if (c.pressed('attack')) { if (!this.swing(now, dir)) this.pending = true; }
    else if (this.pending) { if (this.swing(now, dir)) this.pending = false; }
    else if (c.down('attack')) this.swing(now, dir);
  }

  /** WorldScene.trySwing + swingFx for the basic attack. */
  private swing(now: number, dir?: 'up' | 'down'): boolean {
    if (now < this.swingReadyAt) return false;
    const interval = P.attackIntervalMs(Game.player);
    let clip: string, step = 0, recovery = interval;
    if (dir) { clip = dir === 'up' ? HERO_MORE.attackUp : 'smash_v2'; this.chainStep = -1; playSfx('swing_1'); }
    else {
      step = this.chainStep = nextChainStep(this.chainStep, now - this.lastBasicAt, interval);
      this.lastBasicAt = now;
      clip = step === COMBAT.chainLength - 1 ? 'smash_v2' : 'slash';
      recovery = chainRecoveryMs(step, interval);
      playSfx(step === 0 ? 'swing_1' : step === 1 ? 'swing_2' : 'swing_finisher');
    }
    if (clip === 'slash' && isTwoHanded(this.pup.weapon)) clip = 'smash_v2';
    this.swingReadyAt = now + recovery; this.faceLockUntil = now + COMBAT.faceLockMs;
    const f = this.facing, body = this.hero.body as Phaser.Physics.Arcade.Body;
    this.act(clip);
    const land = () => this.land(f, step, dir);
    if (!(clip === 'smash_v2' ? smashImpact(this, this.pup, clip, land) : bladeTrail(this, this.pup, clip, land))) land();
    if (body.blocked.down && Math.abs(body.velocity.x) < 8) { this.knockUntil = now + COMBAT.stepMs; body.setVelocityX(f * COMBAT.stepVx); }
    return true;
  }
  /** The blade lands: show it now on the mobs I see, and ask the server what it did. */
  private land(f: number, step: number, dir?: 'up' | 'down') {
    if (this.dead || this.offset == null) return;
    const n = ++this.swingNo, x = this.hero.x, y = this.hero.y;
    this.stats.swings++;
    const alive = [...this.mobs.values()].filter((m) => m.state && m.state !== 'dead' && !m.deadAt);
    const v = pickTarget(alive, x, y, f, dir);
    this.guesses.set(n, { uid: v?.uid ?? 0, at: performance.now() });
    this.link.send('swing', { n, x, y, f, step, dir, seen: this.seen, at: performance.now() + this.offset, ep: this.ep } satisfies SwingMsg);
    if (!v) { playSfx('miss'); return; }
    playSfx('hit');
    Fx.hitSparks(this, v.x, v.y - mobSlot(v.id).h * 0.45);
    Fx.hitStop(this, Fx.FX.hitstopBasic);
    this.hitStopUntil = this.time.now + Fx.FX.hitstopBasic;
    v.flashUntil = this.time.now + 70;
    if (v.state !== 'windup') v.pup.play(MOB_RIGS[v.id].clips.hurt, { restart: true, once: true });
    if (dir === 'down') this.hero.setVelocityY(-ASSUME.jumpVelocity * COMBAT.downBounce);
  }

  private sendMove(force = false) {
    if (!this.hello || this.dead || !this.snaps.length) return;
    void force;
    this.lastMoveAt = performance.now();
    const m: MoveMsg = { x: this.hero.x, y: this.hero.y, f: this.facing, an: this.pup.name, as: this.animSeq, sp: 1, ep: this.ep, seen: this.seen };
    if (this.time.now < this.dashUntil && !this.dashSent) { m.dash = 1; this.dashSent = true; }
    this.link.send('move', m);
  }

  // ── drawing (after physics) ──
  private draw(dt: number) {
    if (!this.hello) return;
    this.drawHero(dt);
    const t = this.renderT, s = this.snaps;
    while (this.later.length && this.later[0].t <= t) this.later.shift()!.run();
    if (!s.length) return;
    let i = s.length - 1;
    while (i > 0 && s[i].t > t) i--;
    const a = s[i], b = s[Math.min(i + 1, s.length - 1)];
    const k = b.t > a.t ? Phaser.Math.Clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    const frozen = this.time.now < this.hitStopUntil;
    for (const r of a.m) {
      const v = this.mobs.get(r[0]), q = b.m.find((z) => z[0] === r[0]);
      if (v && q) this.drawMob(v, r, r[1] + (q[1] - r[1]) * (Math.abs(q[1] - r[1]) > 200 ? 1 : k), r[2] + (q[2] - r[2]) * k, dt, frozen);
    }
    for (const r of a.p) {
      if (r[0] === this.hello.sid) continue;
      const q = b.p.find((z) => z[0] === r[0]) ?? r;
      let o = this.others.get(r[0]);
      if (!o) {
        const pup = new Puppet(this, 'hero', HERO_HEIGHT, 9);
        pup.heldWeapon = true;
        this.others.set(r[0], o = { sid: r[0], pup, as: -1, name: this.label(0, 0, ''), x: r[1], y: r[2] });
        this.wear();
      }
      const jump = Math.abs(q[1] - r[1]) > 200;
      o.x = r[1] + (q[1] - r[1]) * (jump ? 1 : k); o.y = r[2] + (q[2] - r[2]) * k;
      const once = HARD.has(r[4]) || r[4] === HERO_CLIPS.death;
      if (r[5] !== o.as || o.pup.name !== r[4]) { o.pup.play(r[4], { restart: r[5] !== o.as, once }); o.as = r[5]; }
      o.pup.flip = r[3] < 0;
      o.pup.update(dt, o.x, o.y);
      o.name.setPosition(o.x, o.y - 52).setText(`Player 2   ${r[7]} / ${r[8]}`);
    }
    this.panel();
  }

  private drawMob(v: MobView, r: SnapMsg['m'][number], x: number, y: number, dt: number, frozen: boolean) {
    const c = MOB_RIGS[v.id].clips, state = MOB_STATES[r[4]], speed = Math.abs(x - v.x) / Math.max(0.001, dt / 1000);
    v.x = x; v.y = y;
    // my hit-stop holds the mobs where they are, then they catch up
    if (frozen) v.hold = v.drawnX - x; else v.hold *= Math.exp(-dt / 40);
    if (Math.abs(v.hold) > 60) v.hold = 0;
    const w = this.shoveWatch.get(v.uid);
    if (w && Math.abs(x - w.x) > 2) { this.stats.shoveMs.push(performance.now() - w.at); if (this.stats.shoveMs.length > 50) this.stats.shoveMs.shift(); this.shoveWatch.delete(v.uid); }
    if (v.deadAt) { // I killed it: it stays down here while the reports catch up
      if (state !== 'dead' && this.renderT > v.deadAt + 1500) { v.deadAt = 0; v.fade = 1; v.hp = r[6]; }
    } else if (state === 'dead') {
      if (v.state && v.state !== 'dead') this.killView(v); else if (!v.state) { v.deadAt = this.renderT; v.fade = 0; }
    } else {
      if (r[5] !== v.seq) {
        if (state === 'windup') { const at = v.pup.eventAt(c.attack!, 'hit'); v.pup.play(c.attack, { restart: true, once: true, speed: at > 0 ? at / Math.max(80, r[7]) : 1 }); }
        if (state === 'hitstun') { if (v.pup.name !== c.hurt) v.pup.play(c.hurt, { restart: true, once: true }); if (this.link.delay === 0) v.hp = r[6]; }
      }
      v.hp = Math.min(v.hp || r[6], r[6]); if (state === 'idle') v.hp = r[6];
      if (!v.pup.busy && state !== 'windup') {
        const ref = ASSUME.monsterSpeed[v.id] ?? ASSUME.monsterSpeed.default;
        if (speed > 5) v.pup.play(c.move, { speed: Phaser.Math.Clamp(speed / ref, 0.5, 1.6) }); else v.pup.play(c.stand);
      }
    }
    v.seq = r[5]; v.state = state; v.flip = !!r[3];
    if (v.deadAt && !v.pup.busy) v.fade = Math.max(0, v.fade - dt / 350);
    v.pup.flip = v.flip; v.pup.alpha = v.fade;
    v.pup.setTint(this.time.now < v.flashUntil ? 0xffffff : state === 'windup' && !v.deadAt ? 0xff7070 : null, this.time.now < v.flashUntil);
    v.drawnX = x + v.hold;
    v.pup.update(dt, v.drawnX, y);
    const top = y - v.pup.height - 4, max = DB.monsters[v.id].hp, show = !v.deadAt;
    v.name.setVisible(show).setPosition(v.drawnX, top - 5);
    v.bar.clear();
    if (show && v.hp < max) v.bar.fillStyle(0x000000, 0.6).fillRect(v.drawnX - 20, top - 3, 40, 4).fillStyle(0xe05a4a).fillRect(v.drawnX - 19.5, top - 2.5, 39 * (v.hp / max), 3);
  }

  /** The clip choice of scenes/world/puppets.ts, without climbing and sitting. */
  private drawHero(dt: number) {
    const h = this.pup, body = this.hero.body as Phaser.Physics.Arcade.Body, now = this.time.now;
    const vx = Math.abs(body.velocity.x), vy = body.velocity.y, busy = h.busy && HARD.has(h.name);
    if (!this.dead) {
      if (!body.blocked.down) { if (!this.airSince) this.airSince = now; if (!busy) h.play(vy < -10 ? HERO_MORE.air.jump : HERO_MORE.air.fall); }
      else {
        const landed = this.airSince && now - this.airSince >= HERO_MORE.landMinAirMs;
        this.airSince = 0;
        if (now < this.dashUntil && !busy) h.play(HERO_MORE.crouch);
        else if (landed && !busy) h.play(HERO_MORE.air.land, { restart: true, once: true });
        else if (!busy && !(h.busy && h.name === HERO_MORE.air.land && vx <= 8)) {
          if (this.crouching) h.play(vx > 8 ? HERO_MORE.crouchWalk : HERO_MORE.crouch);
          else if (vx > 8) h.play(HERO_CLIPS.move, { speed: Phaser.Math.Clamp(vx / ASSUME.playerSpeed, 0.6, 2) });
          else h.play(HERO_CLIPS.stand);
        }
      }
    }
    h.flip = this.facing < 0;
    h.alpha = now < this.flashUntil && !this.dead && Math.floor(now / 80) % 2 ? 0.35 : 1;
    h.update(dt, this.hero.x, this.hero.y);
  }

  // ── the switch ──
  private buildPanel() {
    const row = (id: string, values: number[], text: (v: number) => string, get: () => number, set: (v: number) => void, key: string) => {
      const el = $(id), paint = () => el.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', values[i] === get()));
      const pick = (v: number) => { set(v); this.offsets = []; this.offset = null; Object.assign(this.stats, { swings: 0, answerMs: [], shoveMs: [], wrong: 0, fixes: 0, hurt: 0, kills: 0, deaths: 0, worstGap: 0 }); paint(); };
      for (const v of values) { const b = document.createElement('button'); b.textContent = text(v); b.onclick = () => { pick(v); b.blur(); }; el.append(b); }
      window.addEventListener('keydown', (e) => { if (e.code === key && !e.repeat) pick(values[(values.indexOf(get()) + 1) % values.length]); });
      paint();
    };
    row('delay', DELAYS, (v) => (v ? `${v} ms` : 'Off'), () => this.link.delay, (v) => { this.link.delay = v; }, 'KeyN');
    row('loss', LOSSES, (v) => `${v}%`, () => this.link.loss, (v) => { this.link.loss = v; }, 'KeyL');
  }
  private panelAt = 0;
  private panel() {
    if (this.time.now - this.panelAt < 250) return;
    this.panelAt = this.time.now;
    const s = this.stats;
    $('stats').textContent = `round trip        ${Math.round(this.link.ping)} ms\nhit -> number     ${avg(s.answerMs)} ms\nhit -> mob shoved ${avg(s.shoveMs)} ms\nswings ${s.swings}  disagreed ${s.wrong}  pulled back ${s.fixes}`;
  }
}
