/** v0.5.42: the paper-doll Character sheet (C): hero on a vignette framed by equipment slot tiles, core stats, derived grid. */
import { iconUrl } from '../../art/sprites';
import * as P from '../../systems/Player';
import { displayName } from '../../systems/Gear';
import { rarityOf } from '../gearDiff';
import { esc } from '../Hud';

const rest = import.meta.glob('../../../rigs/hero/rest.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const HERO_URL = Object.values(rest)[0] ?? ''; // Vite emits a ./assets/... URL, so subpath hosting works

const SLOT_LABEL: Record<P.EquipSlot, string> = { head: 'Head', weapon: 'Weapon', torso: 'Torso', gloves: 'Gloves', legs: 'Legs', boots: 'Boots' };
/** left column / right column of the doll */
export const DOLL_LEFT: P.EquipSlot[] = ['head', 'torso', 'gloves'];
export const DOLL_RIGHT: P.EquipSlot[] = ['weapon', 'legs', 'boots'];

function slotTile(p: P.PlayerData, slot: P.EquipSlot, selected: boolean): string {
  const g = P.inst(p, p.equipment[slot]);
  const r = g ? rarityOf(g.itemId, g) : 'common';
  return `<button class="doll-slot ro-${r}${g ? ' full' : ''}${selected ? ' sel' : ''}" data-dollslot="${slot}" data-item="${g?.itemId ?? ''}" data-mode="equipped" data-slot="${slot}"${g ? ` data-uid="${g.uid}"` : ''} title="${esc(g ? displayName(g) : SLOT_LABEL[slot])}">
    ${g ? `<img src="${iconUrl(g.itemId)}" alt="">` : ''}<span class="ds-l">${SLOT_LABEL[slot]}</span></button>`;
}

export function dollHtml(p: P.PlayerData, sel: string | undefined): string {
  const col = (slots: P.EquipSlot[]) => `<div class="doll-col">${slots.map((s) => slotTile(p, s, sel === s)).join('')}</div>`;
  return `<div class="doll">${col(DOLL_LEFT)}<div class="doll-hero"><img src="${HERO_URL}" alt="Hero"></div>${col(DOLL_RIGHT)}</div>`;
}

const CORE: Record<string, string> = { STR: 'Attack and max HP', INT: 'Max MP and magic damage', AGI: 'Speed and crit', SPI: 'HP and MP regen' };
export function coreStatsHtml(p: P.PlayerData): string {
  return P.STATS.map((s) => {
    const gearPts = P.affixBonus(p, s);
    return `<button class="statrow${p.unspent ? ' can' : ''}" data-nav data-key="stat:${s}" data-stat="${s}" ${p.unspent ? '' : 'aria-disabled="true"'}>
      <b>${s}</b><span class="v">${P.statOf(p, s)}${gearPts ? ` <em class="gear">(+${gearPts})</em>` : ''}</span><span class="plus">+</span><small>${CORE[s]}</small></button>`;
  }).join('');
}

export function derivedHtml(p: P.PlayerData): string {
  const cells: [string, string][] = [
    ['Attack', `${P.attack(p)}`], ['Magic attack', `${P.magicAttack(p)}`], ['Defense', `${P.defense(p)}`],
    ['Max HP', `${P.maxHp(p)}`], ['Max MP', `${P.maxMp(p)}`], ['Crit', `${P.critChance(p).toFixed(1)}%`],
    ['Accuracy', P.accuracy(p).toFixed(1)], ['Evasion', P.evasion(p).toFixed(1)], ['MP regen', `${P.mpRegenPerSec(p).toFixed(2)}/s`],
    ['Attack speed', `${(P.attackIntervalMs(p) / 1000).toFixed(2)}s`],
  ];
  return `<div class="derived-grid">${cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
}
