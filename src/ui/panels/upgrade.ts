/** v0.5.13: Calden's Gear Upgrade window (opened from his training window; v0.5.34: Wren's too). Lists owned gear, next cost, have / need. */
import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import { displayName } from '../../systems/Gear';
import * as U from '../../systems/Upgrade';
import { iconUrl } from '../../art/sprites';
import { esc, hint } from '../Hud';
import { reqBox } from '../req';

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;

export function renderUpgrade(vendor: 'Calden' | 'Wren' | 'Torin' = 'Calden'): void {
  const p = Game.player;
  const pieces = Object.values(p.gearItems).filter((g) => !U.cannotUpgrade(g) || U.levelOf(g) > 0);
  const worn = new Set(Object.values(p.equipment));
  const rows = pieces.map((g) => {
    const plan = U.planFor(p, g);
    const cls = plan?.ok ? '' : ' dim';
    const tail = plan ? `→ +${plan.to}` : 'MAX';
    return `<button class="tile t-gear${cls}" data-nav data-key="up:${g.uid}" data-upg="${g.uid}">
      <img src="${iconUrl(g.itemId)}" alt=""><span class="qty">${worn.has(g.uid) ? 'worn' : ''}</span><span class="price">${esc(tail)}</span></button>`;
  }).join('');
  $('#p-upgrade').innerHTML = `<div class="frame-title">${vendor}'s Gear Upgrade<button class="x" data-close="upgrade">×</button></div>
    <p class="muted">Up to +${U.MAX_UPGRADE}. Always works. Copper: ${p.coins}</p>
    <div class="split"><div class="grid sk">${rows || '<p class="muted">No gear to improve.</p>'}</div><div class="preview" id="upgrade-preview"></div></div>
    ${hint('←↑↓→ select · Enter upgrade · Esc close')}`;
}

export function renderUpgradePreview(box: HTMLElement, el: HTMLElement): void {
  const p = Game.player;
  const g = el.dataset.upg ? p.gearItems[el.dataset.upg] : undefined;
  if (!g) { box.innerHTML = '<p class="muted">Select a piece.</p>'; return; }
  const d = DB.gear[g.itemId];
  const fam = d.family ? U.FAMILY_NAME[d.family] : 'General';
  const plan = U.planFor(p, g);
  const gain = (to: number) => {
    const s = U.stepTo(to)!;
    const bits: string[] = [];
    if (d.slot === 'weapon' && s.weapon_damage) bits.push(`+${s.weapon_damage} weapon damage${d.magic_attack ? ' and magic attack' : ''}`);
    if (d.slot !== 'weapon' && s.defense) bits.push(`+${s.defense} defense`);
    return bits.join(', ') || 'no new stat (materials only)';
  };
  const cost = plan
    ? `<div class="pv-type">+${U.levelOf(g)} → +${plan.to}: ${esc(gain(plan.to))}</div>
       ${reqBox('Cost', [{ ok: plan.copperOk, name: 'Copper', have: p.coins, need: plan.copper }, ...plan.lines.map((l) => ({ ok: l.ok, name: l.name, have: l.have, need: l.need }))])}
       ${plan.ok ? `<div class="pv-btns"><button data-upg="${g.uid}">Upgrade</button></div>` : ''}
       <div class="pv-act">${plan.ok ? 'Enter: upgrade' : 'Not enough yet'}</div>`
    : `<p class="muted">${esc(U.cannotUpgrade(g) ?? '')}</p>`;
  box.innerHTML = `<div class="pv-name">${esc(displayName(g))}</div><div class="pv-type">${esc(fam)} family</div>${cost}`;
}
