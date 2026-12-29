/** v0.5.13: Calden's Gear Upgrade window (opened from his training window; v0.5.34: Wren's too). Lists owned gear, next cost, have / need.
 *  v0.5.94: show, don't tell: every cost row has its icon, currency is coins only (wallet and cost), no filler lines. */
import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import { displayName } from '../../systems/Gear';
import * as U from '../../systems/Upgrade';
import * as F from '../../systems/Forge';
import { iconUrl } from '../../art/sprites';
import { esc } from '../Hud';
import { reqRow, type Req } from '../req';
import { COPPER_PER_SILVER, priceHtml, walletHtml } from '../../systems/currency';

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;

/** A material row: icon, name, have / need. */
const matRow = (r: { id: string; name: string; have: number; need: number; ok: boolean }): Req => ({ ok: r.ok, name: r.name, have: r.have, need: r.need, icon: iconUrl(r.id) || undefined });
/** The Copper row, laid out like the material rows: coin in the icon column, the amount on the right where the counts
 *  sit (Silver and Copper coins only for a price of a Silver or more). The wallet sits in the header.
 *  v0.5.96 (#273): icon and amount only; the empty name span keeps the amount on the right. */
const coinRow = (ok: boolean, copper: number): string =>
  `<div class="req coin ${ok ? 'ok' : 'miss'}"><span class="req-mark">${ok ? '✓' : '✗'}</span>`
  + `<img class="req-ico" src="${iconUrl('copper_coin')}" alt="Copper"><span class="req-name"></span>`
  + `<span class="req-n">${copper >= COPPER_PER_SILVER ? priceHtml(copper, iconUrl) : copper}</span></div>`;
/** One cost box: no title (the box is the cost), the coin row first, then one row per material. */
const costBox = (head: string, rows: Req[]): string => `<div class="req-box cost">${head}${rows.map((r) => reqRow(r)).join('')}</div>`;

export function renderUpgrade(vendor: 'Calden' | 'Wren' | 'Torin' = 'Calden'): void {
  const p = Game.player;
  const pieces = Object.values(p.gearItems).filter((g) => !U.cannotUpgrade(g) || U.levelOf(g) > 0);
  const worn = new Set(Object.values(p.equipment));
  const rows = pieces.map((g) => {
    const plan = U.planFor(p, g);
    const cls = plan?.ok ? '' : ' dim';
    const tail = plan ? `→ +${plan.to}` : 'MAX';
    return `<button class="tile t-gear${cls}" data-nav data-key="up:${g.uid}" data-upg="${g.uid}">
      <img src="${iconUrl(g.itemId)}" alt=""><span class="qty"${worn.has(g.uid) ? ' title="Equipped"' : ''}>${worn.has(g.uid) ? '(E)' : ''}</span><span class="price">${esc(tail)}</span></button>`;
  }).join('');
  // v0.5.38: Torin's forge: the forge recipes come first, once Hides for the Forge is done
  const forge = vendor === 'Torin' && F.forgeOpen(p) ? F.RECIPES.map((r) => {
    const plan = F.planFor(p, r.id)!;
    // v0.5.101 (#274): while the first piece is free, every forge tile wears a gold "Free" ribbon instead of its price
    return `<button class="tile t-gear${plan.ok ? '' : ' dim'}${plan.free ? ' forge-free' : ''}" data-nav data-key="fg:${r.id}" data-forge="${r.id}">
      <img src="${iconUrl(r.itemId)}" alt=""><span class="qty">forge</span>${plan.free ? '<span class="free-ribbon">Free</span>' : `<span class="price">${priceHtml(r.copper, iconUrl)}</span>`}</button>`;
  }).join('') : '';
  $('#p-upgrade').innerHTML = `<div class="frame-title">${vendor}'s ${forge ? 'Forge &amp; ' : ''}Gear Upgrade<button class="x" data-close="upgrade">×</button></div>
    <div class="tabs"><span class="label">Up to +${U.MAX_UPGRADE}</span><span class="coins">${walletHtml(p, iconUrl)}</span></div>
    <div class="split"><div class="grid sk">${forge}${rows || (forge ? '' : '<p class="muted">No gear to improve.</p>')}</div><div class="preview" id="upgrade-preview"></div></div>`;
}

function renderForgePreview(box: HTMLElement, id: string): void {
  const p = Game.player;
  const plan = F.planFor(p, id);
  if (!plan) { box.innerHTML = '<p class="muted">Select a piece.</p>'; return; }
  const d = DB.gear[plan.recipe.itemId];
  const stat = d.weapon_damage ? `Weapon damage ${d.weapon_damage_min}-${d.weapon_damage_max}` : `Defense ${d.defense_min}-${d.defense_max}`;
  box.innerHTML = `<div class="pv-name">${esc(DB.items[plan.recipe.itemId].name)}</div><div class="pv-type">Forge · ${esc(stat)}${d.slot === 'gloves' ? ' (gloves slot)' : ''}</div>
    <p class="muted">${esc(d.description ?? "")}</p>
    ${plan.free // v0.5.101: the usual cost stays visible, struck through under a "Free" stamp
      ? `<div class="forge-free-box">${costBox(reqRow({ ok: plan.levelOk, name: 'Level', have: p.level, need: plan.recipe.level }), [])}<div class="waived">${costBox(coinRow(true, plan.recipe.copper), plan.needs.map((n) => matRow({ ...n, ok: true })))}</div><div class="free-stamp">Free</div></div>`
      : costBox(reqRow({ ok: plan.levelOk, name: 'Level', have: p.level, need: plan.recipe.level }) + coinRow(plan.copperOk, plan.recipe.copper), plan.needs.map(matRow))}
    ${plan.ok ? `<div class="pv-btns"><button data-forge="${id}">Forge</button></div>` : ''}
    <div class="pv-act">${plan.ok ? '' : 'Not enough yet'}</div>`;
}

export function renderUpgradePreview(box: HTMLElement, el: HTMLElement): void {
  const p = Game.player;
  if (el.dataset.forge) { renderForgePreview(box, el.dataset.forge); return; }
  const g = el.dataset.upg ? p.gearItems[el.dataset.upg] : undefined;
  if (!g) { box.innerHTML = '<p class="muted">Select a piece.</p>'; return; }
  const d = DB.gear[g.itemId];
  const plan = U.planFor(p, g);
  const gain = (to: number) => {
    const s = U.stepTo(to)!;
    const bits: string[] = [];
    if (d.slot === 'weapon' && s.weapon_damage) bits.push(`+${s.weapon_damage} weapon damage${d.magic_attack ? ' and magic attack' : ''}`);
    if (d.slot !== 'weapon' && s.defense) bits.push(`+${s.defense} defense`);
    return bits.join(', ');
  };
  const cost = plan
    ? `<div class="pv-type">+${U.levelOf(g)} → +${plan.to}${gain(plan.to) ? `: ${esc(gain(plan.to))}` : ''}</div>
       ${costBox(coinRow(plan.copperOk, plan.copper), plan.lines.map(matRow))}
       ${plan.ok ? `<div class="pv-btns"><button data-upg="${g.uid}">Upgrade</button></div>` : ''}
       <div class="pv-act">${plan.ok ? '' : 'Not enough yet'}</div>`
    : `<p class="muted">${esc(U.cannotUpgrade(g) ?? '')}</p>`;
  const fam = d.family ? `<div class="pv-type">${esc(U.FAMILY_NAME[d.family])}</div>` : '';
  box.innerHTML = `<div class="pv-name">${esc(displayName(g))}</div>${fam}${cost}`;
}
