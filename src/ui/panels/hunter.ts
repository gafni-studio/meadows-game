/** v0.5.53: the Hunter tree (a tab in the Skills window): Wren's passives as one path, trained over time, with the slot of the next tree. */
import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import { owned } from '../../systems/Player';
import { iconUrl } from '../../art/sprites';
import * as Pa from '../../systems/Passives';
import { esc } from '../Hud';
import { reqBox } from '../req';

const NW = 100, NH = 118, GX = 134, PAD = 10;

/** The tree: Nature Tracking -> Elemental Tracking -> Hunter's Luck, then a dashed slot for the next passive tree. */
export function hunterTreeHtml(): string {
  const p = Game.player;
  const nodes = Pa.liveNodes();
  const px = (c: number) => PAD + c * GX;
  const mid = (c: number) => ({ rx: px(c) + NW, lx: px(c), y: PAD + NH / 2 });
  const lines: string[] = [];
  const out: string[] = [];
  nodes.forEach((n, c) => {
    if (c > 0) {
      const a = mid(c - 1), b = mid(c);
      lines.push(`<path class="ln fam-nature${Pa.rankOf(p, nodes[c - 1].id) > 0 ? ' lit' : ''}" d="M ${a.rx} ${a.y} L ${b.lx} ${b.y}"/>`);
    }
    const r = Pa.rankOf(p, n.id), max = n.max_rank ?? 10;
    const busy = p.huntUpgrade;
    const up = busy?.nodeId === n.id;
    const costs = r < max ? Pa.nextCost(n.id, r + 1) : [];
    const afford = costs.length > 0 && costs.every((x) => (x.itemId === 'copper_coin' ? p.coins : owned(p, x.itemId)) >= x.qty);
    const label = up ? '…' : r > 0 ? `${r}/${max}` : afford ? 'Learn' : 'Need items';
    out.push(`<button class="pnode st-${r > 0 ? 'trained' : 'available'} fam-nature${!afford && r < max && !up ? ' poor' : ''}${up ? ' ready' : ''}" style="left:${px(c)}px;top:${PAD}px" data-nav data-key="pn:${n.id}" data-node="${n.id}" data-mode="passive"${!busy && afford && r < max ? ` data-upgrade="${n.id}"` : ''}>
      <span class="pn-ico"><img src="art/skills-chibi/${n.id}.png" alt=""></span><span class="pn-name">${esc(n.name)}</span><span class="pn-state">${label}</span><span class="pn-fam">Hunter</span></button>`);
  });
  // room for the fourth passive tree
  const last = nodes.length - 1, a = mid(last), b = mid(nodes.length);
  lines.push(`<path class="ln future fam-nature" d="M ${a.rx} ${a.y} L ${b.lx} ${b.y}"/>`);
  out.push(`<div class="pnode future fam-nature" style="left:${px(nodes.length)}px;top:${PAD}px"><span class="pn-q">?</span><span class="pn-name">New tree · Lv ${Pa.NEXT_TREE_LEVEL}</span></div>`);
  const W = px(nodes.length) + NW + PAD, H = PAD + NH + PAD;
  return `<div class="pathtree" style="width:${W}px;height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${lines.join('')}</svg>${out.join('')}</div>`;
}

export function hunterLead(): string {
  return `Passives: Tracking raises category drop rates; Hunter's Luck is ${Math.round(Pa.luckChance(Game.player) * 100)}% for a bonus roll on every kill. Trained over time, one at a time.`;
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
  const up = p.huntUpgrade;
  const act = r >= max ? 'Max rank' : up ? (up.nodeId === n.id ? `Training — ${Pa.formatDur(Pa.remainingMs(p))}` : 'Another passive is training') : 'Enter: start training';
  box.innerHTML = `<div class="pv-name">${esc(n.name)}</div>
    <div class="pv-type">Hunter · passive · rank ${r}/${max}</div>
    <p>${esc(Pa.flavor(n))}</p>
    <div class="pv-eff">${esc(Pa.preview(p, n.id))}</div>
    ${r < max ? reqBox(`Cost for rank ${r + 1} · ${Pa.formatDur(Pa.upgradeMinutes(r + 1) * 60000)} to finish`, rows) : ''}
    ${r < max && !up && rows.every((c) => c.ok) ? `<div class="pv-btns"><button data-upgrade="${n.id}">Train</button></div>` : ''}
    <div class="pv-act">${act}</div>`;
}
