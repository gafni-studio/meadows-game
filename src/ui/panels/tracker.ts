/**
 * v0.3.1 objectives panel (L): each quest as one readable line with its count lines underneath; a quest ready to
 * turn in shows its title bold gold with a check and brighter counts; farm entries follow in green.
 */
import type { PlayerData } from '../../systems/Player';
import * as Q from '../../systems/Quests';
import * as Farm from '../../systems/Farm';
import { esc } from '../Hud';
import { reqRow } from '../req';

const countLines = (counts: Q.CountLine[]) => counts.length
  ? `<ul class="qt-counts">${counts.map((c) => reqRow({ ok: c.done, name: c.label, have: c.have, need: c.need }, 'li')).join('')}</ul>`
  : '';

/** The tracker's inner HTML, or '' when there is nothing to show. */
export function trackerHtml(p: PlayerData, areaId = ''): string {
  // v0.5.10: out of town, the active hunt leads the list (and shows where to go); in town the list keeps its order.
  const objs = Q.currentObjectives(p);
  if (areaId && areaId !== 'meadow_town') objs.sort((a, b) => Number(!!b.hint) - Number(!!a.hint));
  const farm = Farm.entries(p);
  if (!objs.length && !farm.length) return '';
  const quests = objs.map((o) => `<div class="qt-quest${o.ready ? ' ready' : ''}"><div class="qt-name">${o.ready ? '✓ ' : ''}${esc(o.name)}</div>` +
    `<div class="qt-obj">${esc(o.objective)}</div>${o.hint ? `<div class="qt-hint">${esc(o.hint)}</div>` : ''}${countLines(o.counts)}</div>`).join('');
  const farms = farm.map((f) => `<div class="qt-quest farm"><div class="qt-name">Farm: ${esc(f.name)} rank ${f.rank}` +
    `<button class="qt-x" data-farmx="${f.skill}" title="Remove from farm list">✕</button></div>${countLines(f.counts)}</div>`).join('');
  // v0.5.16: small section headers above the quest and farm entries.
  return `<div class="qt-head"><span class="qt-title">Objectives</span><span class="qt-key">L hide</span></div>` +
    `${quests ? `<div class="qt-sec">Quests:</div>${quests}` : ''}${farms ? `<div class="qt-sec">Farm list:</div>${farms}` : ''}`;
}
