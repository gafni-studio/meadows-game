/**
 * v0.5.41: the open-book journal (J). Left page: Active / Available / Completed tabs with counts, quests grouped by zone,
 * a status badge and a pin icon. Right page: the selected quest (giver portrait, story, objectives with live bars, Pin button,
 * reward chips). The Hud owns the tab and the selected key and re-renders this on every change.
 */
import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import { isUnique } from '../../systems/Gear';
import { iconUrl, skillIconUrl } from '../../art/sprites';
import { iconData } from '../../art/iconData';
import * as Q from '../../systems/Quests';
import * as Pins from '../../systems/pins';
import { esc } from '../Hud';
import { menuTabsHtml } from '../menuTabs';
import { portraitUrl } from '../dialogue';
import { JTABS, type JTab, zoneOf, groupByZone, tabCounts, statusOf, flatLines, type JStatus } from './journalData';

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;

/** Every image URL in this panel goes through BASE_URL, so the game works under an itch.io subpath. */
const asset = (rel: string): string => (rel ? `${import.meta.env.BASE_URL}${rel.replace(/^\/+/, '')}` : '');
const itemImg = (id: string): string => iconUrl(id); // v0.5.58: data URI, never run through BASE_URL

/** The player's current zone name (to list it first). */
const hereZone = (): string | undefined => DB.areas[Game.areaId]?.name;

const PIN_SVG = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M9 2h6l-1 6 3 4v2h-4v6l-1 2-1-2v-6H7v-2l3-4z" fill="currentColor" stroke="#4a2c08" stroke-width="1.4" stroke-linejoin="round"/></svg>';

const STATUS_LABEL: Record<JStatus, string> = { ready: 'Ready to turn in', progress: 'In progress', available: 'Available', done: 'Complete' };

export const journalTab = { current: 'active' as JTab };

/** The selected quest if it is on this tab, else the first one. */
function pickLine(lines: string[], sel: string | undefined): string | undefined {
  const want = sel?.startsWith('q:') ? sel.slice(2) : undefined;
  return want && lines.includes(want) ? want : lines[0];
}

/** Draw the book. Returns the selected key (`q:<line>`) so the Hud can keep it. */
export function renderJournal(sel: string | undefined): string | undefined {
  const p = Game.player;
  Pins.syncPins(p, Q.currentObjectives(p).map((o) => o.line)); // old saves: pin the first three on first look
  const entries = Q.journal(p);
  const counts = tabCounts(entries);
  const groups = groupByZone(entries, journalTab.current, hereZone());
  const lines = flatLines(groups);
  const line = sel === 'none' ? undefined : pickLine(lines, sel); // v0.5.53: 'none' = deselected

  const tabs = JTABS.map((t) => `<button class="jr-tab${t.id === journalTab.current ? ' on' : ''}" data-jtab="${t.id}">${t.label} <b>${counts[t.id]}</b></button>`).join('');
  const rows = groups.map((g) => `<div class="jr-zone">${esc(g.zone)}</div>${g.entries.map((e) => {
    const st = statusOf(p, e);
    const pin = e.status === 'active'
      ? `<span class="jr-pin${Pins.isPinned(p, e.line) ? ' on' : ''}" data-pinrow="${e.line}" title="${Pins.isPinned(p, e.line) ? 'Unpin' : 'Pin to tracker'}">${PIN_SVG}</span>` : '';
    return `<button class="jr-row st-${st}${e.line === line ? ' sel' : ''}" data-nav data-key="q:${e.line}" data-line="${e.line}">
      <img src="${e.skill ? asset(skillIconUrl(e.skill)) : itemImg(e.icon ?? 'training_scroll')}" alt="">
      <span class="jr-name">${esc(e.name)}</span><span class="jr-badge b-${st}">${STATUS_LABEL[st]}</span>${pin}</button>`;
  }).join('')}`).join('') || `<p class="muted jr-empty">${journalTab.current === 'active' ? 'No active quests. Talk to someone with a ! over their head.' : journalTab.current === 'available' ? 'Nothing waiting for you right now.' : 'No finished quests yet.'}</p>`;

  $('#p-journal').innerHTML = `<div class="frame-title">Journal<button class="x" data-close="journal">×</button></div>${menuTabsHtml('journal')}
    <div class="jr-book"><div class="jr-left"><div class="jr-tabs">${tabs}</div><div class="jr-list">${rows}</div></div>
    <div class="jr-spine"></div><div class="jr-right" id="jr-right">${line ? detailHtml(p, line) : '<p class="muted jr-empty">Select a quest.</p>'}</div></div>
    `;
  return line ? `q:${line}` : sel === 'none' ? 'none' : undefined;
}

function detailHtml(p: typeof Game.player, line: string): string {
  const e = Q.journal(p).find((x) => x.line === line);
  if (!e) return '';
  const st = statusOf(p, e);
  const head = Q.rowsOf(line)[0];
  const giverId = head?.giver ?? undefined;
  const por = portraitUrl(giverId);
  const giver = giverId ? DB.npcs[giverId]?.name ?? giverId : '';
  const objectives = e.steps.map((s) => {
    const cl = s.current && s.counts?.length
      ? `<div class="jr-counts">${s.counts.map((c) => `<div class="jr-count${c.done ? ' ok' : ''}"><span>${esc(c.label)}</span><span>${c.have}/${c.need}</span>
        <div class="jr-bar"><i style="width:${Math.round((c.need ? c.have / c.need : 1) * 100)}%"></i></div></div>`).join('')}</div>`
      : s.current && s.progress ? `<div class="jr-prog">${esc(s.progress)}</div>` : '';
    return `<li class="${s.done ? 'done' : s.current ? 'current' : 'soon'}"><span class="jr-box">${s.done ? '✓' : ''}</span><span>${esc(s.objective)}</span>${cl}</li>`;
  }).join('');
  const rewards = Q.offerCard(p, line).rewards.map((r) => {
    const it = r.id ? DB.items[r.id] : undefined;
    const rar = it?.rarity === 'uncommon' || it?.rarity === 'rare' ? ` r-${it.rarity}` : r.id && isUnique(r.id) ? ' r-unique' : ''; // #236: only Unique gear is tinted; common gear stays plain
    return `<span class="jr-chip${rar}">${r.id ? `<img src="${itemImg(r.id)}" alt="">` : '<i class="jr-star">✦</i>'}${esc(r.label)}</span>`;
  }).join('');
  const pin = e.status === 'active'
    ? `<button class="jr-pinbtn" data-pin="${line}">${PIN_SVG} ${Pins.isPinned(p, line) ? 'Unpin (P)' : 'Pin to tracker (P)'}</button>` : '';
  return `<div class="jr-who">${por ? `<img class="jr-portrait" src="${por}" alt="">` : `<img class="jr-portrait jr-nop" src="${iconData('shrine_pin')}" alt="">`}
    <div><div class="jr-title">${esc(e.name)}</div><div class="jr-sub">${giver ? `${esc(giver)} · ` : ''}${esc(zoneOf(line))}</div>
    <div class="jr-badge b-${st}">${STATUS_LABEL[st]}${e.skill && DB.skills[e.skill] ? ' · unlocks ' + esc(DB.skills[e.skill].name) : ''}</div></div></div>
    <p class="jr-story">${esc(e.desc)}</p>
    <div class="jr-h">Objectives</div><ul class="jr-steps">${objectives}</ul>
    ${rewards ? `<div class="jr-h">Rewards</div><div class="jr-chips">${rewards}</div>` : ''}
    <div class="jr-actions">${pin}</div>`;
}

/** Keys the Hud sends here while the journal is on top. Returns true when handled. */
export function journalKey(k: string, sel: string | undefined): { handled: boolean; sel?: string } {
  const entries = Q.journal(Game.player);
  const lines = flatLines(groupByZone(entries, journalTab.current, hereZone()));
  const at = lines.indexOf(sel?.startsWith('q:') ? sel.slice(2) : '');
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    if (!lines.length) return { handled: true };
    const n = at < 0 ? 0 : Math.max(0, Math.min(lines.length - 1, at + (k === 'ArrowDown' ? 1 : -1)));
    return { handled: true, sel: `q:${lines[n]}` };
  }
  if (k === 'Tab' || k === 'ArrowRight' || k === 'ArrowLeft') {
    const i = JTABS.findIndex((t) => t.id === journalTab.current);
    const d = k === 'ArrowLeft' ? -1 : 1;
    journalTab.current = JTABS[(i + d + JTABS.length) % JTABS.length].id;
    return { handled: true, sel: '' };
  }
  return { handled: false };
}

/** Pin / unpin from the journal (button, row icon or P). Toasts through the Hud when the tracker is full. */
export function pinLine(line: string): 'pinned' | 'unpinned' | 'full' { return Pins.togglePin(Game.player, line); }
