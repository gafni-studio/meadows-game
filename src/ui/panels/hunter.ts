/** v0.5.53: the Hunter tree (a tab in the Skills window): Wren's passives, with the slot of the next tree. v0.5.89: rooted at Hunter's Luck, two paths. */
import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import * as P from '../../systems/Player';
import { owned } from '../../systems/Player';
import { iconUrl } from '../../art/sprites';
import * as Pa from '../../systems/Passives';
import { esc } from '../Hud';
import { reqBox, gateChips } from '../req';

const NW = 100, NH = 118, GX = 134, GY = 132, PAD = 10;

/**
 * v0.5.89: a real tree. Hunter's Luck (the root) sits on the left between two rows; the Tracking line (Nature -> Elemental -> Spiritual)
 * runs along the top row, Light Footed -> Spot Weakness -> Hunter's Spirit and the dashed next-tree slot along the bottom one.
 * v0.5.96 (#273): on the bottom row only Light Footed is linked; Spot Weakness and Hunter's Spirit stand alone.
 */
export function hunterTreeHtml(): string {
  const p = Game.player;
  const pos: Record<string, { x: number; y: number }> = { [Pa.HUNTER_NODES[0]]: { x: PAD, y: PAD + GY / 2 } };
  Pa.HUNTER_PATHS.forEach((row, r) => row.forEach((id, c) => { pos[id] = { x: PAD + (c + 1) * GX, y: PAD + r * GY }; }));
  const lastRow = Pa.HUNTER_PATHS.length - 1;
  const future = { x: PAD + (Pa.HUNTER_PATHS[lastRow].length + 1) * GX, y: PAD + lastRow * GY };
  // #262 (v0.5.93): the root's links leave as one trunk that forks (a dot) into the two branches, so the split reads at a glance
  const root = pos[Pa.HUNTER_NODES[0]];
  const fork = { x: root.x + NW + 12, y: root.y + NH / 2 };
  /** Right edge of a to left edge of b: straight along a row; from the root, trunk to the fork and an S-curve out to each row.
   *  Each link is drawn twice: a dark casing under the coloured line, so it shows on the parchment. */
  const link = (a: { x: number; y: number }, b: { x: number; y: number }, cls: string) => {
    const fromRoot = a === root;
    const ax = fromRoot ? fork.x : a.x + NW, ay = a.y + NH / 2, bx = b.x, by = b.y + NH / 2, cx = (ax + bx) / 2;
    const d = `${fromRoot ? `M ${root.x + NW} ${ay} L ${ax} ${ay} ` : `M ${ax} ${ay} `}C ${cx} ${ay}, ${cx} ${by}, ${bx} ${by}`;
    return `<path class="${cls} case" d="${d}"/><path class="${cls}" d="${d}"/>`;
  };
  const lines: string[] = [];
  const out: string[] = [];
  for (const n of Pa.liveNodes()) {
    const at = pos[n.id];
    if (!at) continue;
    const prev = Pa.HUNTER_PREV[n.id];
    if (prev && pos[prev]) lines.push(link(pos[prev], at, `ln fam-nature${Pa.rankOf(p, prev) > 0 ? ' lit' : ''}`));
    const r = Pa.rankOf(p, n.id), max = n.max_rank ?? 10;
    const costs = r < max ? Pa.nextCost(n.id, r + 1) : [];
    const afford = costs.length > 0 && costs.every((x) => (x.itemId === 'copper_coin' ? p.coins : owned(p, x.itemId)) >= x.qty);
    // v0.5.84: level / attribute gate as chips; unmet = locked (untrained) or dimmed and inactive (trained)
    // v0.5.89: a missing previous node blocks training only; a learned node stays lit and working (old saves)
    const gate = Pa.gateOf(n.id);
    const open = !Pa.lockReason(p, n.id);
    const inactive = r > 0 && Pa.activeRank(p, n.id) === 0;
    const label = r > 0 ? `${r}/${max}` : !open ? 'Locked' : afford ? 'Learn' : 'Need items';
    const st = r > 0 ? 'trained' : open ? 'available' : 'locked';
    const can = afford && r < max && open;
    const isRoot = n.id === Pa.HUNTER_NODES[0]; // v0.5.96 (#273): styled as the root, but no "Root" label
    out.push(`<button class="pnode st-${st} fam-nature${isRoot ? ' root' : ''}${!afford && r < max && open ? ' poor' : ''}${inactive ? ' gated' : ''}" style="left:${at.x}px;top:${at.y}px" data-nav data-key="pn:${n.id}" data-node="${n.id}" data-mode="passive"${can ? ` data-upgrade="${n.id}"` : ''}>
      <span class="pn-ico"><img src="art/skills-chibi/${n.id}.png" alt=""></span><span class="pn-name${n.name.length >= 13 ? ' long' : ''}">${esc(n.name)}</span><span class="pn-state">${label}</span>${gate ? gateChips(gate, p) : '<span class="pn-fam">Hunter</span>'}</button>`);
  }
  // room for the fourth passive tree, at the end of the bottom path; v0.5.96: no dashed line from a standalone node
  const tail = Pa.HUNTER_PATHS[lastRow][Pa.HUNTER_PATHS[lastRow].length - 1];
  if (!Pa.HUNTER_STANDALONE.includes(tail)) lines.push(link(pos[tail], future, 'ln future fam-nature'));
  const rootLit = Pa.rankOf(p, Pa.HUNTER_NODES[0]) > 0;
  lines.push(`<circle class="fork${rootLit ? ' lit' : ''}" cx="${fork.x}" cy="${fork.y}" r="6"/>`);
  out.push(`<div class="pnode future fam-nature" style="left:${future.x}px;top:${future.y}px"><span class="pn-q">?</span><span class="pn-name">New tree · Lv ${Pa.NEXT_TREE_LEVEL}</span></div>`);
  const W = future.x + NW + PAD, H = PAD + lastRow * GY + NH + PAD;
  return `<div class="pathtree htree" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${lines.join('')}</svg>${out.join('')}</div>`;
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
  const prev = Pa.HUNTER_PREV[n.id] ? Pa.node(Pa.HUNTER_PREV[n.id]) : undefined;
  // #227: a gate reason is already the "Requires" chips; say only Inactive (trained) or nothing (locked)
  const gateOnly = !!gate && why === P.gateReason(p, gate);
  const inactive = r > 0 && Pa.activeRank(p, n.id) === 0; // v0.5.89: a missing previous node never turns a learned rank off
  const prevWhy = !!prev && why === Pa.prevReason(p, n.id); // v0.5.96: the "Needs X" line says it; no second "Learn X first"
  const act = why ? (prevWhy ? (inactive ? '<span class="warn">Inactive</span>' : '') : gateOnly ? (inactive ? '<span class="warn">Inactive</span>' : '') : `<span class="warn">${inactive ? 'Inactive · ' : ''}${esc(why)}</span>`) : r >= max ? 'Max rank' : rows.every((c) => c.ok) ? 'Enter: train' : 'Missing materials';
  box.innerHTML = `<div class="pv-name">${esc(n.name)}</div>
    <div class="pv-type">Hunter · passive · rank ${r}/${max}</div>
    ${prev ? (Pa.rankOf(p, prev.id) > 0 ? `<div class="pv-chain">Needs ${esc(prev.name)} ✓</div>` : `<div class="pv-chain"><span class="warn">Needs ${esc(prev.name)}</span></div>`) : n.id === Pa.HUNTER_NODES[0] ? '<div class="pv-chain">Root of the tree</div>' : ''}
    ${gate ? `<div class="pv-gate">Requires ${gateChips(gate, p, 'pv-req')}</div>` : ''}
    <p>${esc(Pa.flavor(n))}</p>
    <div class="pv-eff">${esc(Pa.preview(p, n.id))}</div>${Pa.hybridNow(p, n.id) ? `<div class="pv-now">${esc(Pa.hybridNow(p, n.id))}</div>` : ''}
    ${r < max ? reqBox(`Cost for rank ${r + 1}`, rows) : ''}
    ${r < max && rows.every((c) => c.ok) && !why ? `<div class="pv-btns"><button data-upgrade="${n.id}">Train</button></div>` : ''}
    <div class="pv-act">${act}</div>`;
}
