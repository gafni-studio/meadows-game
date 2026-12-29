/** v0.5.53: the Hunter tree (a tab in the Skills window): Wren's passives as one path, trained over time, with the slot of the next tree. */
import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import * as P from '../../systems/Player';
import { owned } from '../../systems/Player';
import { iconUrl } from '../../art/sprites';
import * as Pa from '../../systems/Passives';
import { esc } from '../Hud';
import { reqBox, gateChips } from '../req';

const NW = 100, NH = 118, GX = 134, GY = 132, PAD = 10;
/** v0.5.84: four nodes per row (the Tracking line, then the hybrid passives), so seven nodes and the next-tree slot fit the window. */
const PER_ROW = 4;
/** #227: effect types of the v0.5.84 hybrid passives (Light Footed, Spot Weakness, Hunter's Spirit): independent nodes. */
const HYBRID = new Set(['cooldown', 'melee_int', 'melee_spi']);

/** The tree: Nature -> Elemental -> Spiritual Tracking -> Hunter's Luck, then Light Footed -> Spot Weakness -> Hunter's Spirit and a dashed slot for the next passive tree. */
export function hunterTreeHtml(): string {
  const p = Game.player;
  const nodes = Pa.liveNodes();
  const cr = (i: number) => ({ c: i % PER_ROW, r: Math.floor(i / PER_ROW) });
  const px = (i: number) => PAD + cr(i).c * GX, py = (i: number) => PAD + cr(i).r * GY;
  /** A link from node i-1 to node i: straight along a row, an S-curve from the end of one row down to the start of the next. */
  const link = (i: number, cls: string) => {
    const ax = px(i - 1) + NW, ay = py(i - 1) + NH / 2, bx = px(i), by = py(i) + NH / 2;
    if (cr(i).r === cr(i - 1).r) return `<path class="${cls}" d="M ${ax} ${ay} L ${bx} ${by}"/>`;
    const top = py(i - 1) + NH, bot = py(i), cx = px(i - 1) + NW / 2, midY = (top + bot) / 2;
    return `<path class="${cls}" d="M ${cx} ${top} C ${cx} ${midY}, ${bx + NW / 2} ${midY}, ${bx + NW / 2} ${bot}"/>`;
  };
  const lines: string[] = [];
  const out: string[] = [];
  nodes.forEach((n, i) => {
    // #227: only the Tracking line is a chain; the hybrid passives (and the next-tree slot) stand alone, so no connector to them
    if (i > 0 && !HYBRID.has(n.effect_type)) lines.push(link(i, `ln fam-nature${Pa.rankOf(p, nodes[i - 1].id) > 0 ? ' lit' : ''}`));
    const r = Pa.rankOf(p, n.id), max = n.max_rank ?? 10;
    const costs = r < max ? Pa.nextCost(n.id, r + 1) : [];
    const afford = costs.length > 0 && costs.every((x) => (x.itemId === 'copper_coin' ? p.coins : owned(p, x.itemId)) >= x.qty);
    // v0.5.84: level / attribute gate as chips; unmet = locked (untrained) or dimmed and inactive (trained)
    const gate = Pa.gateOf(n.id);
    const gateOk = !Pa.lockReason(p, n.id);
    const label = r > 0 ? `${r}/${max}` : !gateOk ? 'Locked' : afford ? 'Learn' : 'Need items';
    const st = r > 0 ? 'trained' : gateOk ? 'available' : 'locked';
    const can = afford && r < max && gateOk;
    out.push(`<button class="pnode st-${st} fam-nature${!afford && r < max && gateOk ? ' poor' : ''}${r > 0 && !gateOk ? ' gated' : ''}" style="left:${px(i)}px;top:${py(i)}px" data-nav data-key="pn:${n.id}" data-node="${n.id}" data-mode="passive"${can ? ` data-upgrade="${n.id}"` : ''}>
      <span class="pn-ico"><img src="art/skills-chibi/${n.id}.png" alt=""></span><span class="pn-name${n.name.length >= 13 ? ' long' : ''}">${esc(n.name)}</span><span class="pn-state">${label}</span>${gate ? gateChips(gate, p) : '<span class="pn-fam">Hunter</span>'}</button>`);
  });
  // room for the fourth passive tree
  const k = nodes.length;
  out.push(`<div class="pnode future fam-nature" style="left:${px(k)}px;top:${py(k)}px"><span class="pn-q">?</span><span class="pn-name">New tree · Lv ${Pa.NEXT_TREE_LEVEL}</span></div>`);
  const W = PAD + (PER_ROW - 1) * GX + NW + PAD, H = PAD + cr(k).r * GY + NH + PAD;
  return `<div class="pathtree" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${lines.join('')}</svg>${out.join('')}</div>`;
}


export function renderHunterPreview(box: HTMLElement, el: HTMLElement): void {
  const n = el.dataset.node ? Pa.node(el.dataset.node) : undefined;
  if (!n) { box.innerHTML = '<p class="muted">Select a passive.</p>'; return; }
  const p = Game.player;
  const r = Pa.rankOf(p, n.id), max = n.max_rank ?? 10;
  const costs = r < max ? Pa.nextCost(n.id, r + 1) : [];
  const rows = costs.map((c) => {
    const have = c.itemId === 'copper_coin' ? p.coins : owned(p, c.itemId);
    return { ok: have >= c.qty, name: c.itemId === 'copper_coin' ? 'Copper' : DB.items[c.itemId]?.name ?? c.itemId, have, need: c.qty, icon: iconUrl(c.itemId) || undefined };
  });
  const why = Pa.lockReason(p, n.id); // v0.5.84: level / attribute gate
  const gate = Pa.gateOf(n.id);
  // #227: a gate reason is already the "Requires" chips; say only Inactive (trained) or nothing (locked)
  const gateOnly = !!gate && why === P.gateReason(p, gate);
  const act = why ? (gateOnly ? (r > 0 ? '<span class="warn">Inactive</span>' : '') : `<span class="warn">${r > 0 ? 'Inactive · ' : ''}${esc(why)}</span>`) : r >= max ? 'Max rank' : rows.every((c) => c.ok) ? 'Enter: train' : 'Missing materials';
  box.innerHTML = `<div class="pv-name">${esc(n.name)}</div>
    <div class="pv-type">Hunter · passive · rank ${r}/${max}</div>
    ${gate ? `<div class="pv-gate">Requires ${gateChips(gate, p, 'pv-req')}</div>` : ''}
    <p>${esc(Pa.flavor(n))}</p>
    <div class="pv-eff">${esc(Pa.preview(p, n.id))}</div>
    ${r < max ? reqBox(`Cost for rank ${r + 1}`, rows) : ''}
    ${r < max && rows.every((c) => c.ok) && !why ? `<div class="pv-btns"><button data-upgrade="${n.id}">Train</button></div>` : ''}
    <div class="pv-act">${act}</div>`;
}
