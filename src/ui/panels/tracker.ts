/**
 * v0.3.1 objectives panel (L). v0.5.41: only the pinned quests (max 3) as compact rows, `+N more (J)` for the rest;
 * a quest ready to turn in shows bold gold with a check and who to return to; farm entries follow in green.
 */
import type { PlayerData } from '../../systems/Player';
import * as Q from '../../systems/Quests';
import * as Pins from '../../systems/pins';
import * as Farm from '../../systems/Farm';
import { esc } from '../Hud';
import { reqRow } from '../req';

const countLines = (counts: Q.CountLine[]) => counts.length
  ? `<ul class="qt-counts">${counts.map((c) => reqRow({ ok: c.done, name: c.label, have: c.have, need: c.need }, 'li')).join('')}</ul>`
  : '';

/** v0.5.41: "3/8 Wool" style progress for one count line. */
const countText = (c: Q.CountLine) => `${c.have}/${c.need} ${c.label}`;

/** v0.5.41: the pinned quests (at most MAX_PINS) in pin order, plus how many active quests are not shown. */
export function trackedObjectives(p: PlayerData): { shown: Q.Objective[]; more: number } {
  const objs = Q.currentObjectives(p);
  Pins.syncPins(p, objs.map((o) => o.line));
  const shown = (p.pins ?? []).map((l) => objs.find((o) => o.line === l)).filter((o): o is Q.Objective => !!o);
  return { shown, more: objs.length - shown.length };
}

/** The tracker's inner HTML, or '' when there is nothing to show. */
export function trackerHtml(p: PlayerData): string {
  const { shown, more } = trackedObjectives(p);
  const farm = Farm.entries(p);
  if (!shown.length && !more && !farm.length) return '';
  // v0.5.41: compact rows: title, then either the live counts ("3/8 Wool") or the objective; a ready quest says who to return to.
  const quests = shown.map((o) => {
    const line = o.ready ? `Ready — return to ${esc(o.giver ?? 'the quest giver')}`
      : o.counts.length ? o.counts.map((c) => `<span class="qt-c${c.done ? ' ok' : ''}">${esc(countText(c))}</span>`).join(' · ') : esc(o.objective);
    // #264 (v0.5.93): every count met but the step still waits (The Cold Altar: relight the altar): say what is left to do
    const left = !o.ready && o.counts.length > 0 && o.counts.every((c) => c.done) ? `<div class="qt-obj qt-next">${esc(o.objective)}</div>` : '';
    return `<div class="qt-quest${o.ready ? ' ready' : ''}"><div class="qt-name">${o.ready ? '✓ ' : ''}${esc(o.name)}</div>` +
      `<div class="qt-obj">${line}</div>${left}${o.hint ? `<div class="qt-hint">${esc(o.hint)}</div>` : ''}</div>`;
  }).join('');
  const farms = farm.map((f) => `<div class="qt-quest farm"><div class="qt-name">Farm: ${esc(f.name)} rank ${f.rank}` +
    `<button class="qt-x" data-farmx="${f.skill}" title="Remove from farm list">✕</button></div>${countLines(f.counts)}</div>`).join('');
  return `<div class="qt-head"><span class="qt-title">Objectives</span><span class="qt-key">L hide</span></div>` +
    `${quests || (more > 0 ? '<div class="qt-none">No pinned quests</div>' : '')}${more > 0 ? `<div class="qt-more">+${more} more (J)</div>` : ''}${farms ? `<div class="qt-sec">Farm list:</div>${farms}` : ''}`;
}
