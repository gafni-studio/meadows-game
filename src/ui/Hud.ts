import { classicCombat } from '../systems/combatFeel'; // v0.5.19: classic help line
import * as Tr from '../systems/travel';
import { DB, xpToNext, shopPrice, vendorBuyPrice, consumableEffect, descOf } from '../data/db';
import { ASSUME } from '../data/assumptions';
import { DEV_CONSOLE } from '../config';
import { Game } from '../systems/GameState';
import { resetAndReload, exportSave, importSave } from '../systems/Save';
import { runCommand } from '../systems/Cheats';
import * as P from '../systems/Player';
import { iconUrl, skillIconUrl } from '../art/sprites';
import { Typewriter, parseLine, speakerHtml, offerHtml, rewardChips } from './dialogue';
import { displayName, formatAffix, instanceQuality, isGear, isUnique, uniqueLines, makeGear, GearInstance } from '../systems/Gear';
import * as Sk from '../systems/Skills';
import { GROUP_SLOTS } from '../systems/Bar';
import { slotKey, bindOf, keyLabel, keyNameOf, isReserved, setBind, resetBinds, onBindsChange, slotOfKey, BIND_ROWS, type BindAction } from '../systems/Keybinds';
import * as Q from '../systems/Quests';
import * as C from '../systems/currency';
import { isQuestItem } from '../systems/quests/wants';
import * as Pa from '../systems/Passives';
import * as Ex from '../systems/Exchange';
import * as U from '../systems/Upgrade';
import { renderUpgrade, renderUpgradePreview } from './panels/upgrade';
import * as F from '../systems/Forge';
import { playSfx, getAudio, setAudio } from '../systems/Sfx';
import { routeNpc } from './panels/npc';
import { renderSkills, renderSkillPreview } from './panels/skills';
import { dollHtml, coreStatsHtml, derivedHtml } from './panels/charSheet';
import { paintHeroDoll } from './heroDoll';
import { menuTabsHtml, isMenuPanel, type MenuPanel } from './menuTabs';
import { rarityOf, gearChips, wornFor, lockBadge } from './gearDiff';
import { buyMax, clampQty, buyLabel, stepperHtml } from './buyQty';
import * as Shop from '../systems/shop';
import { shopBuy, shopSell } from './panels/shopActions';
import { installListSelect, LIST_PANELS } from './select';
import { renderJournal, journalKey, journalTab, pinLine } from './panels/journal';
import type { JTab } from './panels/journalData';
import { trackerHtml } from './panels/tracker';
import * as Farm from '../systems/Farm';
import { initStreakBadge } from './streakBadge';
import { paintWard } from './hpWard';

/**
 * DOM overlay UI: HUD, hotbar, toasts, windows and the test console.
 *
 * Keyboard model (mouse optional):
 *   any window open → gameplay keys are ignored (Game.menuOpen)
 *   ← ↑ ↓ →  move the highlighted selection (spatial: works for grids, lists, tabs, buttons)
 *   Enter    activate the selection (OK / buy / sell / use / equip / +1 stat)
 *   Tab      switch Buy/Sell tab in the shop
 *   Esc      close the top window (or open the menu when none is open)
 *   I / C / K  toggle inventory / character / skills,  `  toggle the console
 *   M        (bag / storage) pick up the selected stack → arrows → Enter to place (swap), Esc cancels
 *   X / Del  (bag) drop the selected stack on the ground (asks first for stacks and valuables)
 * Mouse: drag tiles between slots / bag ↔ storage; drag out of the window to drop on the ground.
 * Every [data-nav] element is selectable; activation simply clicks it, so mouse and
 * keyboard share one code path.
 */
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
export const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The rewards screen: a quest's name, one flavor line and the rows. `final` = the quest is complete (banner first). */
interface RewardPayload { line?: string; name: string; flavor: string; rows: string[]; cards?: Q.RewardIcon[]; title?: string; final?: boolean }
type Panel = 'inventory' | 'stats' | 'shop' | 'storage' | 'skills' | 'journal' | 'exchange' | 'upgrade' | 'dialog' | 'rewards' | 'pause' | 'keys' | 'confirm' | 'drop' | 'welcome';
const PANELS: Panel[] = ['inventory', 'stats', 'shop', 'storage', 'skills', 'journal', 'exchange', 'upgrade', 'dialog', 'rewards', 'pause', 'keys', 'confirm', 'drop', 'welcome'];
const TYPE_ORDER = ['consumable', 'gear', 'currency', 'material', 'misc'];
/** v0.5.39: 'uncommon' | 'rare' for materials, else ''. Commons stay plain. */
const matRarity = (it?: { item_type: string; rarity?: string | null } | null): string => (it?.item_type === 'material' && (it.rarity === 'uncommon' || it.rarity === 'rare') ? it.rarity : '');
const typeLabel = (it: { id?: string; item_type: string; rarity?: string | null }): string => {
  if (it.id && Shop.isQuestStarter(it.id)) return Shop.starterLineStarted(Game.player, it.id) ? 'Junk' : 'Quest Starter'; // v0.5.76: a plain trinket once its line has begun
  if (it.item_type === 'misc' && it.id && Q.isQuestItem(it.id)) return 'Quest Item';
  const base = TYPE_LABEL[it.item_type] ?? it.item_type;
  return it.item_type === 'material' && it.rarity ? `${it.rarity[0].toUpperCase()}${it.rarity.slice(1)} ${base}` : base;
};
const TYPE_LABEL: Record<string, string> = { consumable: 'Consumable', gear: 'Gear', currency: 'Currency', material: 'Material', misc: 'Junk' };

export class Hud {
  private stack: Panel[] = [];
  /** v0.5.16: true while Enter fires a synthetic click; mouse clicks on shop tiles / skill nodes only select. */
  private viaKey = false;
  /** v0.5.16: last inventory tile click; two quick clicks on the same tile = Enter (a re-render swaps the element, so no dblclick event). */
  sel: Partial<Record<Panel, string>> = {}; // selected data-key per panel
  shopTab: 'buy' | 'sell' = 'buy';
  /** v0.5.29: whose stall the shop window shows (Mara in town, Bramble at the camp). */
  shopVendor = 'mara';
  private exGive: string | undefined;
  pathTab = 'warrior';
  /** v0.3.1: the skill pulsing in the Paths window after its Path quest (cleared on the first click or close). */
  highlightSkill: string | null = null;
  private lastSettleAt = 0;
  private areaName = '';
  dialogHtml = '';
  private dialogTalk: Q.TalkResult | null = null;
  private dialogPage = 0;
  /** v0.5.40: 'talk' typed pages, 'menu' NPC choice list, 'card' Accept / Not now, 'info' plain text (travel list, notices). */
  private dlgMode: 'talk' | 'menu' | 'card' | 'info' = 'info';
  /** v0.5.40: NPC whose portrait the plain / menu dialogue shows (set by routeNpc). */
  dlgNpc: string | undefined;
  private dlgMenu: { label: string; sub?: string; primary?: boolean; run: () => void }[] = [];
  private tw = new Typewriter();
  private seen = new Set<number>();
  /** v0.5.3: an Enter that just advanced or closed a dialogue (or its key repeat) must not act in the window behind it (a shop buy). */
  private enterGuardUntil = 0;
  /** v0.5.3: a final reward card is on its way (banner delay) or open: the Paths window waits until it is closed. */
  private rewardsPending = false;
  /** v0.5.16: a reward card waiting for Mara's shop to close (it never shows behind the shop). */
  private rewardsHeld = false;
  private afterRewardsOpen = false;
  /** v0.2.6: the quest rewards screen, shown after a quest's last conversation page. */
  private rewards: RewardPayload | null = null;
  private consoleHistory: string[] = [];
  private historyIdx = -1;
  /** Stack picked up for moving (keyboard M or mouse drag). */
  private held: { c: P.Container; idx: number } | null = null;
  /** v0.5.73: Hunting Bag popover open; the material id being dragged out of it. */
  private hbOpen = false; private heldHb: string | null = null;
  private dragSkill: string | null = null; // v0.5.53
  /** v0.5.26: the action waiting for a key in the Keybindings window. */
  private rebinding: BindAction | null = null;
  private dropItem: string | null = null;
  private confirmKind: 'erase' | 'respec' = 'erase';
  private dropUid: string | null = null;
  private invTab: 'all' | 'gear' | 'consumable' | 'material' | 'misc' | 'quest' = 'all';
  private helpOpen = false;
  private trackHidden = (typeof localStorage !== 'undefined' && localStorage.getItem('meadows.trackHidden') === '1');

  constructor() {
    $('#ui').innerHTML = `
      <div id="hud">
        <div class="row"><b id="lvl"></b> <span id="area"></span></div>
        <div class="bar hp"><i></i><span></span></div>
        <div class="bar mp"><i></i><span></span></div>
        <div class="bar xp"><i></i><span></span></div>
        <div id="coins"></div>
        <div id="prod-line"></div>
        <div id="buffs"></div>
      </div>
      <div id="hotbar"></div>
      <div id="toasts"></div>
      <div id="levelup" hidden></div>
      <div id="questup" hidden></div>
      <div id="quest-track" hidden></div>
      <div id="help"></div>
      <div id="dead" hidden>Defeated…</div>
      ${PANELS.map((p) => `<div class="panel" id="p-${p}" hidden></div>`).join('')}
      <div id="console" hidden><div id="console-out"></div><input id="console-in" autocomplete="off" spellcheck="false" placeholder="type help, Enter to run, Esc to close" /></div>`;

    this.paintHelp();
    onBindsChange(() => { this.paintHelp(); this.renderPanels(); });
    Game.events.on('changed', () => this.renderPanels());
    Game.events.on('ask-respec', () => { if ((Game.player.inventory[C.BOOK_ID] ?? 0) > 0) { this.confirmKind = 'respec'; this.sel.confirm = 'no'; this.open('confirm'); } });
    Game.events.on('toast', (m: string, k: string, icon?: string) => this.toast(m, k, icon));
    initStreakBadge();
    Game.events.on('levelup', (lvl: number, pts: number) => this.levelBanner(lvl, pts));
    Game.events.on('quest-rewards', (r: RewardPayload) => this.showRewards(r));
    Game.events.on('chest', () => {
      this.held = null;
      // Welcome to Sunfield: Mara's words about her chest come first, then the chest opens.
      if (Q.wantsTalk(Game.player, 'chest')) {
        const t = Q.talk(Game.player, 'chest');
        if (t) { const fin = t.onFinish; t.onFinish = () => { fin?.(); this.open('storage'); }; this.openTalk(t); return; }
      }
      this.open('storage');
    });
    Game.events.on('area', (n: string) => {
      this.areaName = n;
      this.stack = this.stack.filter((p) => p !== 'shop' && p !== 'dialog' && p !== 'storage');
      this.renderPanels();
      this.toast(`Entered ${n}`, 'info');
    });
    Game.events.on('close-all', () => { this.stack = []; this.rewardsPending = false; this.renderPanels(); });
    Game.events.on('dead', (d: boolean) => ($('#dead').hidden = !d));
    Game.events.on('npc', (id: string, role: string, name: string) => routeNpc(this, id, role, name));
    document.addEventListener('click', (e) => this.onClick(e));
    // v0.5.16: shared list selection (ui/select.ts): hover = tooltip only, click / arrows = sticky selection.
    installListSelect({
      selected: (panel) => this.sel[panel as Panel],
      renderInto: (panel, box, el) => this.renderPreview(panel as Panel, el, box),
      hoverSelect: (panel, el) => { if (panel !== 'journal' && this.sel[panel as Panel] !== el.dataset.key) { this.sel[panel as Panel] = el.dataset.key; this.applySelection(panel as Panel); } },
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.setupBuyInput();
    this.setupDrag();
    this.setupConsole();
    // v0.5.50: the HUD rebuilt its hotbar/tracker/passive strings and ran ~15 querySelectors on every rAF (60-144 Hz) next to Phaser's
    // own frame. Bars, cooldowns and timers read fine at 20 Hz, so repaint at most every 50 ms.
    // v0.5.77: no second rAF loop next to Phaser's; main.ts calls tick() from the game loop (one frame cadence for canvas + DOM).
    Game.events.on('changed', () => { this.hudMarkupDirty = true; });
  }

  private lastTick = 0;
  private lastMarkupAt = 0;
  private hudMarkupDirty = true;
  /** v0.5.77: called once per game step (main.ts). Bars and cooldowns repaint at 20 Hz; the hotbar / tracker / text markup is rebuilt at 4 Hz or when the game says something changed. */
  tick(t: number): void {
    if (t - this.lastTick < 50) return;
    this.lastTick = t;
    this.renderHud(t);
  }

  /** v0.5.26: the top-right help strip, built from the live bindings. */
  private paintHelp(): void {
    // v0.5.27: closed = a small "H help" tag, open = the full list; H toggles it
    if (!this.helpOpen) { $('#help').textContent = 'H help'; return; }
    const b = (a: BindAction) => keyLabel(bindOf(a));
    const atk = [1, 2, 3].map((n) => b(`skill${n}` as BindAction)).join('/');
    const move = classicCombat() ? '↑ jump · ↑↓ climb ladders · ↓+Space drop' : `←→ move · ${b('jump')} jump · ↑↓ climb · ↓+${b('jump')} drop`;
    const fight = classicCombat() ? `${b('attack')} attack` : `${b('attack')} attack (↑ up, air ↓ down-strike; ↑↓ aim spells) · ${b('dash')} dash`;
    $('#help').innerHTML = `${move} · ${fight} · ${atk} attacks · ${b('skill4')}/${b('skill5')} buffs · ${b('skill6')}/${b('skill7')} consumables · E talk · I bag · C hero · K paths · J journal · L objectives · H close help · Esc menu${DEV_CONSOLE ? ' · `' : ''} · v${__APP_VERSION__}`;
  }

  /** The key the Keybindings window is waiting for (Esc cancels). */
  private captureKey(e: KeyboardEvent): void {
    e.preventDefault();
    const action = this.rebinding!;
    if (e.key === 'Escape') { this.rebinding = null; this.renderPanels(); return; }
    if (e.repeat) return;
    const name = keyNameOf(e);
    if (!name) { this.toast(isReserved(e) ? 'That key is used by a menu' : 'Use a letter, a digit, Shift or Space', 'warn'); return; }
    this.rebinding = null;
    setBind(action, name); // onBindsChange repaints
    this.renderPanels();
  }

  // ───────────────────────── keyboard ─────────────────────────
  private onKey(e: KeyboardEvent) {
    if (Game.titleOpen) return; // v0.5.3: the title screen owns the keyboard
    if (e.key === '`' || e.code === 'Backquote') {
      if (DEV_CONSOLE) { e.preventDefault(); this.toggleConsole(); }
      return;
    }
    if (Game.consoleOpen) {
      // the console input handles its own keys; this only runs if it lost focus (e.g. a click on the game)
      if (e.key === 'Escape') { e.preventDefault(); this.toggleConsole(false); }
      else $<HTMLInputElement>('#console-in').focus();
      return;
    }
    const k = e.key;
    const top = this.stack[this.stack.length - 1];
    // v0.5.26: the Keybindings window is waiting for the key to bind
    if (this.rebinding && top === 'keys') { this.captureKey(e); return; }
    if (k === 'Escape') {
      e.preventDefault();
      if (this.held) { this.held = null; this.renderPanels(); return; }
      if (top) this.close(top); else this.open('pause');
      return;
    }
    if (top === 'confirm' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (k === 'y' || k === 'Y') { e.preventDefault(); if (this.confirmKind === 'respec') this.doRespec(); else resetAndReload(); return; } // v0.5.40: Enter acts on the selected button (Cancel first)
      if (k === 'n' || k === 'N') { e.preventDefault(); this.close('confirm'); return; }
    }
    if ((top === 'inventory' || top === 'storage') && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const cur = this.selectedEl(top);
      if (k === 'm' || k === 'M') {
        e.preventDefault();
        if (this.held) this.placeHeld(cur);
        else if (cur?.dataset.item && cur.dataset.idx) { this.held = { c: cur.dataset.c as P.Container, idx: Number(cur.dataset.idx) }; this.renderPanels(); }
        return;
      }
      if (k === 'Enter' && this.held) { e.preventDefault(); this.placeHeld(cur); return; }
      if ((k === 'x' || k === 'X' || k === 'Delete') && top === 'inventory' && cur?.dataset.item && cur.dataset.c === 'bag') { e.preventDefault(); this.requestDrop(cur.dataset.item, cur.dataset.uid); return; }
      if (k === '1' && top === 'storage' && cur?.dataset.item && cur.dataset.idx) { e.preventDefault(); this.transfer(cur, 1); return; }
    }
    // v0.5.40: in a talk, E / Space advance (once the line has typed out); Esc closes
    if (top === 'dialog' && this.dialogTalk && !e.ctrlKey && !e.altKey && !e.metaKey && (k === 'e' || k === 'E' || k === ' ')) { e.preventDefault(); if (!e.repeat) this.advanceTalk(); return; }
    // v0.2.7: E also closes the NPC window it opened (shop, training, exchange, storage, talk).
    if ((k === 'e' || k === 'E') && !e.ctrlKey && !e.altKey && !e.metaKey && top && ['shop', 'skills', 'exchange', 'upgrade', 'storage', 'dialog'].includes(top)) {
      e.preventDefault();
      this.close(top);
      return;
    }
    if (!e.ctrlKey && !e.altKey && !e.metaKey) {
      if ((k === 'h' || k === 'H') && !top && !e.repeat) { this.helpOpen = !this.helpOpen; this.paintHelp(); return; }
      // v0.5.42: a menu hotkey never opens on top of an NPC conversation
      const talking = this.stack.includes('dialog');
      if (talking && 'iIcCkKjJ'.includes(k) && k.length === 1) return;
      if (k === 'i' || k === 'I') { this.menuKey('inventory'); return; }
      if (k === 'c' || k === 'C') { this.menuKey('stats'); return; }
      if (k === 'k' || k === 'K') { this.menuKey('skills'); return; }
      if (k === 'j' || k === 'J') { this.menuKey('journal'); return; }
      if (k === 'l' || k === 'L') {
        e.preventDefault();
        this.trackHidden = !this.trackHidden;
        try { localStorage.setItem('meadows.trackHidden', this.trackHidden ? '1' : '0'); } catch { /* ignore */ }
        this.renderHud();
        return;
      }
    }
    if (!top) return;
    // v0.5.41: the open-book journal: arrows pick a quest, Tab / left / right switch tab, P pins
    if (top === 'journal' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (k === 'p' || k === 'P') { e.preventDefault(); const q = this.sel.journal?.slice(2); if (q) this.pinQuest(q); return; }
      const r = journalKey(k, this.sel.journal);
      if (r.handled) { e.preventDefault(); this.sel.journal = r.sel; this.renderPanels(); return; }
    }
    if (top === 'dialog' && this.dialogTalk && (k === 'Backspace' || k === 'ArrowLeft')) { e.preventDefault(); this.backTalk(); return; }
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[k]) { e.preventDefault(); this.move(top, dirs[k]); return; }
    // v0.5.26: the hotbar keys (as bound) equip the selected skill / consumable
    const hbSlot = e.ctrlKey || e.altKey || e.metaKey ? -1 : (() => { const n = keyNameOf(e); return n ? slotOfKey(n) : -1; })();
    if (top === 'skills' && hbSlot >= 0 && hbSlot < 5) {
      e.preventDefault();
      const cur = this.selectedEl('skills');
      if (cur?.dataset.skill && Sk.known(Game.player, cur.dataset.skill)) {
        const err = Sk.assignBar(Game.player, hbSlot, cur.dataset.skill);
        if (err) this.toast(err, 'warn');
        else { this.toast(`Equipped ${DB.skills[cur.dataset.skill].name} in slot ${slotKey(hbSlot)}`, 'info'); Game.saveSoon(); Game.changed(); }
      } else if (cur?.dataset.skill) this.toast('Train it first', 'warn');
      return;
    }
    if (top === 'inventory' && hbSlot >= 5 && !this.held) {
      e.preventDefault();
      const cur = this.selectedEl('inventory');
      const id = cur?.dataset.item;
      if (id && DB.items[id]?.item_type === 'consumable') {
        Sk.assignBar(Game.player, hbSlot, id);
        this.toast(`Bound ${DB.items[id].name} to ${slotKey(hbSlot)}`, 'info');
        Game.saveSoon(); Game.changed();
      } else if (id) {
        this.toast('Only potions and food can be bound to a consumable key', 'warn');
      }
      return;
    }
    if (k === 'Enter') {
      e.preventDefault();
      if (e.repeat || (top !== 'dialog' && performance.now() < this.enterGuardUntil)) return;
      const cur = this.selectedEl(top);
      if (top === 'inventory' && cur && !this.held) { this.invPrimary(cur); return; }
      this.viaKey = true;
      try { cur?.click(); } finally { this.viaKey = false; }
      return;
    }
    if (k === 'Tab' && top === 'inventory') {
      e.preventDefault();
      const tabs: typeof this.invTab[] = ['all', 'gear', 'consumable', 'material', 'misc'];
      this.invTab = tabs[(tabs.indexOf(this.invTab) + 1) % tabs.length];
      this.sel.inventory = undefined;
      this.renderPanels();
      return;
    }
    if (k === 'Tab' && top === 'shop') { e.preventDefault(); this.shopTab = this.shopTab === 'buy' ? 'sell' : 'buy'; this.sel.shop = this.shopTab === 'sell' ? 'none' : undefined; this.renderPanels(); }
    if (k === 'Tab' && top === 'skills') {
      e.preventDefault();
      const ids = Sk.PATHS.filter((x) => Q.pathRevealed(Game.player, x.id) && !(this.atCalden && x.id === 'magician')).map((x) => x.id as string);
      if (Pa.hunterUnlocked(Game.player) && !this.atCalden) ids.push('hunter'); // v0.5.53: the Hunter tree is the last tab
      if (ids.length < 2) return;
      this.pathTab = ids[(ids.indexOf(this.pathTab) + 1) % ids.length];
      this.sel.skills = undefined;
      this.renderPanels();
      return;
    }
  }

  private navEls(panel: Panel): HTMLElement[] {
    return [...$(`#p-${panel}`).querySelectorAll<HTMLElement>('[data-nav]')];
  }
  private selectedEl(panel: Panel): HTMLElement | null {
    const els = this.navEls(panel);
    if (this.sel[panel] === 'none') return null; // v0.5.45 / v0.5.53: nothing selected until the player picks (also after a second click)
    // Default to the first tile (not the tab row) so Enter acts on an item right away.
    return els.find((el) => el.dataset.key === this.sel[panel]) ?? els.find((el) => el.dataset.dlg === 'next') ?? els.find((el) => el.classList.contains('pnode')) ?? els.find((el) => el.classList.contains('tile') && !!el.dataset.item && el.dataset.mode !== 'equipped') ?? els.find((el) => el.classList.contains('tile') && el.dataset.mode !== 'equipped') ?? els.find((el) => el.classList.contains('tile')) ?? els[0] ?? null;
  }

  /** Spatial navigation: nearest element in the arrow's direction; wraps in DOM order for ←/→. */
  private move(panel: Panel, [dx, dy]: [number, number]) {
    const els = this.navEls(panel);
    const cur = this.selectedEl(panel);
    if (!cur && panel === 'shop') { const first = els.find((el) => el.classList.contains('tile') && !!el.dataset.item); if (first) { this.sel.shop = first.dataset.key; this.applySelection('shop'); } return; }
    if (!cur || !els.length) return;
    const c = cur.getBoundingClientRect();
    const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of els) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2, ey = r.top + r.height / 2;
      const primary = dx ? (ex - cx) * dx : (ey - cy) * dy;
      const cross = dx ? Math.abs(ey - cy) : Math.abs(ex - cx);
      if (primary <= 4) continue;
      if (dx && cross > Math.max(c.height, r.height) * 0.6) continue; // same row for ←/→
      const score = primary + cross * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (!best && dx) best = els[(els.indexOf(cur) + dx + els.length) % els.length]; // wrap to next/prev row
    if (best) { this.sel[panel] = best.dataset.key; this.applySelection(panel); }
  }

  private applySelection(panel: Panel) {
    const els = this.navEls(panel);
    const cur = this.selectedEl(panel);
    if (!cur && this.sel[panel] === 'none') { for (const el of els) el.classList.remove('sel'); const pv = document.querySelector<HTMLElement>(`#${panel === 'inventory' ? 'inv' : panel}-preview`); if (pv) pv.innerHTML = '<p class="muted">Select an item.</p>'; return; }
    for (const el of els) {
      el.classList.toggle('sel', el === cur);
      el.classList.toggle('held', !!this.held && el.dataset.c === this.held.c && Number(el.dataset.idx) === this.held.idx && !!el.dataset.item);
    }
    cur?.scrollIntoView({ block: 'nearest' });
    if (panel === 'shop' && cur?.dataset.tab && cur.dataset.tab !== this.shopTab) {
      this.shopTab = cur.dataset.tab as 'buy' | 'sell'; // ←/→ on the tab row switches tabs
      this.renderPanels();
      return;
    }
    if (cur && (panel === 'shop' || panel === 'inventory' || panel === 'storage' || panel === 'skills' || panel === 'exchange' || panel === 'upgrade')) this.renderPreview(panel, cur);
  }

  // ───────────────────────── HUD ─────────────────────────
  private renderHud(t = -1) {
    const p = Game.player;
    if (!p) return;
    // v0.5.77: t < 0 = an explicit repaint (key, reward), which always rebuilds the markup
    const markup = t < 0 || this.hudMarkupDirty || t - this.lastMarkupAt >= 250;
    if (markup && t >= 0) { this.lastMarkupAt = t; this.hudMarkupDirty = false; }
    const set = (sel: string, cur: number, max: number, label: string) => {
      // v0.5.21d: per-bar cache of label + fill permille, so the DOM is only written when something changed
      const frac = Math.max(0, Math.min(1, cur / max));
      const key = `${Math.round(frac * 1000)}|${label}`;
      if (this.hudCache.bars[sel] === key) return;
      this.hudCache.bars[sel] = key;
      const el = $(sel);
      const fill = el.firstElementChild as HTMLElement;
      fill.style.width = `${frac * 100}%`;
      fill.style.visibility = frac > 0 ? '' : 'hidden'; // v0.4.6: the skinned fill has a 16 px minimum (rounded ends)
      (el.lastElementChild as HTMLElement).textContent = label;
    };
    const mh = P.maxHp(p), mm = P.maxMp(p), nx = xpToNext(p.level);
    set('#hud .hp', p.hp, mh, `HP ${Math.ceil(Math.max(0, p.hp))} / ${mh}${Game.regenActive ? '  ✚ regen' : ''}`);
    paintWard($('#hud .hp'), p.hp, mh); // #232: Mana Shield as a blue chunk after the HP fill
    // v0.5.60: class toggle only when the flag flips (it was a DOM write + style invalidation every 50 ms)
    if (this.hudCache.regen !== Game.regenActive) { this.hudCache.regen = Game.regenActive; $('#hud .hp').classList.toggle('regen', Game.regenActive); }
    set('#hud .mp', p.mp, mm, `MP ${Math.floor(p.mp)} / ${mm}`);
    set('#hud .xp', p.xp, nx, `XP ${p.xp} / ${nx} (${((p.xp / nx) * 100).toFixed(1)}%)`);
    // v0.5.10: unspent points get their own gold pill with the key hint
    // v0.5.15: bigger pulsing badge; names the key so a new player can find the stat screen
    if (p.pendingReward && !this.rewards && !Game.titleOpen && !this.stack.length) { this.rewards = p.pendingReward; this.rewardsPending = true; this.open('rewards'); } // v0.5.19: card survives a reload
    else if (!p.welcomed && !Game.titleOpen && !this.stack.length) this.open('welcome');
    // v0.5.21a: this runs every frame, so DOM is only written when the value changed (no innerHTML churn, no reflow)
    const c = this.hudCache;
    const lvlHtml = `Lv ${p.level} Hero${p.unspent ? ` <span class="pts">▲ ${p.unspent} point${p.unspent > 1 ? 's' : ''} · press C</span>` : ''}${p.cheated ? ' ⚑' : ''}`;
    if (c.lvl !== lvlHtml) { c.lvl = lvlHtml; $('#lvl').innerHTML = lvlHtml; $('#lvl').title = p.cheated ? 'Test console used on this save' : ''; }
    if (c.area !== this.areaName) { c.area = this.areaName; $('#area').textContent = this.areaName; }
    const coinsHtml = `${C.walletHtml(p, iconUrl, true)}${p.cheats.god ? ' · <b>GOD</b>' : ''}`;
    if (c.coins !== coinsHtml) { c.coins = coinsHtml; $('#coins').innerHTML = coinsHtml; }

    const now = Date.now();
    const buffs: string[] = [];
    for (const [id, until] of Object.entries(Game.buffs)) {
      if (until > now) buffs.push(`${DB.skills[id]?.name ?? DB.items[id]?.name ?? id} ${Math.ceil((until - now) / 1000)}s`);
    }
    const buffTxt = buffs.join(' · ');
    if (c.buffs !== buffTxt) { c.buffs = buffTxt; $('#buffs').textContent = buffTxt; }
    const track = (c.track ??= $('#quest-track'));
    if (track && markup) {
      // v0.3.1: count lines, ready quests and farm entries (panels/tracker.ts). Repaint only on change so ✕ clicks land.
      const html = this.trackHidden || this.stack.includes('dialog') ? '' : trackerHtml(p); // v0.5.40: hidden during dialogue
      if (track.hidden !== !html) track.hidden = !html;
      // v0.5.27: the help moved bottom-left, so the tracker sits at the top right (CSS)
      if (html && track.dataset.last !== html) { track.innerHTML = html; track.dataset.last = html; }
    }
    const wall = Date.now();
    if (wall - this.lastSettleAt > 4000) {
      this.lastSettleAt = wall;
      Pa.settle(p);
    }
    if (p.passiveReport) {
      const msg = p.passiveReport;
      p.passiveReport = undefined;
      this.toast(msg, 'rare');
    }
    // v0.5.65: training is instant, so the HUD line has no training clock any more
    const prodHtml = '';
    if (c.prod !== prodHtml) { c.prod = prodHtml; const line = $('#prod-line'); if (line) line.innerHTML = prodHtml; }

    const cd = (id: string) => Math.max(0, (Game.cooldowns[id] ?? 0) - now);
    // v0.2.7: grouped slots (attacks, buffs, consumables; v0.5.26 keys from Keybinds). Icon boxed and centred, one-line names.
    // v0.5.21a: the markup carries no cooldown overlay; cooldown fractions are collected in slot order and applied to the live <em>s
    const cds: number[] = [];
    const slot = (key: string, name: string, sub: string, cdMs: number, total: number, icon = '', bslot = -1) => {
      cds.push(cdMs > 0 ? Math.min(100, (cdMs / total) * 100) : 0);
      if (!markup) return ''; // v0.5.77: cooldowns only between markup rebuilds
      return `<div class="slot${name ? '' : ' empty'}"${bslot >= 0 ? ` data-bslot="${bslot}"` : ''}><kbd>${key}</kbd><div class="s-ico">${icon ? `<img src="${icon}" alt="">` : ''}</div><div class="s-name">${esc(name || '—')}</div><small class="s-sub">${esc(sub)}</small></div>`;
    };
    const bar = Sk.barOf(p);
    const barSlot = (i: number) => {
      const key = slotKey(i);
      const id = bar[i];
      if (!id) return slot(key, '', 'empty', 0, 1, '', i);
      if (Sk.isHotbarSkill(id)) {
        const sk = DB.skills[id];
        const r = Sk.rankOf(p, id);
        // v0.5.84: the ring uses the real cooldown (two-hander, Light Footed); a skill whose attribute gate is unmet says so
        const gate = Sk.gateOk(p, id) ? null : Sk.skillGate(sk);
        return slot(key, sk.name, gate ? `needs ${gate.stat ? `${gate.value} ${gate.stat}` : `Lv ${gate.level}`}` : `r${r} · ${sk.mp_cost} MP`, cd(id), Sk.cooldownFor(p, id), skillIconUrl(id), i); // v0.5.53: every slot takes a drop
      }
      if (Sk.isHotbarItem(id)) {
        const it = DB.items[id];
        const n = p.inventory[id] ?? 0;
        return slot(key, it.name, n ? `×${n}` : 'none', cd('potion'), ASSUME.potionCooldownMs ?? 1000, iconUrl(id), i);
      }
      return slot(key, '', 'empty', 0, 1);
    };
    const grp = (label: string, idx: number[]) => `<div class="hb-group"><div class="hb-label">${label}</div><div class="hb-slots">${idx.map(barSlot).join('')}</div></div>`;
    const html =
      `<div class="hb-group"><div class="hb-label">Basic</div><div class="hb-slots">${slot(keyLabel(bindOf('attack')), 'Attack', 'hold', 0, 1)}</div></div>` +
      grp('Attacks', GROUP_SLOTS.attack) + grp('Buffs', GROUP_SLOTS.buff) + grp('Consumables', GROUP_SLOTS.potion);
    const hb = $('#hotbar');
    if (markup && hb.dataset.last !== html) { hb.innerHTML = html; hb.dataset.last = html; c.cds = ''; c.slots = undefined; }
    const cdKey = cds.map((v) => Math.round(v)).join(',');
    if (c.cds !== cdKey) {
      c.cds = cdKey;
      // v0.5.60: slot elements cached per markup (no querySelectorAll per cooldown tick); height written only when the rounded % changed
      const els = (c.slots ??= [...hb.querySelectorAll<HTMLElement>('.slot')].map((el) => ({ el, em: null as HTMLElement | null, pct: 0 })));
      els.forEach((sl, i) => {
        const pct = Math.round(cds[i] ?? 0);
        if (pct > 0) {
          if (!sl.em) { sl.em = document.createElement('em'); sl.el.appendChild(sl.em); sl.pct = -1; }
          if (sl.pct !== pct) { sl.pct = pct; sl.em.style.clipPath = `inset(${100 - cds[i]}% 0 0 0)`; } // v0.5.77: clip, not height (no layout)
        } else if (sl.em) { sl.em.remove(); sl.em = null; sl.pct = 0; }
      });
    }
  }
  /** v0.5.21a: last values written to the HUD DOM */
  private hudCache: { lvl?: string; area?: string; coins?: string; buffs?: string; prod?: string; layout?: string; cds?: string; regen?: boolean; track?: HTMLElement; slots?: { el: HTMLElement; em: HTMLElement | null; pct: number }[]; bars: Record<string, string> } = { bars: {} };

  /** v0.2.9: every quest completion plays the banner and sound first, then the rewards screen. */
  private showRewards(r: RewardPayload) {
    const open = () => { Game.player.pendingReward = r; Game.saveSoon(); this.rewards = r; this.sel.rewards = undefined; if (this.stack.includes('shop')) this.rewardsHeld = true; else this.open('rewards'); };
    this.rewardsPending = true;
    if (r.final) { this.questBanner(r.name); window.setTimeout(open, 1100); } else open();
  }

  private questBanner(name: string) {
    const el = $('#questup');
    if (!el) return;
    el.innerHTML = `<div class="burst"></div><div class="lv-title quest">QUEST COMPLETE</div><div class="lv-sub">${esc(name)}</div>`;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout((this as unknown as { qT?: number }).qT);
    (this as unknown as { qT?: number }).qT = window.setTimeout(() => { el.hidden = true; el.classList.remove('show'); }, 2800);
  }

  /** v0.5.41: pin / unpin a quest (journal button, row icon, P). */
  private pinQuest(line: string) {
    const r = pinLine(line);
    if (r === 'full') this.toast('Tracker is full (3). Unpin one first.', 'warn');
    else this.toast(r === 'pinned' ? 'Pinned to tracker' : 'Unpinned', 'info');
    Game.saveSoon();
    this.renderPanels();
  }

  /** Show the objectives tracker (what L toggles). */
  private showTracker() {
    this.trackHidden = false;
    try { localStorage.setItem('meadows.trackHidden', '0'); } catch { /* ignore */ }
    this.renderHud();
    const el = document.getElementById('quest-track');
    if (el) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
  }

  private toast(msg: string, kind: string, icon?: string) {
    // v0.5.10: a repeated info/warn message (e.g. "Empty slot…") replaces its earlier toast instead of stacking
    if (kind === 'info' || kind === 'warn') for (const old of [...$('#toasts').children] as HTMLElement[]) if (old.dataset.msg === msg) old.remove();
    const el = document.createElement('div');
    el.dataset.msg = msg;
    el.className = `toast ${kind}`;
    el.innerHTML = `${icon && iconUrl(icon) ? `<img src="${iconUrl(icon)}" alt="">` : `<i class="dot"></i>`}<span>${esc(msg)}</span>`;
    $('#toasts').prepend(el);
    setTimeout(() => el.classList.add('fade'), 3200);
    setTimeout(() => el.remove(), 3900);
    const all = $('#toasts').children;
    while (all.length > 6) all[all.length - 1].remove();
  }

  /** Centered, non-blocking level-up announcement (CSS burst + glow). */
  private levelBanner(level: number, pts: number) {
    const el = $('#levelup');
    el.innerHTML = `<div class="burst"></div><div class="lv-title">LEVEL UP!</div><div class="lv-sub">Level ${level} · +${pts} ability points <kbd>C</kbd></div>`;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth; // restart the animation
    el.classList.add('show');
    clearTimeout((this as unknown as { lvT?: number }).lvT);
    (this as unknown as { lvT?: number }).lvT = window.setTimeout(() => { el.hidden = true; el.classList.remove('show'); }, 2600);
  }

  // ───────────────────────── bag / storage moves ─────────────────────────
  /** v0.5.45: drop the dragged bag item on a consumable quick slot. */
  private bindHeld(slot: number) {
    const h = this.held;
    this.held = null;
    const ref = h ? Game.player.bagSlots[h.idx] : null;
    const id = ref ? (Game.player.gearItems[ref]?.itemId ?? ref) : null;
    if (id && DB.items[id]?.item_type === 'consumable') {
      const err = Sk.assignBar(Game.player, slot, id);
      if (err) this.toast(err, 'warn'); else { this.toast(`Bound ${DB.items[id].name} to ${slotKey(slot)}`, 'info'); Game.saveSoon(); }
    } else this.toast('Only potions and food go on a quick slot', 'warn');
    Game.changed(); this.renderPanels();
  }
  private placeHeld(target: HTMLElement | null) {
    const h = this.held;
    this.held = null;
    if (h && h.c === 'bag' && target?.dataset.item === P.HB_ID) { // v0.5.73: drop a material on the Hunting Bag tile
      const ref = Game.player.bagSlots[h.idx];
      if (ref && ref !== P.HB_ID && !Game.player.gearItems[ref]) this.hbTransfer(ref, true); else this.toast('Materials only', 'warn');
      return;
    }
    if (h && target?.dataset.idx !== undefined && target.dataset.c && target.dataset.c !== 'hb') {
      const moved = P.moveSlot(Game.player, h.c, h.idx, target.dataset.c as P.Container, Number(target.dataset.idx));
      if (!moved && h.c !== target.dataset.c && target.dataset.c === 'bag') this.toast(`Inventory full (${P.bagUsed(Game.player)}/${P.BAG_CAP})`, 'warn');
      if (h.c !== target.dataset.c && moved) Q.onAction(Game.player, target.dataset.c === 'storage' ? 'chest_put' : 'chest_take');
      Game.saveSoon();
      const panel = this.stack[this.stack.length - 1];
      if (panel) this.keepSel(panel, target.dataset.c as P.Container, Number(target.dataset.idx));
    }
    Game.changed();
  }

  /** Storage window: move a stack (or `qty`) to the other side. */
  private transfer(el: HTMLElement, qty?: number) {
    const from = el.dataset.c as P.Container;
    const to: P.Container = from === 'bag' ? 'storage' : 'bag';
    if (!P.moveSlot(Game.player, from, Number(el.dataset.idx), to, -1, qty)) { this.toast(to === 'bag' ? `Inventory full (${P.bagUsed(Game.player)}/${P.BAG_CAP})` : 'Storage is full', 'warn'); return; }
    if (from !== to) Q.onAction(Game.player, to === 'storage' ? 'chest_put' : 'chest_take');
    Game.saveSoon();
    this.keepSel('storage', from, Number(el.dataset.idx));
    Game.changed();
  }

  /** Keep the highlight on the same slot after its contents changed. */
  private keepSel(panel: Panel, c: P.Container, idx: number) {
    const id = P.layout(Game.player, c)[idx];
    this.sel[panel] = id ? `${c === 'bag' ? 'inv' : 'st'}:${id}` : `${c}-slot:${idx}`;
  }

  private isValuable(id: string) {
    const it = DB.items[id];
    return it.item_type === 'gear' || it.item_type === 'currency' || (it.sell_price ?? 0) >= 20;
  }

  /** Drop to the ground; confirm first for stacks, valuables, and every gear instance. */
  /** v0.5.59: the Book is consumed only here, after the player confirmed. */
  private doRespec() {
    const p = Game.player;
    this.close('confirm');
    if (!P.removeItem(p, C.BOOK_ID)) return;
    const n = C.respec(p);
    playSfx('add_attribute');
    this.toast(n ? `Attributes reset: ${n} point${n > 1 ? 's' : ''} refunded` : 'Book used. No points were spent', 'loot', C.BOOK_ID);
    Game.saveSoon();
  }

  private requestDrop(id: string, uid?: string) {
    if (!Game.scene || Game.dead) return;
    if (isQuestItem(Game.player, id)) { this.toast('Quest item: keep it', 'warn'); return; } // v0.5.54
    if (id === P.HB_ID) { this.toast('Cannot drop the Hunting Bag', 'warn'); return; } // v0.5.73
    if (uid && Game.player.gearItems[uid]) {
      this.dropItem = id; this.dropUid = uid; this.sel.drop = 'dropall'; this.open('drop'); return;
    }
    const n = Game.player.inventory[id] ?? 0;
    if (n <= 0) return;
    this.dropUid = null;
    if (n > 1 || this.isValuable(id)) { this.dropItem = id; this.sel.drop = n > 1 ? 'drop1' : 'dropall'; this.open('drop'); return; }
    this.doDrop(id, 1);
  }
  private doDrop(id: string, qty: number, uid?: string | null) {
    if (id === P.HB_ID) return; // v0.5.73
    if (isQuestItem(Game.player, id)) return; // v0.5.54: also guards the confirm window and hotbar paths
    const g = uid ? Game.player.gearItems[uid] : undefined;
    const label = g ? displayName(g) : `${DB.items[id].name} ×${qty}`;
    if (Game.scene?.dropFromBag(id, qty, uid ?? undefined)) this.toast(`Dropped ${label}`, 'info', id);
  }

  private setupDrag() {
    document.addEventListener('dragstart', () => document.body.classList.add('dragging')); // v0.5.53: the hover tooltip stays off the hotbar while dragging
    document.addEventListener('dragstart', (e) => {
      // v0.5.53: a trained skill node drags onto a hotbar slot, like a consumable
      const node = (e.target as HTMLElement).closest<HTMLElement>('.pnode[data-skill][data-mode="skill"]');
      if (node) { this.dragSkill = node.dataset.skill ?? null; e.dataTransfer?.setData('text/plain', this.dragSkill ?? ''); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; return; }
      const t = (e.target as HTMLElement).closest('.tile') as HTMLElement | null;
      if (t?.dataset.hbid) { this.heldHb = t.dataset.hbid; e.dataTransfer?.setData('text/plain', t.dataset.hbid); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; return; } // v0.5.73
      if (!t?.dataset.item || t.dataset.idx === undefined) { e.preventDefault(); return; }
      this.held = { c: t.dataset.c as P.Container, idx: Number(t.dataset.idx) };
      e.dataTransfer?.setData('text/plain', t.dataset.item);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      t.classList.add('held');
    });
    document.addEventListener('dragover', (e) => { if (this.held || this.dragSkill || this.heldHb) e.preventDefault(); });
    document.addEventListener('drop', (e) => {
      if (this.dragSkill) {
        const id = this.dragSkill; this.dragSkill = null; e.preventDefault();
        const slot = (e.target as HTMLElement).closest<HTMLElement>('[data-bslot]');
        if (slot) {
          const err = Sk.assignBar(Game.player, Number(slot.dataset.bslot), id);
          if (err) this.toast(err, 'warn'); else { this.toast(`Bound ${DB.skills[id].name} to ${slotKey(Number(slot.dataset.bslot))}`, 'info'); Game.saveSoon(); }
          Game.changed(); this.renderPanels();
        }
        return;
      }
      if (this.heldHb) { // v0.5.73: dragged out of the Hunting Bag: any bag tile or the bag grid takes it
        const id = this.heldHb; this.heldHb = null; e.preventDefault();
        if ((e.target as HTMLElement).closest('.grid.bag')) this.hbTransfer(id, false);
        this.renderPanels(); return;
      }
      if (!this.held) return;
      e.preventDefault();
      if (this.held.c === 'bag' && (e.target as HTMLElement).closest('.hbpop')) { // v0.5.73: bag material dropped on the popover
        const ref = Game.player.bagSlots[this.held.idx]; this.held = null;
        if (ref && !Game.player.gearItems[ref]) this.hbTransfer(ref, true); else this.toast('Materials only', 'warn');
        this.renderPanels(); return;
      }
      const t = (e.target as HTMLElement).closest('.tile') as HTMLElement | null;
      const inPanel = (e.target as HTMLElement).closest('.panel');
      const qs = (e.target as HTMLElement).closest<HTMLElement>('[data-bslot]'); // v0.5.45: drag a consumable onto a quick slot
      if (qs && this.held.c === 'bag') { this.bindHeld(Number(qs.dataset.bslot)); return; }
      if (t?.dataset.idx !== undefined && t.dataset.c) this.placeHeld(t);
      else if (!inPanel && this.held.c === 'bag') {
        const ref = Game.player.bagSlots[this.held.idx];
        this.held = null;
        if (ref) {
          const g = Game.player.gearItems[ref];
          this.requestDrop(g ? g.itemId : ref, g?.uid);
        }
        this.renderPanels();
      } else { this.held = null; this.renderPanels(); }
    });
    document.addEventListener('dragend', () => { document.body.classList.remove('dragging'); this.dragSkill = null; this.heldHb = null; if (this.held) { this.held = null; this.renderPanels(); } });
  }

  // ───────────────────────── windows ─────────────────────────
  open(p: Panel) {
    if (!this.stack.includes(p) && (p === 'inventory' || p === 'storage' || p === 'shop')) this.sel[p] = undefined; // reopen at the first item
    if (this.sel[p] === 'none') this.sel[p] = undefined; // v0.5.53: a deselect does not outlive the window
    // v0.5.3: tutorial steps pre-select what they ask for: the Strawberry in Mara's shop, the Strawberry in the bag for Q
    const act = Q.introAction(Game.player);
    if (p === 'shop' && act === 'buy_strawberry' && !this.stack.includes(p)) this.sel.shop = 'buy:strawberry';
    if (p === 'shop' && !this.stack.includes(p) && !this.sel.shop) { // v0.5.35: open with the first item selected so the detail pane is never empty
      this.shopTab = 'buy';
      const first = DB.shop.find((s) => s.role === 'sell' && DB.items[s.item_id] && (s.vendor ?? 'mara') === this.shopVendor);
      if (first) this.sel.shop = `buy:${first.item_id}`;
    }
    if (p === 'inventory' && act === 'eat_berry_q' && !this.stack.includes(p) && (Game.player.inventory.strawberry ?? 0) > 0) { this.invTab = 'all'; this.sel.inventory = 'inv:strawberry'; }
    if (p === 'skills' && this.rewardsPending && !this.afterRewardsOpen) return; // v0.5.3: wait for Continue on the Quest Complete card
    if (p === 'shop' && this.rewards) { this.rewardsHeld = true; this.stack = this.stack.filter((x) => x !== 'rewards'); }
    if (p === 'shop') this.enterGuardUntil = performance.now() + 350;
    if (!this.stack.includes(p)) playSfx('ui_open');
    this.stack = this.stack.filter((x) => x !== p);
    this.stack.push(p);
    this.renderPanels();
  }
  /** v0.5.45: the stack slider's item and chosen quantity. */
  private sellFor = ''; private sellQty = 1;
  private buyFor = ''; private buyQty = 1;
  /** v0.5.13: true while the Paths window was opened by talking to Calden (shows the Gear Upgrade button). */
  atCalden = false;
  /** `upgradeVendor` names who is at the gear bench. */
  upgradeVendor: 'Calden' | 'Wren' | 'Torin' = 'Calden';
  private close(p: Panel) {
    if (p === 'inventory') this.hbOpen = false;
    if (p === 'skills') this.atCalden = false;
    if (p === 'welcome' && !Game.player.welcomed) { Game.player.welcomed = true; Game.saveSoon(); } // v0.5.15
    if (p === 'dialog') { this.tw.stop(); this.dialogTalk = null; this.dlgMode = 'info'; this.enterGuardUntil = performance.now() + 350; }
    if (p === 'skills') this.highlightSkill = null;
    if (p === 'rewards') { const r = this.rewards; this.rewards = null; Game.player.pendingReward = null; Game.saveSoon(); this.rewardsPending = false; if (r) this.afterRewards(r); }
    if (this.stack.includes(p)) playSfx('ui_close');
    this.stack = this.stack.filter((x) => x !== p);
    if (p === 'shop' && this.rewardsHeld && this.rewards) { this.rewardsHeld = false; this.stack.push('rewards'); }
    this.renderPanels(); }
  /** v0.3.1: after Path of the Warrior / Magician, open that Path's tree once with its first skill pulsing. */
  private afterRewards(r: RewardPayload): void {
    const first: Record<string, [string, string]> = { ql_warrior: ['warrior', 'power_strike'], ql_magician: ['magician', 'magic_bolt'] };
    const hit = r.final && r.line ? first[r.line] : undefined;
    const p = Game.player;
    if (!hit || p.questFlags[`tree_shown_${hit[0]}`]) return;
    p.questFlags[`tree_shown_${hit[0]}`] = true;
    this.pathTab = hit[0];
    this.highlightSkill = hit[1];
    this.sel.skills = `sk:${hit[1]}`;
    setTimeout(() => { this.afterRewardsOpen = true; this.open('skills'); this.afterRewardsOpen = false; }, 0);
  }
  /** v0.5.42: a menu-bar tab click (or a hotkey while another menu is open): swap the open menu window for the chosen one. */
  switchMenu(to: MenuPanel): void {
    for (const m of ['stats', 'inventory', 'skills', 'journal', 'pause'] as const) if (m !== to && this.stack.includes(m)) { this.stack = this.stack.filter((x) => x !== m); if (m === 'skills') this.atCalden = false; }
    this.open(to);
  }
  /** The menu window on top, if any (for the shared tab bar). */
  openMenu(): MenuPanel | undefined { return [...this.stack].reverse().find((x): x is MenuPanel => isMenuPanel(x)); }
  /** v0.5.42: a menu hotkey closes its own window, swaps from another menu, or opens fresh. */
  private menuKey(p: MenuPanel): void {
    if (this.stack.includes(p)) { this.close(p); return; }
    if (this.openMenu() && this.stack[this.stack.length - 1] === this.openMenu()) this.switchMenu(p); else this.open(p);
  }

  /** Open a multi-page talk. Enter, E, Space or click advances once the line has typed out; the last page runs onFinish (after the Offer card, for a quest offer). Esc closes without finishing. */
  openTalk(talk: Q.TalkResult | null): void {
    if (!talk || !talk.pages.length) return;
    this.dialogTalk = talk;
    this.dialogPage = 0;
    this.dlgMode = 'talk';
    this.dlgNpc = talk.npc ?? this.dlgNpc;
    this.seen = new Set();
    talk.onPage?.(0);
    this.sel.dialog = undefined;
    this.beginPage();
    this.open('dialog');
  }

  /** v0.5.40: NPC choice list (ready turn-ins first, then quests, chat, then the service). */
  openChoices(npc: string, opts: { label: string; sub?: string; primary?: boolean; run: () => void }[]): void {
    this.dialogTalk = null;
    this.dlgMode = 'menu';
    this.dlgNpc = npc;
    this.dlgMenu = opts;
    this.sel.dialog = undefined;
    this.open('dialog');
  }

  private pageLine() {
    const talk = this.dialogTalk!;
    const i = Math.min(this.dialogPage, talk.pages.length - 1);
    return parseLine(talk.pages[i] ?? '', talk.npc);
  }

  /** Start the typewriter for the current page (pages read before show at once, so Back never re-types). */
  private beginPage(): void {
    const line = this.pageLine();
    const i = this.dialogPage;
    if (this.seen.has(i)) { this.tw.stop(); this.tw.done = true; this.paintTalk(); return; }
    this.tw.start(line.text, line.npc, (n) => {
      const el = document.querySelector('#p-dialog .dlg-line');
      if (el) el.textContent = line.text.slice(0, n);
    }, () => { this.seen.add(i); document.getElementById('p-dialog')?.classList.remove('typing'); });
    this.paintTalk();
  }

  private paintTalk(): void {
    const talk = this.dialogTalk;
    if (!talk) { this.dialogHtml = ''; return; }
    const n = talk.pages.length;
    const i = Math.min(this.dialogPage, n - 1);
    const last = i >= n - 1;
    const line = this.pageLine();
    const shown = this.tw.done ? line.text : line.text.slice(0, this.tw.n);
    const who = line.npc && line.npc !== talk.npc ? (DB.npcs?.[line.npc]?.name ?? talk.speaker) : talk.speaker;
    this.dialogHtml = `<div class="dlg-wide">${speakerHtml(line.npc, who, line.expr)}
      <div class="dlg-main"><p class="dlg-line">${esc(shown)}</p>
      <div class="dlg-foot">${n > 1 ? `<span class="dlg-pager${last ? ' last' : ''}">${i + 1} / ${n}</span>` : '<span></span>'}
      <span class="btns">${i > 0 ? '<button data-nav data-key="back" data-dlg="back" class="secondary">Back</button>' : ''}<button data-nav data-key="ok" data-dlg="next" class="primary">${last ? (talk.offer ? 'Continue' : 'OK') : 'Continue'}</button></span></div></div></div>`;
  }

  /** The Quest Offer card after the last page: Accept starts / advances the quest, Not now leaves it untouched. */
  private paintCard(): void {
    const talk = this.dialogTalk;
    if (!talk?.line) return;
    this.dlgMode = 'card';
    this.sel.dialog = 'accept'; // Enter accepts, as the footer says
    this.dialogHtml = `<div class="dlg-wide">${speakerHtml(talk.npc, talk.speaker, 'happy')}
      <div class="dlg-main card">${offerHtml(Q.offerCard(Game.player, talk.line))}
      <div class="dlg-foot"><span></span><span class="btns"><button data-nav data-key="notnow" data-dlg="notnow" class="secondary">Not now</button><button data-nav data-key="accept" data-dlg="accept" class="primary">Accept</button></span></div></div></div>`;
    this.renderPanels();
  }

  /** Previous page. Going back never repeats or undoes a quest step: the step only advances on the last page. */
  private backTalk(): void {
    if (!this.dialogTalk) return;
    if (this.dlgMode === 'card') { this.dlgMode = 'talk'; this.sel.dialog = 'ok'; this.beginPage(); this.renderPanels(); return; }
    if (this.dialogPage <= 0 || !this.tw.done) return;
    this.dialogPage -= 1;
    this.sel.dialog = 'ok';
    this.beginPage();
    this.renderPanels();
  }

  private advanceTalk(): void {
    const talk = this.dialogTalk;
    if (!talk) { this.close('dialog'); return; }
    if (this.dlgMode !== 'talk' || !this.tw.done) return; // v0.5.40: no skipping mid-line
    if (this.dialogPage < talk.pages.length - 1) {
      this.dialogPage += 1;
      talk.onPage?.(this.dialogPage);
      this.beginPage();
      this.renderPanels();
      return;
    }
    if (talk.offer && talk.line) { this.paintCard(); return; }
    this.finishTalk();
  }

  private finishTalk(accept = true): void {
    const talk = this.dialogTalk;
    this.dialogTalk = null;
    this.close('dialog');
    if (accept) talk?.onFinish?.();
  }

  private renderPanels() {
    const p = Game.player;
    if (!p) return;
    Game.menuOpen = this.stack.length > 0;
    Game.talking = this.stack.includes('dialog');
    Game.storageOpen = this.stack.includes('storage');
    $('#ui').classList.toggle('dimmed', this.stack.some((x) => x !== 'dialog')); // v0.5.53: soft veil behind windows
    const top = this.stack[this.stack.length - 1];
    for (const name of PANELS) {
      const el = $(`#p-${name}`);
      el.hidden = !this.stack.includes(name);
      el.classList.toggle('top', name === top);
    }
    document.getElementById('quest-track')?.classList.toggle('beside-inv', this.stack.includes('inventory'));
    if (this.stack.includes('inventory')) this.renderInventory();
    if (this.stack.includes('stats')) this.renderStats();
    if (this.stack.includes('shop')) this.renderShop();
    if (this.stack.includes('skills')) renderSkills(this);
    if (this.stack.includes('journal')) this.sel.journal = renderJournal(this.sel.journal);
    if (this.stack.includes('exchange')) this.renderExchange();
    if (this.stack.includes('upgrade')) renderUpgrade(this.upgradeVendor);
    if (this.stack.includes('storage')) this.renderStorage();
    if (this.stack.includes('drop') && this.dropItem) {
      const id = this.dropItem;
      const piece = this.dropUid ? p.gearItems[this.dropUid] : undefined;
      const n = piece ? 1 : (p.inventory[id] ?? 0);
      if (n <= 0) this.stack = this.stack.filter((x) => x !== 'drop');
      else {
        const name = piece ? displayName(piece) : DB.items[id].name;
        $('#p-drop').innerHTML = `<h3>Drop ${esc(name)}?</h3><p>${piece ? 'This unique piece keeps its rolled stats on the ground.' : `You have ${n}.`} It lands in front of you and disappears after ${Math.round(ASSUME.dropLifetimeMs / 60000)} min if nobody picks it up.</p>
        <div class="btns">${!piece && n > 1 ? '<button data-nav data-key="drop1" data-act="drop1">Drop 1</button>' : ''}<button data-nav data-key="dropall" data-act="dropall" class="danger">Drop ${!piece && n > 1 ? `all ×${n}` : ''}</button><button data-nav data-key="no" data-close="drop">Cancel</button></div>`;
      }
    }
    if (this.stack.includes('dialog')) {
      const el = $('#p-dialog');
      el.classList.toggle('typing', this.dlgMode === 'talk' && !this.tw.done);
      el.classList.toggle('wide', true);
      if (this.dialogTalk) el.innerHTML = this.dialogHtml;
      else if (this.dlgMode === 'menu') {
        const nm = DB.npcs?.[this.dlgNpc ?? '']?.name ?? '';
        el.innerHTML = `<div class="dlg-wide">${speakerHtml(this.dlgNpc, nm, 'neutral')}<div class="dlg-main"><div class="dlg-ask">What would you like?</div>
          <div class="dlg-opts">${this.dlgMenu.map((o, i) => `<button data-nav data-key="opt:${i}" data-dlg="opt" data-i="${i}" class="${o.primary ? 'primary' : 'secondary'}"><span class="o-act">${esc(o.label)}</span>${o.sub ? `<span class="o-sub">${esc(o.sub)}</span>` : ''}</button>`).join('')}</div>
          </div></div>`;
      } else {
        const nm = DB.npcs?.[this.dlgNpc ?? '']?.name ?? '';
        el.innerHTML = `<div class="dlg-wide">${this.dlgNpc ? speakerHtml(this.dlgNpc, nm, 'neutral') : ''}<div class="dlg-main">${this.dialogHtml}<div class="btns"><button data-nav data-key="ok" data-close="dialog" class="primary">OK</button></div></div></div>`;
      }
    } else this.tw.stop();
    if (this.stack.includes('rewards') && this.rewards) {
      const r = this.rewards;
      $('#p-rewards').innerHTML = `<h3>${esc(r.name)} — ${esc(r.title ?? 'Complete')}</h3>
        <p class="rw-flavor">${esc(r.flavor)}</p>
        <div class="rw-title">Rewards</div>
        ${r.cards?.length ? rewardChips(r.cards) : `<ul class="rw-list">${r.rows.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}
        <div class="btns">${(r.cards ?? []).filter((c) => c.uid && Game.player.gearItems[c.uid] && !Object.values(Game.player.equipment).includes(c.uid)).map((c) => { const nm = esc(DB.items[c.id ?? '']?.name ?? 'gear'); const chk = P.canEquip(Game.player, c.id ?? ''); return chk.ok ? `<button data-nav data-key="eq:${c.uid}" data-equip="${c.uid}" class="secondary">Equip ${nm}</button>` : `<button disabled class="secondary" title="${esc(chk.reason ?? '')}">${nm}: ${esc(chk.reason ?? 'Cannot equip')}</button>`; }).join('')}<button data-nav data-key="ok" data-close="rewards" class="primary">Continue</button></div>`;
    }
    if (this.stack.includes('welcome')) {
      const n = p.unspent;
      $('#p-welcome').innerHTML = `<h3>Welcome, Hero</h3>
        <p>Sunfield is a cozy meadow town at the edge of wilder lands. Help the townsfolk, and grow stronger as you go.</p>
        <p>You start with <b class="pts-inline">${n} attribute point${n === 1 ? '' : 's'}</b> to spend. Press <b>C</b> to open your Hero sheet and choose.</p>
        <div class="btns"><button data-nav data-key="ok" data-close="welcome">Let's go</button></div>`;
    }
    if (this.stack.includes('pause')) {
      const saved = p.savedAt ? new Date(p.savedAt).toLocaleTimeString() : 'never';
      const au = getAudio();
      // v0.5.42: Settings tab of the unified menu: audio, keybind quick-reference, save / export / reset.
      const quick = BIND_ROWS.slice(0, 6).map((r) => `<span class="kq"><kbd>${keyLabel(bindOf(r.action))}</kbd><span>${esc(r.label)}</span></span>`).join('');
      $('#p-pause').innerHTML = `<div class="frame-title">Settings<button class="x" data-close="pause">×</button></div>${menuTabsHtml('pause')}
        <div class="set-grid"><section><h4>Audio</h4>
        <div class="set-row"><span class="sr-l">Sound</span><button data-nav data-key="mute" data-aud="mute" class="sr-wide">${au.muted ? 'Off' : 'On'}</button></div>
        <div class="set-row"><span class="sr-l">Music</span><button class="step" data-nav data-key="mdn" data-aud="music" data-step="-0.05">−</button><span class="sr-v">${Math.round(au.music * 100)}%</span><button class="step" data-nav data-key="mup" data-aud="music" data-step="0.05">+</button></div>
        <div class="set-row"><span class="sr-l">Effects</span><button class="step" data-nav data-key="sdn" data-aud="sfx" data-step="-0.05">−</button><span class="sr-v">${Math.round(au.sfx * 100)}%</span><button class="step" data-nav data-key="sup" data-aud="sfx" data-step="0.05">+</button></div></section>
        <section><h4>Keys</h4><div class="kquick">${quick}</div><div class="set-row"><button data-nav data-key="keys" data-act="openkeys" class="sr-wide">Rebind keys</button></div></section>
        <section><h4>Save</h4><p class="muted">Last saved: ${saved}${p.cheated ? ' · <span class="warn">test console used</span>' : ''}</p>
        <div class="aud-row"><button data-nav data-key="save" data-act="save">Save now</button><button data-nav data-key="export" data-act="export">Export save</button><button data-nav data-key="import" data-act="import">Import save</button></div>
        <div class="aud-row"><button data-nav data-key="reset" data-act="reset" class="danger">New game (erase save)</button></div></section></div>
        <div class="btns"><button data-nav data-key="resume" data-close="pause">Resume</button></div>`;
    }
    if (this.stack.includes('keys')) {
      const rows = BIND_ROWS.map((r) => `<div class="aud-row">${r.label}: <button data-nav data-key="bind:${r.action}" data-act="rebind" data-bind="${r.action}">${this.rebinding === r.action ? 'press a key…' : keyLabel(bindOf(r.action))}</button></div>`).join('');
      $('#p-keys').innerHTML = `<h3>Keybindings</h3><p>Move and aim: arrow keys. Pick a row, press Enter, then the new key (letters, 0–9, Shift, Space).</p>
        <div class="btns col">${rows}<button data-nav data-key="kreset" data-act="resetkeys">Reset defaults</button><button data-nav data-key="kback" data-close="keys">Back</button></div>`;
    }
    if (this.stack.includes('confirm')) {
      if (this.confirmKind === 'respec') $('#p-confirm').innerHTML = `<h3>Read the Book of a Hero?</h3><p>All attribute points return to you to spend again. The book is used up.</p>
        <div class="btns"><button data-nav data-key="no" data-close="confirm" class="primary">Cancel</button><button data-nav data-key="yes" data-act="respec">Reset attributes</button></div>`;
      else $('#p-confirm').innerHTML = `<h3>Erase save?</h3><p>This deletes your character and starts over.</p>
        <div class="btns"><button data-nav data-key="no" data-close="confirm" class="primary">Cancel</button><button data-nav data-key="yes" data-act="erase" class="danger">Erase save</button></div>`;
    }
    for (const name of this.stack) this.applySelection(name);
  }

  private tile(key: string, itemId: string | null, mode: string, qty: string, price: string, dim = false, extraAttr = '', inst?: import('../systems/Gear').GearInstance | null) {
    const it = itemId ? DB.items[itemId] : null;
    const q = inst ? instanceQuality(inst) : '';
    const uni = inst && isUnique(inst.itemId);
    const magic = uni ? ' unique' : inst?.magic ? ' magic' : '';
    const rar = matRarity(it) ? ` r-${matRarity(it)}` : ''; // v0.5.39: uncommon / rare materials get a tint
    const locked = !!itemId && mode !== 'equipped' && mode !== 'buy' && !!DB.gear[itemId] && !P.canEquip(Game.player, itemId).ok; // v0.5.42
    const ro = itemId ? ` ro-${rarityOf(itemId, inst, Q.questNeedsItem(Game.player, itemId) || Shop.starterPending(Game.player, itemId))}` : ''; // v0.5.42: outline colour = rarity
    return `<button class="tile${dim ? ' dim' : ''}${magic}${rar}${ro}${locked ? ' locked' : ''}${q ? ` q-${q}` : ''} t-${it?.item_type ?? 'empty'}" data-nav data-key="${key}" data-item="${itemId ?? ''}" data-mode="${mode}" ${extraAttr}>
      ${it ? `<img src="${iconUrl(itemId!)}" alt="">` : '<span class="empty"></span>'}
      ${locked ? '<span class="lockmark" title="Requirement not met">🔒</span>' : ''}
      ${uni ? '<span class="spark uniq">★</span>' : inst?.magic ? '<span class="spark">✦</span>' : ''}
      ${mode === 'buy' && itemId && Q.questNeedsItem(Game.player, itemId) ? '<span class="qmark" title="Needed for a quest">!</span>' : ''}
      ${qty ? `<span class="qty">${qty}</span>` : ''}<span class="price">${price}</span></button>`;
  }

  private renderShop() {
    const p = Game.player;
    let tiles = '';
    if (this.shopTab === 'buy') {
      for (const s of DB.shop.filter((s) => s.role === 'sell' && DB.items[s.item_id] && (s.vendor ?? 'mara') === this.shopVendor && !Shop.soldOut(p, s.item_id, this.shopVendor))) { // v0.5.76: one-time stock leaves the shelf
        const price = shopPrice(s.item_id, this.shopVendor)!;
        tiles += this.tile(`buy:${s.item_id}`, s.item_id, 'buy', '', C.priceHtml(price, iconUrl), C.walletCopper(p) < price, `data-buy="${s.item_id}"`);
      }
    } else {
      for (const id of this.sortedInv()) {
        const price = Shop.sellPrice(p, id); // v0.5.76: quest starters sell once their line has begun
        tiles += this.tile(`sell:${id}`, id, 'sell', `${p.inventory[id]}`, price !== null ? C.priceHtml(price, iconUrl) : '—', price === null, price !== null ? `data-sell="${id}"` : '');
      }
      for (const g of Object.values(p.gearItems).filter((g) => g.container === 'bag' && !Object.values(p.equipment).includes(g.uid))) {
        const price = vendorBuyPrice(g.itemId, g);
        tiles += this.tile(`sell:${g.uid}`, g.itemId, 'sell', g.magic ? '✦' : '', price !== null ? C.priceHtml(price, iconUrl) : '—', price === null, price !== null ? `data-sell="${g.itemId}" data-uid="${g.uid}"` : `data-uid="${g.uid}"`, g);
      }
      if (!tiles) tiles = '<p class="muted">Nothing to sell yet.</p>';
    }
    $('#p-shop').innerHTML = `<div class="frame-title">${this.shopVendor === 'bramble' ? "Bramble's Stall" : this.shopVendor === 'lyra' ? "Lyra's Apothecary" : "Mara's Shop"}<button class="x" data-close="shop">×</button></div>
      <div class="tabs"><button data-nav data-key="tab:buy" data-tab="buy" class="${this.shopTab === 'buy' ? 'on' : ''}">Buy</button><button data-nav data-key="tab:sell" data-tab="sell" class="${this.shopTab === 'sell' ? 'on' : ''}">Sell</button>${Tr.destinations(p, Game.areaId).length ? '<button data-nav data-key="travel" data-act="opentravel">Travel</button>' : ''}
      <span class="coins">${C.walletHtml(p, iconUrl)}</span></div>
      ${this.convertRow()}
      <div class="split"><div class="grid">${tiles}</div><div class="preview" id="shop-preview"></div></div>
`;
  }

  private sortedInv(): string[] {
    const inv = Game.player.inventory;
    return Object.keys(inv).filter((id) => DB.items[id]).sort((a, b) => {
      const ta = TYPE_ORDER.indexOf(DB.items[a].item_type), tb = TYPE_ORDER.indexOf(DB.items[b].item_type);
      return ta - tb || DB.items[a].name.localeCompare(DB.items[b].name);
    });
  }

  private renderInventory() {
    const p = Game.player;
    const eq = P.EQUIP_SLOTS.map((s) => {
      const piece = P.inst(p, p.equipment[s]);
      const id = piece?.itemId ?? null;
      // v0.2.3: click only selects; Unequip lives on the preview, not on the tile.
      return this.tile(`eq:${s}`, id, 'equipped', '', s, false, `data-slot="${s}"${piece ? ` data-uid="${piece.uid}"` : ''}`, piece);
    }).join('');
    const items = this.bagTiles();
    $('#p-inventory').innerHTML = `<div class="frame-title">Inventory <span class="slotcount">${P.bagUsed(p)}/${P.BAG_CAP}</span><button class="x" data-close="inventory">×</button></div>${menuTabsHtml('inventory')}
      <div class="tabs"><span class="label">Equipped</span><span class="coins">${C.walletHtml(p, iconUrl)}</span></div>
      <div class="eqrow"><div class="grid eq">${eq}</div>${this.quickSlotsHtml()}</div>
      <div class="tabs bagtabs">${this.invTabsHtml()}</div>
      <div class="split"><div class="bagcol">${this.hbOpen && P.hasHB(p) ? this.hbPopHtml() : ''}<div class="grid bag">${items}</div></div><div class="preview" id="inv-preview"></div></div>
      `;
  }

  /** v0.5.45: the consumable quick slots inside the bag: drop a potion on one (or use the key buttons in its detail pane); click a bound one to empty it. */
  private quickSlotsHtml(): string {
    const p = Game.player;
    const bar = Sk.barOf(p);
    const cells = GROUP_SLOTS.potion.map((i) => {
      const id = bar[i];
      return `<span class="qslot${id ? ' full' : ''}" data-bslot="${i}" title="${id ? 'Click to empty' : 'Drop a consumable here'}"><kbd>${slotKey(i)}</kbd>${id ? `<img src="${iconUrl(id)}" alt=""><span class="qn">${esc(DB.items[id].name)}</span>` : '<span class="qn empty">drop a consumable</span>'}</span>`;
    }).join('');
    return `<div class="qslots"><span class="label">Quick slots</span>${cells}</div>`;
  }

  /** v0.5.69: does a slot ref (stack id, gear uid or empty) pass the current category tab? Shared by Inventory and Storage. */
  private tabMatch(): (ref: string | null) => boolean {
    const p = Game.player, tab = this.invTab;
    return (ref) => {
      if (!ref) return tab === 'all';
      if (tab === 'all') return true;
      const id = p.gearItems[ref]?.itemId ?? ref;
      const ty = DB.items[id]?.item_type;
      if (tab === 'gear') return ty === 'gear';
      if (tab === 'consumable') return ty === 'consumable';
      if (tab === 'material') return ty === 'material' || ty === 'currency' || ref === P.HB_ID; // v0.5.73: the Hunting Bag sits under Materials
      if (tab === 'misc') return ty === 'misc' && ref !== P.HB_ID && !Shop.starterPending(p, id); // v0.5.76: a quest starter is junk only once its line has begun
      if (tab === 'quest') return Q.questNeedsItem(p, id) || Shop.starterPending(p, id);
      return true;
    };
  }

  /** Bag tiles for the current inventory tab. Empty slots only appear on All. Click selects — no instant use/equip. */
  private bagTiles(): string {
    const p = Game.player;
    const match = this.tabMatch();
    const attrFor = (_id: string, uid?: string) => uid ? `data-uid="${uid}"` : '';
    return P.layout(p, 'bag').map((ref, i) => {
      if (!match(ref)) return '';
      const base = `data-c="bag" data-idx="${i}"`;
      if (!ref) return this.tile(`bag-slot:${i}`, null, 'inv', '', '', false, base);
      const piece = p.gearItems[ref];
      if (piece) {
        return this.tile(`inv:${ref}`, piece.itemId, 'inv', piece.magic ? '✦' : '', '', false,
          `${base} data-uid="${piece.uid}" draggable="true" ${attrFor(piece.itemId, piece.uid)}`, piece);
      }
      const label = ref === P.HB_ID ? `${P.hbIds(p).length}/${P.HB_SLOTS}` : `${p.inventory[ref]}`; // v0.5.73: fill badge
      return this.tile(`inv:${ref}`, ref, 'inv', label, '', false, `${base} draggable="true" ${attrFor(ref)}`);
    }).join('');
  }

  /** v0.5.73: the Hunting Bag popover: 10 material slots (2 x 5), drag out or click to select, Take out in the detail pane. */
  private hbPopHtml(): string {
    const p = Game.player;
    const ids = P.hbIds(p);
    const cells = Array.from({ length: P.HB_SLOTS }, (_, i) => {
      const id = ids[i];
      return id ? this.tile(`hb:${id}`, id, 'hb', `${p.huntingBag![id]}`, '', false, `data-c="hb" data-idx="${i}" data-hbid="${id}" draggable="true"`)
        : this.tile(`hb-slot:${i}`, null, 'hb', '', '', false, `data-c="hb" data-idx="${i}"`);
    }).join('');
    return `<div class="hbpop"><div class="label">Hunting Bag <span class="slotcount">${ids.length}/${P.HB_SLOTS}</span></div><div class="grid hb">${cells}</div><p class="muted">Materials only. Drag out, or select and Take out.</p></div>`;
  }

  /** v0.5.73: move a material stack between the bag and the Hunting Bag. */
  private hbTransfer(id: string, toHB: boolean) {
    if (!P.hbMove(Game.player, id, toHB)) { this.toast(toHB ? (P.hasHB(Game.player) && DB.items[id]?.item_type === 'material' ? 'Hunting Bag is full' : 'Materials only') : `Inventory full (${P.bagUsed(Game.player)}/${P.BAG_CAP})`, 'warn'); return; }
    Game.saveSoon(); Game.changed();
  }

  /** Tiles for every slot of a container (filled stacks + empty slots, all selectable and draggable). */
  private slotTiles(c: P.Container, attrFor: (id: string, uid?: string) => string, mode: string): string {
    const p = Game.player;
    const cnt = c === 'bag' ? p.inventory : p.storage;
    const prefix = c === 'bag' ? 'inv' : 'st';
    const match = this.tabMatch();
    return P.layout(p, c).map((ref, i) => {
      if (!match(ref)) return '';
      const base = `data-c="${c}" data-idx="${i}"`;
      if (!ref) return this.tile(`${c}-slot:${i}`, null, mode, '', '', false, base);
      const piece = p.gearItems[ref];
      if (piece) {
        return this.tile(`${prefix}:${ref}`, piece.itemId, mode, piece.magic ? '✦' : '', '', false,
          `${base} data-uid="${piece.uid}" draggable="true" ${attrFor(piece.itemId, piece.uid)}`, piece);
      }
      return this.tile(`${prefix}:${ref}`, ref, mode, `${cnt[ref]}`, '', false, `${base} draggable="true" ${attrFor(ref)}`);
    }).join('');
  }

  /** v0.5.59: Copper <-> Silver buttons (Shop and Stash). */
  private convertRow(): string {
    const p = Game.player;
    return `<div class="tabs convert"><button data-nav data-key="c2s" data-act="c2s" class="secondary" title="1000 Copper = 1 Silver"${p.coins < C.COPPER_PER_SILVER ? ' disabled' : ''}>1000 <img src="${iconUrl('copper_coin')}" alt="Copper"> → 1 <img src="${iconUrl('silver_coin')}" alt="Silver"></button><button data-nav data-key="s2c" data-act="s2c" class="secondary" title="1 Silver = 1000 Copper"${(p.silver ?? 0) < 1 ? ' disabled' : ''}>1 <img src="${iconUrl('silver_coin')}" alt="Silver"> → 1000 <img src="${iconUrl('copper_coin')}" alt="Copper"></button></div>`;
  }

  /** v0.5.69: the category tabs (Inventory and Storage share one filter). */
  private invTabsHtml(): string {
    const tabBtn = (id: typeof this.invTab, label: string) =>
      `<button data-nav data-key="tab:${id}" data-invtab="${id}" class="${this.invTab === id ? 'on' : ''}">${label}</button>`;
    return `${tabBtn('all', 'All')}${tabBtn('gear', 'Gear')}${tabBtn('consumable', 'Consumables')}${tabBtn('material', 'Materials')}${tabBtn('misc', 'Junk')}${tabBtn('quest', 'Quest')}`;
  }

  private renderStorage() {
    const store = this.slotTiles('storage', () => 'data-xfer="1"', 'storage');
    const bag = this.slotTiles('bag', () => 'data-xfer="1"', 'bagstore');
    $('#p-storage').innerHTML = `<div class="frame-title">Storage chest<button class="x" data-close="storage">×</button></div>
      <div class="tabs"><span class="label">Wallet</span><span class="coins">${C.walletHtml(Game.player, iconUrl)}</span></div>${this.convertRow()}
      <div class="tabs bagtabs">${this.invTabsHtml()}</div>
      <div class="two"><div><div class="label">Chest</div><div class="grid st">${store}</div></div>
      <div><div class="label">Bag</div><div class="grid st">${bag}</div></div>
      <div class="preview" id="storage-preview"></div></div>
      `;
  }

    /** Item preview for the hovered/selected tile. */
  private renderPreview(panel: Panel, el: HTMLElement, into?: HTMLElement) {
    const box = into ?? $(`#${panel === 'inventory' ? 'inv' : panel}-preview`);
    if (!box) return;
    if (panel === 'skills') { renderSkillPreview(this, box, el); return; }
    if (panel === 'exchange') { this.renderExchangePreview(box, el); return; }
    if (panel === 'upgrade') { renderUpgradePreview(box, el); return; }
    const id = el.dataset.item;
    if (!id) {
      box.innerHTML = el.dataset.slot ? `<div class="pv-name">${esc(el.dataset.slot)} slot</div><p class="muted">Empty. Equip gear from your bag.</p>`
        : el.dataset.idx !== undefined ? `<p class="muted">Empty slot${this.held ? ' — click to place here' : ''}.</p>` : '<p class="muted">Select an item.</p>';
      return;
    }
    const p = Game.player;
    const it = DB.items[id];
    if (id === 'cracked_bank_stone' || id === 'smoldering_scale') Q.onItem(p, id);
    const eff = consumableEffect(id);
    const g = DB.gear[id];
    const piece = el.dataset.uid ? P.inst(p, el.dataset.uid) : undefined;
    const lines: string[] = [];
    let chipsHtml = '', lockHtml = '', lock: string | null = null;
    if (eff.hp) lines.push(`+${eff.hp} HP`);
    if (eff.mp) lines.push(`+${eff.mp} MP`);
    if (eff.travel) lines.push('Returns you to the nearest town or camp');
    if (eff.buff) lines.push(`+${eff.buff.speedPct}% move & attack speed, ${eff.buff.durationS}s`);
    if (g) {
      // v0.5.42: stat chips with green +X / red -X against the worn piece (gearDiff.ts); the detail lines below stay short.
      const cmp = piece && el.dataset.mode !== 'equipped' ? wornFor(p, piece) : undefined;
      // v0.5.45: the shop shows a typical roll of what it sells, compared with the worn piece; the green / red delta sits beside the badge, not inside it
      const shown = piece ?? (el.dataset.mode === 'buy' ? makeGear(id, { mode: 'typical', magic: false }) : undefined);
      const cmpShown = piece ? cmp : shown ? wornFor(p, shown) : undefined;
      if (shown) chipsHtml = gearChips(shown, cmpShown).map((c) => `<span class="chipw"><span class="chip chip-${c.key}"><b>${esc(c.label)}</b> ${c.value}</span>${c.diff ? `<i class="cdelta ${c.diff > 0 ? 'delta-up' : 'delta-down'}">${c.diff > 0 ? '+' : ''}${c.diff}</i>` : ''}</span>`).join('');
      lock = lockBadge(p, id);
      if (lock && el.dataset.mode !== 'equipped') lockHtml = `<span class="lock-badge">🔒 ${esc(lock)}</span>`;
      if (piece && U.levelOf(piece) > 0) lines.push(`Upgrade: +${U.levelOf(piece)} / +${U.MAX_UPGRADE}`);
      if (g.family) lines.push(U.setBonusHtml(p, g.family)); // v0.5.69; #235: the set block names the family, no separate line
      if (isUnique(id)) lines.push(`<span class="unique-tag">Unique</span>${uniqueLines(id).map((l) => `<br>${esc(l)}`).join('')}`);
      if (piece?.magic) lines.push(`<span class="magic-tag">Magic · ${esc(piece.prefix ?? '')}</span>`);
      lines.push(`Slot: ${g.slot}`);
    }
    const buy = shopPrice(id, this.shopVendor);
    const mode = el.dataset.mode ?? '';
    const usable = it.item_type === 'consumable' && !!(eff.hp || eff.mp || eff.buff || eff.travel || id === C.BOOK_ID);
    const btns: string[] = [];
    let sellSlider = '';
    let buyStepper = '';
    if (mode === 'buy' && buy !== null) {
      if (this.buyFor !== id) { this.buyFor = id; this.buyQty = 1; } // v0.5.63: switching items resets to 1
      const max = Shop.stockCap(p, id, this.shopVendor, buyMax(p, id, buy, isGear(id))); // v0.5.76: one-time stock: one at a time
      this.buyQty = clampQty(this.buyQty, max);
      const once = Shop.isOnceStock(id, this.shopVendor); // v0.5.76: one copy only, so no stepper
      buyStepper = once ? '' : stepperHtml(id, this.buyQty, buy);
      if (once) lines.push('Only one in stock. It will not come back.');
      btns.push(`<button data-buy="${id}" data-qty="${this.buyQty}"${max < 1 ? ' disabled' : ''}>${buyLabel(this.buyQty, buy)}</button>`);
    }
    if (mode === 'sell' && Shop.sellPrice(p, id, piece) !== null) {
      const have = piece ? 1 : Shop.isQuestStarter(id) ? Shop.starterSellable(p, id) : (p.inventory[id] ?? 0); // v0.5.76: a starter sells only its extra copies
      if (this.sellFor !== id) { this.sellFor = id; this.sellQty = 1; }
      this.sellQty = Math.max(1, Math.min(have, this.sellQty));
      const unit = Shop.sellPrice(p, id, piece)!;
      // v0.5.45: a stack gets a quantity slider (default 1); the button shows the total
      if (have > 1) sellSlider = `<div class="sell-q"><button class="sq-btn secondary" data-sellstep="-1" data-sellfor="${id}" data-unit="${unit}" data-max="${have}" aria-label="Fewer">−</button><b class="sq-n">${this.sellQty}</b><button class="sq-btn secondary" data-sellstep="1" data-sellfor="${id}" data-unit="${unit}" data-max="${have}" aria-label="More">+</button></div>`; // v0.5.53: custom stepper (was a range slider)
      btns.push(`<button data-sell="${id}" data-qty="${this.sellQty}"${piece ? ` data-uid="${piece.uid}"` : ''}>Sell ${have > 1 ? `×${this.sellQty} ` : ''}(${C.priceHtml(unit * this.sellQty, iconUrl)})</button>`);
    }
    if (mode === 'inv' && usable) btns.push(`<button data-use="${id}">Use</button>`);
    if (mode === 'inv' && g && piece) btns.push(lock ? `<button disabled class="locked-btn" title="${esc(lock)}">Equip · ${esc(lock)}</button>` : `<button data-equip="${piece.uid}">Equip</button>`);
    if ((mode === 'storage' || mode === 'bagstore') && el.dataset.xfer && id !== P.HB_ID) btns.push(`<button data-xfer="1" data-c="${el.dataset.c}" data-idx="${el.dataset.idx}">${mode === 'storage' ? 'Take' : 'Store'}</button>`);
    if (mode === 'equipped' && el.dataset.slot) btns.push(`<button data-unequip="${el.dataset.slot}">Unequip</button>`);
    if (mode === 'hb') btns.push(`<button data-act="hbmove" data-item="${id}" data-to="out">Take out</button>`); // v0.5.73
    if (mode === 'inv' && !g && P.hbAccepts(p, id) && (p.inventory[id] ?? 0) > 0) btns.push(`<button data-act="hbmove" data-item="${id}" data-to="in">To Hunting Bag</button>`);
    if (mode === 'inv') {
      if (id !== P.HB_ID) btns.push(`<button data-act="askdrop" data-item="${id}"${piece ? ` data-uid="${piece.uid}"` : ''}>Drop</button>`); // v0.5.73: the Hunting Bag is never dropped
      if (it.item_type === 'consumable') {
        for (const i of GROUP_SLOTS.potion) btns.push(`<button data-act="bind" data-item="${id}" data-slot="${i + 1}">Bind to ${slotKey(i)}</button>`);
      }
    }
    const action: Record<string, string> = {
      buy: buy !== null ? (C.walletCopper(p) >= buy ? '' : '<span class="warn">Not enough copper</span>') : '',
      sell: Shop.sellPrice(p, id, piece) !== null ? '' : Shop.isQuestStarter(id) ? `<span class="warn">${Shop.starterLineStarted(p, id) ? 'Keep it: the quest still needs it' : 'Keep it: it begins a quest'}</span>` // v0.5.76
        : `<span class="warn">${this.shopVendor === 'bramble' ? 'Bramble' : this.shopVendor === 'lyra' ? 'Lyra' : 'Mara'} does not buy this</span>`,
      inv: '',
      equipped: '',
      storage: '',
      bagstore: '',
    };
    const name = piece ? displayName(piece) : it.name;
    const rar = rarityOf(id, piece, Q.questNeedsItem(p, id) || Shop.starterPending(p, id)); // v0.5.76: quest look only until the line begins
    const ownedGear = isGear(id) ? P.gearCount(p, id) : 0;
    const worn = piece && Object.values(p.equipment).includes(piece.uid);
    box.innerHTML = `<div class="pv-head"><img src="${iconUrl(id)}"><div><div class="pv-name${isUnique(id) ? ' unique' : piece?.magic ? ' magic' : ''}${piece ? ` q-${instanceQuality(piece)}` : ''}">${esc(name)}</div><div class="pv-type t-${it.item_type}${matRarity(it) ? ` r-${matRarity(it)}` : ''}">${typeLabel(it)}</div>
      <span class="rar-pill rp-${rar}">${rar}</span></div></div>
      ${chipsHtml ? `<div class="chips">${chipsHtml}</div>` : ''}${lockHtml}
      <p>${esc(descOf(it))}</p>
      ${lines.length ? `<div class="pv-eff">${lines.join('<br>')}</div>` : ''}
      <table class="pv-stats">
        ${mode === 'sell' && Shop.sellPrice(p, id, piece) !== null ? `<tr><td>Sells for</td><td>${C.priceHtml(Shop.sellPrice(p, id, piece)!, iconUrl)}</td></tr>` : ''}
        <tr><td>Owned</td><td>${isGear(id) ? `${ownedGear} piece${ownedGear === 1 ? '' : 's'}${worn ? ' (this one equipped)' : ''}` : `${p.inventory[id] ?? 0}${p.storage[id] ? ` · ${p.storage[id]} in storage` : ''}`}</td></tr>
      </table>
      ${sellSlider}${buyStepper}${btns.length ? `<div class="pv-btns">${btns.join('')}</div>` : ''}
      <div class="pv-act">${action[mode] ?? ''}</div>`;
  }

  /** Enter in the inventory: use / equip / unequip the selected tile (mouse click only selects). */
  private invPrimary(el: HTMLElement) {
    const p = Game.player;
    const id = el.dataset.item;
    if (el.dataset.mode === 'equipped' && el.dataset.slot) {
      P.unequip(p, el.dataset.slot as P.EquipSlot);
      Game.changed();
      return;
    }
    if (!id) return;
    if (el.dataset.uid && DB.gear[id]) {
      const err = P.equip(p, el.dataset.uid);
      if (err) this.toast(err, 'warn');
      else {
        const piece = P.inst(p, el.dataset.uid);
        this.toast(`Equipped ${piece ? displayName(piece) : 'gear'}`, 'loot');
      }
      Game.changed();
      return;
    }
    const eff = consumableEffect(id);
    if (DB.items[id]?.item_type === 'consumable' && (eff.hp || eff.mp || eff.buff || eff.travel)) {
      Game.events.emit('use-item', id);
    }
  }

  /** v0.5.29: the free fast-travel list (camps and town the Hero has already walked to). */
  openTravel() {
    const dests = Tr.destinations(Game.player, Game.areaId);
    const list = dests.length
      ? dests.map((x) => `<button data-nav data-key="to:${x.id}" data-act="travel" data-to="${x.id}">${esc(x.name)}</button>`).join('')
      : '<p class="muted">You have not been anywhere else yet.</p>';
    this.dialogHtml = `<h3>Travel</h3><p>Free. Only to places you have walked to before.</p><div class="btns">${list}</div>`;
    this.dialogTalk = null;
    this.sel.dialog = undefined;
    this.open('dialog');
  }

  /** v0.5.53: Ila's bench. Pick a common material to give (10 of it), then the common material you want (1 of it). */
  private renderExchange() {
    const p = Game.player;
    const mats = Ex.commonMaterials();
    const give = this.exGive && Ex.maxBatches(p, this.exGive) > 0 ? this.exGive : undefined;
    this.exGive = give;
    const giveTiles = mats.map((id) => {
      const have = p.inventory[id] ?? 0;
      const ok = have >= Ex.SWAP_IN;
      return `<button class="tile${ok ? '' : ' dim'}${give === id ? ' on' : ''} t-material" data-nav data-key="exg:${id}" data-exgive="${id}" data-mode="exchange">
        <img src="${iconUrl(id)}" alt=""><span class="qty">${have}</span><span class="price">${esc(DB.items[id].name)}</span></button>`;
    }).join('');
    const getTiles = give ? mats.filter((id) => id !== give).map((id) =>
      `<button class="tile t-material" data-nav data-key="exr:${id}" data-exget="${id}" data-mode="exchange">
        <img src="${iconUrl(id)}" alt=""><span class="qty">${p.inventory[id] ?? 0}</span><span class="price">${esc(DB.items[id].name)}</span></button>`).join('') : '';
    $('#p-exchange').innerHTML = `<div class="frame-title">Ila's Exchange<button class="x" data-close="exchange">×</button></div>
      <p class="muted">Ten of one common material for one of any other common material. Common materials only.</p>
      <div class="split"><div><p class="muted">1. Give ${Ex.SWAP_IN} of:</p><div class="grid sk">${giveTiles}</div>
        ${give ? `<p class="muted">2. Take 1 of:</p><div class="grid sk">${getTiles}</div>` : ''}</div><div class="preview" id="exchange-preview"></div></div>`;
  }

  private renderExchangePreview(box: HTMLElement, el: HTMLElement) {
    const p = Game.player;
    const gid = el.dataset.exgive, rid = el.dataset.exget;
    const id = gid ?? rid;
    if (!id || !DB.items[id]) { box.innerHTML = '<p class="muted">Select a material.</p>'; return; }
    const it = DB.items[id];
    const have = p.inventory[id] ?? 0;
    if (gid) {
      const n = Ex.maxBatches(p, gid);
      box.innerHTML = `<div class="pv-name">${esc(it.name)}</div><div class="pv-type">give ${Ex.SWAP_IN}</div>
        <p>You have ${have}. ${n ? `You can make ${n} swap${n > 1 ? 's' : ''}.` : `Need ${Ex.SWAP_IN} to swap.`}</p>
        <div class="pv-btns">${n ? (this.exGive === gid ? '<button disabled>Chosen to give</button>' : `<button data-exgive="${gid}">Give ${Ex.SWAP_IN} ${esc(it.name)}</button>`) : '<button disabled>Not enough</button>'}</div>
        <div class="pv-act">${n ? 'Enter: choose this to give' : ''}</div>`; // v0.5.58: clickable buttons
    } else {
      box.innerHTML = `<div class="pv-name">${esc(it.name)}</div><div class="pv-type">take ${Ex.SWAP_OUT}</div>
        <p>${this.exGive ? `${Ex.SWAP_IN} ${esc(DB.items[this.exGive].name)} for 1 ${esc(it.name)}. You have ${have}.` : ''}</p>
        <div class="pv-btns">${this.exGive ? `<button data-exget="${id}">Swap for 1 ${esc(it.name)}</button>` : ''}</div>
        <div class="pv-act">Enter: swap</div>`;
    }
  }

  private renderStats() {
    const p = Game.player;
    const worn = P.EQUIP_SLOTS.map((slot) => ({ slot, g: P.inst(p, p.equipment[slot]) })).filter((x): x is { slot: P.EquipSlot; g: GearInstance } => !!x.g);
    const gearDef = worn.reduce((a, x) => a + x.g.defense + U.defenseBonus(x.g), 0);
    const wpn = P.inst(p, p.equipment.weapon);
    const gearBits: string[] = [];
    if (gearDef) gearBits.push(`Defense +${gearDef}`);
    if (wpn) gearBits.push(`Attack from weapon ${Math.floor((wpn.weaponDamage + U.weaponBonus(wpn)) * wpn.statMultiplier)}`);
    if (wpn && DB.gear[wpn.itemId]?.magic_attack) gearBits.push(`Magic attack from weapon ${Math.floor((DB.gear[wpn.itemId].magic_attack! + U.weaponBonus(wpn)) * wpn.statMultiplier)}`);
    for (const s of P.STATS) if (P.affixBonus(p, s)) gearBits.push(`+${P.affixBonus(p, s)} ${s}`);
    for (const a of ['hp', 'mp', 'acc', 'crit', 'hpRegen', 'mpRegen'] as const) {
      const v = P.affixBonus(p, a);
      if (v) gearBits.push(formatAffix({ stat: a, value: Math.round(v * 100) / 100 }));
    }
    const syn = U.synergies(p).map((x) => `<div class="muted syn${x.active ? ' on' : ''}">${esc(U.synergyLine(x))}</div>`).join('');
    const rage = Sk.rageNumbers(p);
    const selSlot = this.sel.stats?.startsWith('slot:') ? this.sel.stats.slice(5) : undefined;
    $('#p-stats').innerHTML = `<div class="frame-title">Character<button class="x" data-close="stats">×</button></div>${menuTabsHtml('stats')}
      <div class="charsheet"><div class="cs-left">${dollHtml(p, selSlot)}<div class="preview" id="stats-preview"><p class="muted">Pick a slot to inspect or unequip.</p></div></div>
      <div class="cs-right"><p class="pts-line">Level ${p.level} Hero · ${p.unspent ? `<span class="pts big">▲ ${p.unspent} point${p.unspent > 1 ? 's' : ''} to spend</span>` : 'No points to spend'}</p>
      <div class="statlist">${coreStatsHtml(p)}</div>${derivedHtml(p)}
      ${(Game.buffs.rage ?? 0) > Date.now() ? `<div class="muted">Rage: +${rage.atkPct}% attack / -${rage.defPct}% defense (active)</div>` : ''}
      ${gearBits.length ? `<div class="muted equip-total">From gear: ${esc(gearBits.join(' · '))}</div>` : ''}${syn}</div></div>`;
    paintHeroDoll(Game.scene, document.querySelector<HTMLCanvasElement>('#p-stats canvas.doll-cv')); // v0.5.42: live rig, so gear changes show at once
    if (selSlot) { const el = document.querySelector<HTMLElement>(`#p-stats [data-dollslot="${selSlot}"]`); if (el) this.renderPreview('stats', el); }
  }

  /** v0.5.63: set the Buy quantity and repaint the stepper + button in place (no re-render, so typing keeps focus). */
  private setBuyQty(from: HTMLElement, raw: unknown, writeInput: boolean) {
    const id = from.dataset.buyfor!, price = Number(from.dataset.price), p = Game.player;
    const max = Shop.stockCap(p, id, this.shopVendor, buyMax(p, id, price, isGear(id)));
    this.buyQty = clampQty(raw, max);
    const box = from.closest('.preview');
    const bb = box?.querySelector<HTMLButtonElement>('button[data-buy]');
    if (bb) { bb.dataset.qty = String(this.buyQty); bb.innerHTML = buyLabel(this.buyQty, price); bb.disabled = max < 1; }
    const inp = box?.querySelector<HTMLInputElement>('input.buy-n');
    if (inp && writeInput) inp.value = String(this.buyQty);
  }

  /** v0.5.63: the typed quantity. Keys stay in the field (no game hotkeys); Enter / Escape leave it, Escape still reaches the window to close. */
  private setupBuyInput() {
    const isBuy = (t: EventTarget | null): t is HTMLInputElement => t instanceof HTMLInputElement && t.classList.contains('buy-n');
    document.addEventListener('keydown', (e) => {
      if (!isBuy(e.target)) return;
      if (e.key === 'Escape') { e.target.blur(); return; }
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); this.setBuyQty(e.target, e.target.value, true); e.target.blur(); }
    }, true);
    document.addEventListener('keyup', (e) => { if (isBuy(e.target)) e.stopPropagation(); }, true);
    document.addEventListener('input', (e) => { if (isBuy(e.target)) this.setBuyQty(e.target, e.target.value || '1', false); });
    document.addEventListener('focusout', (e) => { if (isBuy(e.target)) this.setBuyQty(e.target, e.target.value, true); });
  }

  private onClick(e: MouseEvent) {
    const buyStep = (e.target as HTMLElement).closest<HTMLElement>('[data-buystep]');
    if (buyStep) { this.setBuyQty(buyStep, this.buyQty + Number(buyStep.dataset.buystep), true); playSfx('ui_click'); return; }
    const stepBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-sellstep]');
    if (stepBtn) { // v0.5.53: Sell quantity - / + updates in place (no re-render)
      this.sellQty = Math.max(1, Math.min(Number(stepBtn.dataset.max), this.sellQty + Number(stepBtn.dataset.sellstep)));
      const box = stepBtn.closest('.preview');
      const sb = box?.querySelector<HTMLElement>('button[data-sell]');
      if (sb) { sb.dataset.qty = String(this.sellQty); sb.innerHTML = `Sell ×${this.sellQty} (${C.priceHtml(Number(stepBtn.dataset.unit) * this.sellQty, iconUrl)})`; }
      const n = box?.querySelector('.sq-n'); if (n) n.textContent = String(this.sellQty);
      playSfx('ui_click'); return;
    }
    const pinEl = (e.target as HTMLElement).closest<HTMLElement>('[data-pinrow]'); // v0.5.41: the pin icon sits inside a row button
    if (pinEl) { e.stopPropagation(); this.pinQuest(pinEl.dataset.pinrow!); return; }
    const qs = (e.target as HTMLElement).closest<HTMLElement>('.qslot[data-bslot]'); // v0.5.45: click a bound quick slot in the bag to empty it
    if (qs) { Sk.assignBar(Game.player, Number(qs.dataset.bslot), null); Game.saveSoon(); Game.changed(); return; }
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!t) {
      if (this.dialogTalk && this.dlgMode === 'talk' && (e.target as HTMLElement).closest('#p-dialog')) this.advanceTalk();
      return;
    }
    const p = Game.player;
    const d = t.dataset;
    const panel = t.closest('.panel')?.id.replace('p-', '') as Panel | undefined;
    // v0.5.20: audio settings in the Menu (buttons keep the window open)
    if (d.aud) {
      const a = getAudio();
      if (d.aud === 'mute') setAudio({ muted: !a.muted });
      else if (d.aud === 'music') setAudio({ music: Math.round((a.music + Number(d.step)) * 20) / 20 });
      else if (d.aud === 'sfx') setAudio({ sfx: Math.round((a.sfx + Number(d.step)) * 20) / 20 });
      playSfx('ui_click');
      this.renderPanels();
      return;
    }
    // a plain click sound; buttons with their own sound (close, buy, sell, train, upgrade, +stat) skip it
    if (!d.close && !d.buy && !d.sell && !d.train && !d.trainable && !d.upg && !d.forge && !d.stat) playSfx('ui_click');
    if (panel === 'skills' && this.highlightSkill) this.highlightSkill = null; // v0.3.1: the pulse ends on the first click
    if (panel === 'inventory' && d.key === 'inv:hunting_bag' && !this.held) { this.hbOpen = !this.hbOpen; this.sel.inventory = d.key; this.renderPanels(); t.blur(); return; } // v0.5.73: click opens / closes the popover
    // v0.5.53: a second mouse click on the already-selected entry deselects it (detail pane empties)
    const entry = t.classList.contains('tile') || t.classList.contains('pnode');
    if (panel && d.key && entry && !this.viaKey && !this.held && SELECT_ONLY.has(panel) && panel !== 'skills' && (this.sel[panel] === d.key || t.classList.contains('sel')) && !d.equip && !d.unequip) {
      this.sel[panel] = 'none'; this.applySelection(panel); t.blur(); return;
    }
    if (panel && d.key) this.sel[panel] = d.key;
    // v0.5.16/v0.5.25: a mouse click on any list tile or node only selects it; Buy / Sell / Train / Upgrade / Exchange / Move are buttons in the detail pane.
    if (panel && !this.viaKey && !this.held && SELECT_ONLY.has(panel) && (t.classList.contains('tile') || t.classList.contains('pnode'))) {
      this.applySelection(panel); t.blur(); return;
    }
    if (panel && LIST_PANELS.has(panel) && d.key && (t.classList.contains('tile') || t.classList.contains('jrow') || t.classList.contains('pnode'))) this.applySelection(panel);
    if (this.held && d.idx !== undefined) { this.placeHeld(t); t.blur(); return; }
    if (d.dlg === 'next') { this.advanceTalk(); t.blur(); return; }
    if (d.dlg === 'accept') { this.finishTalk(true); return; }
    if (d.dlg === 'notnow') { this.finishTalk(false); return; }
    if (d.dlg === 'opt') { const o = this.dlgMenu[Number(d.i)]; this.close('dialog'); o?.run(); return; }
    if (d.dlg === 'back') { this.backTalk(); t.blur(); return; }
    if (d.dollslot) { this.sel.stats = this.sel.stats === `slot:${d.dollslot}` && !this.viaKey ? 'none' : `slot:${d.dollslot}`; this.renderPanels(); return; } // v0.5.53: second click deselects
    if (d.menu) { this.switchMenu(d.menu as MenuPanel); t.blur(); return; }
    if (d.jtab) { journalTab.current = d.jtab as JTab; this.sel.journal = undefined; }
    else if (d.pinrow || d.pin) { this.pinQuest((d.pinrow ?? d.pin)!); }
    else if (d.close) this.close(d.close as Panel);
    else if (d.xfer) this.transfer(t);
    else if (d.train || (d.trainable && t.classList.contains('pnode'))) {
      const id = d.train ?? d.trainable!;
      const err = Sk.train(p, id);
      if (err) this.toast(err, 'warn');
      else { this.toast(`Trained ${DB.skills[id].name} to rank ${Sk.rankOf(p, id)}`, 'rare'); playSfx('upgrade_success'); Game.saveSoon(); }
    }
    else if (d.upgrade) {
      const err = Pa.startUpgrade(p, d.upgrade);
      if (err) this.toast(err, 'warn');
    }
    else if (d.upg) {
      const g = p.gearItems[d.upg];
      const err = U.upgrade(p, d.upg);
      if (err) this.toast(err, 'warn');
      else { this.toast(`${g ? displayName(g) : 'Gear'} upgraded`, 'rare'); playSfx('upgrade_success'); Game.changed(); Game.saveSoon(); }
    }
    else if (d.forge) { // v0.5.38: Torin's Pilgrim's forge
      const err = F.craft(p, d.forge);
      if (err) this.toast(err, 'warn');
      else { this.toast(`Forged ${DB.items[F.RECIPES.find((r) => r.id === d.forge)!.itemId].name}`, 'rare'); playSfx('upgrade_success'); Game.changed(); Game.saveSoon(); }
    }
    else if (d.act === 'opentravel') { this.close('shop'); this.openTravel(); }
    else if (d.act === 'travel' && d.to) { const dest = Tr.destinations(p, Game.areaId).find((x) => x.id === d.to); if (dest) Game.scene?.travel(dest.id, dest.x); }
    else if (d.act === 'openkeys') { this.rebinding = null; this.open('keys'); }
    else if (d.act === 'rebind' && d.bind) { this.rebinding = d.bind as BindAction; this.renderPanels(); }
    else if (d.act === 'resetkeys') { resetBinds(); this.toast('Keybindings reset', 'info'); }
    else if (d.exgive) { if (Ex.maxBatches(p, d.exgive) > 0) this.exGive = d.exgive; else this.toast(`Need ${Ex.SWAP_IN} to swap`, 'warn'); }
    else if (d.exget && this.exGive) {
      const err = Ex.swap(p, this.exGive, d.exget, 1);
      if (err) this.toast(err, 'warn');
    }
    else if (d.act === 'drop1' || d.act === 'dropall') {
      const id = this.dropItem;
      this.close('drop');
      if (id) { this.doDrop(id, d.act === 'drop1' ? 1 : (this.dropUid ? 1 : Game.player.inventory[id] ?? 0), this.dropUid); this.dropUid = null; }
    }
    else if (d.farm) { const on = Farm.toggle(p, d.farm); this.toast(on ? `Added ${DB.skills[d.farm].name} to the farm list` : 'Removed from the farm list', 'info'); Game.saveSoon(); }
    else if (d.farmx) { Farm.remove(p, d.farmx); Game.saveSoon(); }
    else if (d.ptab) { this.pathTab = d.ptab; this.sel.skills = undefined; }
    else if (d.invtab) { this.invTab = d.invtab as typeof this.invTab; this.sel.inventory = undefined; this.sel.storage = undefined; }
    else if (d.act === 'hbmove' && d.item) { this.hbTransfer(d.item, d.to === 'in'); this.sel.inventory = 'none'; this.renderPanels(); }
    else if (d.act === 'askdrop') { this.requestDrop(d.item ?? this.dropItem ?? '', d.uid); }
    else if (d.act === 'bind' && d.item && d.slot) {
      if (DB.items[d.item]?.item_type === 'consumable') {
        Sk.assignBar(p, Number(d.slot) - 1, d.item);
        this.toast(`Bound ${DB.items[d.item].name} to ${slotKey(Number(d.slot) - 1)}`, 'info');
        Game.saveSoon();
      }
    }
    else if (d.tab) { this.shopTab = d.tab as 'buy' | 'sell'; this.sel.shop = d.tab === 'sell' ? 'none' : undefined; }
    else if (d.stat) { if (p.unspent > 0) { P.spendPoint(p, d.stat as P.Stat); playSfx('add_attribute'); Q.onAction(p, 'spend_point'); Game.saveSoon(); } }
    else if (d.use) Game.events.emit('use-item', d.use);
    else if (d.equip) {
      const err = P.equip(p, d.equip);
      if (err) this.toast(err, 'warn');
      else {
        const piece = P.inst(p, d.equip) ?? Object.values(p.gearItems).find((g) => Object.values(p.equipment).includes(g.uid) && (g.uid === d.equip || g.itemId === d.equip));
        this.toast(`Equipped ${piece ? displayName(piece) : 'gear'}`, 'loot');
      }
    }
    else if (d.unequip) P.unequip(p, d.unequip as P.EquipSlot);
    else if (d.act === 'c2s' || d.act === 's2c') {
      const n = d.act === 'c2s' ? C.toSilver(p, 1) : C.toCopper(p, 1); // v0.5.59: one Silver per click
      if (n) { playSfx('buy'); this.toast(d.act === 'c2s' ? '1,000 Copper → 1 Silver' : '1 Silver → 1,000 Copper', 'loot'); Game.saveSoon(); }
      else this.toast(d.act === 'c2s' ? 'Need 1,000 Copper' : 'No Silver to convert', 'warn');
    }
    else if (d.buy) { // v0.5.76: buy / sell rules live in panels/shopActions.ts
      if (shopBuy(d.buy, d.qty ?? this.buyQty, this.shopVendor, (m, k) => this.toast(m, k))) this.sel.shop = 'none';
    } else if (d.sell) {
      const r = shopSell(d.sell, d.qty, d.uid, (m, k) => this.toast(m, k));
      if (r === 'none') this.sel.shop = 'none'; else if (r === 'more') this.sellQty = 1;
    } else if (d.act === 'save') { Game.save(); this.toast('Saved', 'info'); }
    else if (d.act === 'import') {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        const f = inp.files?.[0]; if (!f) return;
        let err: string | null;
        try { err = importSave(await f.text()); } catch { err = 'Could not read that file'; }
        if (err) this.toast(err, 'warn');
      };
      inp.click();
    }
    else if (d.act === 'export') { Game.save(); exportSave(p); this.toast('Save exported', 'info'); }
    else if (d.act === 'objectives') this.showTracker();
    else if (d.act === 'reset') { this.confirmKind = 'erase'; this.sel.confirm = 'no'; this.open('confirm'); }
    else if (d.act === 'respec') this.doRespec();
    else if (d.act === 'erase') { resetAndReload(); }
    Game.changed();
    t.blur(); // keep keyboard focus on the game
  }

  // ───────────────────────── console ─────────────────────────
  private setupConsole() {
    const input = $<HTMLInputElement>('#console-in');
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === '`') { e.preventDefault(); this.toggleConsole(false); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const line = input.value.trim();
        input.value = '';
        if (!line) return;
        this.consoleHistory.unshift(line);
        this.historyIdx = -1;
        this.log(`> ${line}`, 'cmd');
        try { this.log(runCommand(line)); } catch (err) { this.log(String((err as Error).message ?? err), 'err'); }
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        this.historyIdx = Math.max(-1, Math.min(this.consoleHistory.length - 1, this.historyIdx + (e.key === 'ArrowUp' ? 1 : -1)));
        input.value = this.historyIdx >= 0 ? this.consoleHistory[this.historyIdx] : '';
      }
    });
    input.addEventListener('keyup', (e) => e.stopPropagation());
  }

  private log(text: string, cls = '') {
    const out = $('#console-out');
    const el = document.createElement('pre');
    el.className = cls;
    el.textContent = text;
    out.append(el);
    out.scrollTop = out.scrollHeight;
  }

  private toggleConsole(force?: boolean) {
    const open = force ?? !Game.consoleOpen;
    Game.consoleOpen = open;
    $('#console').hidden = !open;
    Game.events.emit('keyboard', !open); // stop Phaser from eating keystrokes while typing
    const input = $<HTMLInputElement>('#console-in');
    if (open) {
      if (!$('#console-out').childElementCount) this.log('Test console — type help. Commands mark this save as cheated.', 'muted');
      input.focus();
      setTimeout(() => input.focus(), 0);
    } else input.blur();
  }
}

/** v0.5.16: arrow runs get their own bold span so the glyphs stay solid and readable. */
const SELECT_ONLY = new Set(['shop', 'skills', 'exchange', 'upgrade', 'storage', 'inventory']);

export const hint = (s: string) => !s ? '' : `<div class="hint">${s.replace(/[←↑↓→]+/g, (m) => `<b class="ar">${m}</b>`)}</div>`;
