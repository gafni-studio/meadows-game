/**
 * v0.4.1: the F2 debug menu. Teleport to an area, spawn a mob, jump to a quest step, view a character's clips on loop.
 * Plain DOM, closed by default, nothing on screen hints at it. While open it swallows the keyboard (the Hero neither
 * moves nor attacks); using it marks the save `cheated`, like the test console. Esc or F2 closes it.
 */
import { DB } from '../data/db';
import { AREAS } from '../world/areas';
import { Game } from '../systems/GameState';
import * as Q from '../systems/Quests';
import { jumpToStep } from '../systems/quests/debug';
import { clipsOf, ensureRigs } from '../anim/assets';
import { HERO_CLIPS, HERO_CLIMB, MOB_RIGS, NPC_RIGS } from '../anim/clipMap';
import { SHEETS, playSheet, type SheetId } from '../systems/fxChibi';
import { ClipViewer } from '../scenes/world/clipViewer';
import type { Monster } from '../entities/Monster';
import { clampVitals } from '../systems/Player';

type Tab = 'areas' | 'mobs' | 'quests' | 'clips';
const TABS: [Tab, string][] = [['areas', 'Areas'], ['mobs', 'Mobs'], ['quests', 'Quests'], ['clips', 'Clips']];
const AREA_ORDER = ['sunny_pasture', 'meadow_west', 'sunlit_hollow', 'meadow_town', 'meadow_east', 'dirt_banks_west', 'dirt_banks_east', 'solhaven', 'pilgrims_road', 'sunlit_ridge', 'weeping_grotto', 'whisperwood', 'whisperwood_camp', 'briar_trail', 'canopy_sanctum', 'shrine_camp', 'veil_glade', 'forest_shrine', 'stag_hollow'];

/** Characters the viewer can show: rig id and display name. */
export function viewerCharacters(): { id: string; name: string }[] {
  const names = (id: string) => DB.npcs[id]?.name ?? DB.monsters[id]?.name ?? id;
  return [
    { id: 'hero', name: 'Hero' },
    { id: HERO_CLIMB.rig, name: 'Hero (climbing, back view)' },
    ...Object.keys(NPC_RIGS).map((id) => ({ id, name: names(id) })),
    ...[...new Set(Object.values(MOB_RIGS).map((m) => m.rig))].map((id) => ({ id, name: names(id) })), // v0.5.36: one entry per rig (Golden Sheep shares the sheep's)
  ];
}

/** Clip names of a character, as they exist now (new numbered clips show up by themselves). */
export const clipNames = (rig: string): string[] => Object.keys(clipsOf(rig));

export class DebugMenu {
  private el: HTMLElement;
  private tab: Tab = 'areas';
  private line: string | null = null;
  private rig = 'hero';
  private clip = '';
  private viewer: ClipViewer | null = null;
  private spawned: Monster[] = [];
  private status = '';

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'dbg';
    this.el.hidden = true;
    document.getElementById('ui')!.append(this.el);
    // capture phase: while open, no other key handler (Hud, Phaser) sees the keys
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    window.addEventListener('keyup', (e) => { if (Game.debugOpen) e.stopImmediatePropagation(); }, true);
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    Game.events.on('close-all', () => this.leaveScene());
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'F2') { e.preventDefault(); e.stopImmediatePropagation(); this.toggle(); return; }
    if (!Game.debugOpen) return;
    if (e.key === '`' || e.code === 'Backquote') { this.toggle(false); return; } // the console opens as usual
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); this.toggle(false); }
    else if (this.tab === 'clips' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); this.step(e.key === 'ArrowRight' ? 1 : -1); }
  }

  private toggle(force?: boolean): void {
    const open = force ?? !Game.debugOpen;
    if (open && Game.consoleOpen) return;
    Game.debugOpen = open;
    this.el.hidden = !open;
    Game.events.emit('keyboard', !open);
    if (open) this.render(); else this.viewer?.stop(), (this.viewer = null);
  }

  /** The scene is about to restart: its viewer objects and spawned mobs go with it. */
  private leaveScene(): void { this.viewer = null; this.spawned = []; if (Game.debugOpen) this.render(); }

  private mark(): void {
    Game.player.cheated = true;
    clampVitals(Game.player);
    Game.changed();
    Game.save();
  }

  private onClick(e: MouseEvent): void {
    const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!b) return;
    b.blur(); // keep keyboard focus on the game
    const { act, id, n } = b.dataset;
    const s = Game.scene;
    if (act === 'tab') { this.tab = id as Tab; if (this.tab !== 'clips') { this.viewer?.stop(); this.viewer = null; } else this.playClip(); }
    else if (act === 'area' && s && id) { this.mark(); this.status = `→ ${DB.areas[id]?.name ?? id}`; s.travel(id); }
    else if (act === 'spawn' && s && id) {
      const x = s.player.x + 100 + (this.spawned.length % 5) * 30;
      this.status = `Loading ${DB.monsters[id].name}…`;
      void s.spawnReady(id, x).then((m) => {
        if (!m || Game.scene !== s) return;
        this.spawned.push(m); this.mark(); this.status = `Spawned ${DB.monsters[id].name}`; this.render();
      });
    } else if (act === 'clear' && s) {
      const k = this.spawned.length;
      for (const m of this.spawned) { s.monsters = s.monsters.filter((x) => x !== m); m.destroy(); }
      this.spawned = [];
      this.status = `Cleared ${k}`;
    } else if (act === 'line') this.line = this.line === id ? null : id!;
    else if (act === 'step' && id) { this.status = jumpToStep(Game.player, id, Number(n)); this.mark(); }
    else if (act === 'rig' && id) { this.rig = id; this.clip = clipNames(id)[0] ?? ''; this.playClip(); }
    else if (act === 'clip' && id) { this.clip = id; this.playClip(); }
    else if (act === 'fx' && s && id) { // v0.4.4: play an FX sheet on the Hero (the arcs and the burst use his feet as pivot)
      this.status = playSheet(s, id as SheetId, s.player.x + (id === 'hit_spark' ? s.facing * 40 : 0), s.player.y - (id === 'hit_spark' ? 24 : 0), s.facing) ? `FX ${id}` : `FX ${id}: art not loaded`;
    }
    else if (act === 'prev' || act === 'next') this.step(act === 'next' ? 1 : -1);
    this.render();
  }

  private step(d: number): void {
    const names = clipNames(this.rig);
    if (!names.length) return;
    this.clip = names[(Math.max(0, names.indexOf(this.clip)) + d + names.length) % names.length];
    this.playClip();
    this.render();
  }

  private playClip(): void {
    const s = Game.scene;
    if (!s) return;
    if (!this.clip || !clipNames(this.rig).includes(this.clip)) this.clip = clipNames(this.rig).includes(HERO_CLIPS.stand) && this.rig === 'hero' ? HERO_CLIPS.stand : clipNames(this.rig)[0] ?? '';
    if (!this.clip) return;
    const rig = this.rig, clip = this.clip;
    void ensureRigs(s, [rig]).then(() => {
      if (this.rig !== rig || this.clip !== clip || this.tab !== 'clips' || !Game.debugOpen || Game.scene !== s) return;
      this.viewer ??= new ClipViewer(s);
      this.viewer.show(rig, clip);
    });
  }

  private render(): void {
    const btn = (label: string, a: string, id = '', extra = '', n = '') => `<button data-act="${a}" data-id="${id}" data-n="${n}" class="${extra}">${label}</button>`;
    let body = '';
    if (this.tab === 'areas') {
      const here = Game.scene?.areaId;
      body = AREA_ORDER.filter((a) => AREAS[a]).map((a) => btn(DB.areas[a]?.name ?? a, 'area', a, a === here ? 'on' : '')).join('');
    } else if (this.tab === 'mobs') {
      body = btn('Clear spawned (' + this.spawned.length + ')', 'clear') + Object.values(DB.monsters).map((m) => btn(`Lv${m.level} ${m.name}`, 'spawn', m.id)).join('');
    } else if (this.tab === 'quests') {
      const p = Game.player;
      body = Q.allLines().map((l) => {
        const st = Q.state(p, l);
        const tag = st.done ? 'done' : st.step ? `step ${st.step}` : '–';
        let h = btn(`${Q.lineName(l)} <i>${tag}</i>`, 'line', l, l === this.line ? 'on' : '');
        if (l === this.line) h += Q.rowsOf(l).map((r) => btn(`${r.step}. ${r.objective}`, 'step', l, 'sub' + (st.step === r.step && !st.done ? ' on' : ''), String(r.step))).join('');
        return h;
      }).join('');
    } else {
      const names = clipNames(this.rig);
      body = `<div class="row">${viewerCharacters().map((c) => btn(c.name, 'rig', c.id, c.id === this.rig ? 'on' : '')).join('')}</div>`
        + `<div class="row">${btn('◀ prev', 'prev')}${btn('next ▶', 'next')}</div><div class="row">`
        + names.map((c) => btn(c, 'clip', c, c === this.clip ? 'on' : '')).join('') + '</div>'
        + `<div class="row"><span>FX on the Hero:</span>${(Object.keys(SHEETS) as SheetId[]).map((f) => btn(f, 'fx', f)).join('')}</div>`
        + `<p>${this.rig} · ${this.clip || '–'} (${names.indexOf(this.clip) + 1}/${names.length}) · looping · ←/→ steps</p>`;
    }
    this.el.innerHTML = `<div class="dbg-head"><b>Debug</b> ${TABS.map(([t, l]) => btn(l, 'tab', t, t === this.tab ? 'on' : '')).join('')}</div>`
      + `<div class="dbg-body">${body}</div><div class="dbg-foot">${this.status || 'F2 / Esc closes'}</div>`;
  }
}
