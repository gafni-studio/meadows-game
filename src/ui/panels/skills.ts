/** The Paths window (K): tabs, equip bar, the skill tree and the selected skill's preview (moved out of Hud). */
import { DB, descOf } from '../../data/db';
import { Game } from '../../systems/GameState';
import { owned, gateReason } from '../../systems/Player';
import { iconUrl, skillIconUrl } from '../../art/sprites';
import * as Sk from '../../systems/Skills';
import { GROUP_SLOTS } from '../../systems/Bar';
import { slotKey } from '../../systems/Keybinds';
import * as Q from '../../systems/Quests';
import * as Farm from '../../systems/Farm';
import * as Pa from '../../systems/Passives';
import { hunterTreeHtml, renderHunterPreview } from './hunter';
import { esc } from '../Hud';
import { menuTabsHtml } from '../menuTabs';
import { gateChips, type Req } from '../req';
import type { Hud } from '../Hud';

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;

export function renderSkills(hud: Hud) {
  const p = Game.player;
  const FAMILY: Record<string, string> = { basic: 'Basic', nature: 'Nature', elemental: 'Elemental', spiritual: 'Spirit' };
  // v0.2.9: a Path's tree is hidden until its Path quest is done; a tab you have not earned does not exist.
  // v0.5.24: Calden's menu is the Warrior Path only (the Magician tab lives with Tamsin and the K window).
  const paths = Sk.PATHS.filter((x) => Q.pathRevealed(p, x.id) && !(hud.atCalden && x.id === 'magician'));
  // v0.5.53: the Hunter tree is the last tab once Wren has taught it (hidden at Calden's bench)
  const hunter = Pa.hunterUnlocked(p) && !hud.atCalden;
  if (!paths.length && !hunter) {
    $('#p-skills').classList.add('empty');
    $('#p-skills').innerHTML = `<div class="frame-title">Skills<button class="x" data-close="skills">×</button></div>${menuTabsHtml('skills')}
      <p class="path-none">Calden in Sunfield can set you on a Path.</p>`;
    return;
  }
  $('#p-skills').classList.remove('empty');
  const onHunter = hunter && (hud.pathTab === 'hunter' || !paths.length);
  const path = paths.find((x) => x.id === hud.pathTab) ?? paths[0];
  hud.pathTab = onHunter ? 'hunter' : path.id;
  const tabs = paths.map((x) => `<button data-nav data-key="ptab:${x.id}" data-ptab="${x.id}" class="${!onHunter && x.id === path.id ? 'on' : ''}">${esc(x.name)}</button>`).join('')
    + (hunter ? `<button data-nav data-key="ptab:hunter" data-ptab="hunter" class="${onHunter ? 'on' : ''}">Hunter Path</button>` : '');
  if (onHunter) {
    Pa.settle(p, Date.now(), true);
    $('#p-skills').innerHTML = `<div class="frame-title">Skills<button class="x" data-close="skills">×</button></div>${menuTabsHtml('skills')}
      <div class="tabs">${tabs}</div>
      <div class="split paths"><div class="treewrap">${hunterTreeHtml()}</div><div class="preview" id="skills-preview"></div></div>`;
    return;
  }
  // equip slots: attacks and buffs (consumables are bound from the bag)
  const bar = Sk.barOf(p);
  const slotHtml = (i: number) => {
    const id = bar[i];
    const sk = id ? DB.skills[id] : null;
    return `<span class="eq-slot${sk ? ' full' : ''}"><kbd>${slotKey(i)}</kbd>${sk ? `<img src="${skillIconUrl(sk.id)}" alt=""><span class="eq-name">${esc(sk.name)}</span>` : '<span class="eq-name empty">empty</span>'}</span>`;
  };
  const equip = `<div class="equipbar"><div class="eq-group"><span class="eq-label">Attack</span>${GROUP_SLOTS.attack.map(slotHtml).join('')}</div>
    <div class="eq-group"><span class="eq-label">Buff</span>${GROUP_SLOTS.buff.map(slotHtml).join('')}</div></div>`;
  let tree = '';
  const layout = Sk.TREE_LAYOUT[path.id];
  if (!layout) {
    tree = `<div class="path-soon"><b>${esc(path.name)}</b><p>${esc(path.description)}</p></div>`;
  } else {
    const NW = 100, NH = 118, GX = 134, GY = 132, PAD = 10; // v0.5.42: roomier nodes for larger text
    const px = (c: number) => PAD + c * GX, py = (r: number) => PAD + r * GY;
    const lines: string[] = [];
    const nodes: string[] = [];
    let maxC = 0, maxR = 0;
    const mid = (c: number, r: number) => ({ rx: px(c) + NW, lx: px(c), y: py(r) + NH / 2 });
    /** A connector from node a to node b: side to side across columns; v0.5.89: bottom to top within one column (Chain Spark -> Elementalist). */
    const link = (ac: number, ar: number, bc: number, br: number, cls: string) => {
      if (ac === bc) {
        const x = px(ac) + NW / 2, y0 = ar < br ? py(ar) + NH : py(ar), y1 = ar < br ? py(br) : py(br) + NH;
        return `<path class="${cls}" d="M ${x} ${y0} L ${x} ${y1}"/>`;
      }
      const a = mid(ac, ar), b = mid(bc, br), cx = (a.rx + b.lx) / 2;
      return `<path class="${cls}" d="M ${a.rx} ${a.y} C ${cx} ${a.y}, ${cx} ${b.y}, ${b.lx} ${b.y}"/>`;
    };
    for (const sk of Sk.pathSkills(path.id)) {
      const pos = layout.nodes[sk.id];
      if (!pos) continue;
      maxC = Math.max(maxC, pos.c); maxR = Math.max(maxR, pos.r);
      const prev = Sk.prevOf(sk);
      if (prev && layout.nodes[prev.id]) {
        const from = layout.nodes[prev.id];
        lines.push(link(from.c, from.r, pos.c, pos.r, `ln fam-${sk.branch}${Sk.known(p, prev.id) ? ' lit' : ''}`));
      }
    }
    for (const f of layout.future) {
      const from = layout.nodes[f.from];
      if (!from) continue;
      maxC = Math.max(maxC, f.c); maxR = Math.max(maxR, f.r);
      lines.push(link(from.c, from.r, f.c, f.r, `ln future fam-${f.family}`));
      nodes.push(`<div class="pnode future fam-${f.family}" style="left:${px(f.c)}px;top:${py(f.r)}px"><span class="pn-q">?</span><span class="pn-name">${esc(f.label)}</span></div>`);
    }
    for (const sk of Sk.pathSkills(path.id)) {
      const pos = layout.nodes[sk.id];
      if (!pos) continue;
      const r = Sk.rankOf(p, sk.id);
      const st = Sk.nodeState(p, sk);
      const max = sk.max_rank ?? 5;
      const costs = r < max ? Sk.nextCost(sk.id, r + 1) : [];
      const afford = costs.length > 0 && Sk.canAfford(p, costs);
      const un = Sk.unlockStatus(p, sk);
      // v0.5.42: trained nodes show "r/max" here (no separate badge or "rank" line); untrained ones a short call to action
      const label = st === 'trained' ? `${r}/${max}` : st === 'available' ? (afford ? 'Learn' : 'Need items') : 'Locked';
      // v0.5.84: path passives are never dragged to the bar; a learned skill whose attribute gate is unmet is dimmed (inactive)
      const passive = Sk.isPassive(sk);
      const gate = Sk.skillGate(sk);
      const inactive = st === 'trained' && !Sk.gateOk(p, sk.id);
      const attr = `data-skill="${sk.id}" data-mode="${st === 'trained' && !passive ? 'skill' : passive && st === 'trained' ? 'passive' : 'locked'}"${r < max && un.ok ? ` data-trainable="${sk.id}"` : ''}`;
      // v0.3.1: glow + up-arrow when the next rank is affordable; the post-Path-quest pulse on the first skill.
      const ready = Farm.readyToTrain(p, sk.id);
      const extra = `${ready ? ' ready' : ''}${hud.highlightSkill === sk.id ? ' hl' : ''}`;
      nodes.push(`<button class="pnode st-${st} fam-${sk.branch}${st === 'available' && !afford ? ' poor' : ''}${inactive ? ' gated' : ''}${extra}" style="left:${px(pos.c)}px;top:${py(pos.r)}px" data-nav data-key="sk:${sk.id}" ${st === 'trained' && !passive && !inactive ? 'draggable="true" ' : ''}${attr}>
        ${ready ? '<span class="pn-up">▲</span>' : ''}<span class="pn-ico"><img src="${skillIconUrl(sk.id)}" alt=""></span>
        <span class="pn-name${sk.name.length >= 13 ? ' long' : ''}">${esc(sk.name)}</span><span class="pn-state">${label}</span>${bar.includes(sk.id) ? `<span class="pn-slot">${slotKey(bar.indexOf(sk.id))}</span>` : ''}${gate ? gateChips(gate, p) : `<span class="pn-fam">${FAMILY[sk.branch] ?? sk.branch}${passive ? ' · passive' : ''}</span>`}</button>`);
    }
    const W = px(maxC) + NW + PAD, Hh = py(maxR) + NH + PAD;
    tree = `<div class="pathtree" style="width:${W}px;height:${Hh}px"><svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}">${lines.join('')}</svg>${nodes.join('')}</div>`;
  }
  $('#p-skills').innerHTML = `<div class="frame-title">Skills<button class="x" data-close="skills">×</button></div>${menuTabsHtml('skills')}
    <div class="tabs">${tabs}</div>
    ${equip}
    <div class="split paths"><div class="treewrap">${tree}</div><div class="preview" id="skills-preview"></div></div>
    `;
}

/** v0.5.42: skill materials as tight chips (icon, name, have / need) instead of full-width rows. */
function costChips(title: string, rows: Req[], cls = ''): string {
  return `<div class="req-box ${cls}"><div class="req-title">${esc(title)}</div><div class="cost-chips">${rows.map((r) =>
    `<span class="cchip ${r.ok ? 'ok' : 'miss'}">${r.icon ? `<img src="${r.icon}" alt="">` : ''}<span>${esc(r.name)}</span><b>${r.have}/${r.need}</b></span>`).join('')}</div></div>`;
}

export function renderSkillPreview(hud: Hud, box: HTMLElement, el: HTMLElement) {
  if (el.dataset.node) { renderHunterPreview(box, el); return; } // v0.5.53: a Hunter passive
  const id = el.dataset.skill;
  if (!id || !DB.skills[id]) { box.innerHTML = '<p class="muted">Select a skill.</p>'; return; }
  const p = Game.player;
  const sk = DB.skills[id];
  const r = Sk.rankOf(p, id);
  const known = Sk.known(p, id);
  const un = Sk.unlockStatus(p, sk);
  const max = sk.max_rank ?? 5;
  const costs = r < max ? Sk.nextCost(id, r + 1) : [];
  const costRows = costs.map((c) => {
    const have = c.itemId === 'copper_coin' ? p.coins : owned(p, c.itemId);
    const name = c.itemId === 'copper_coin' ? 'Copper' : (DB.items[c.itemId]?.name ?? c.itemId);
    const ok = have >= c.qty;
    return { ok, name, have, need: c.qty, icon: iconUrl(c.itemId) || undefined } as Req;
  });
  const passive = Sk.isPassive(sk);
  const gate = Sk.skillGate(sk);
  // #227: an unmet gate is already shown as the "Requires" chips; the footer only says Inactive (no repeated "Needs 15 STR")
  const gateOnly = !!gate && un.reason === gateReason(p, gate);
  const active = Sk.gateOk(p, id);
  const prevSk = Sk.prevOf(sk);
  // v0.5.96 (#273): an unlearned previous skill is said once, on the "Needs X" line; no second "Learn X first"
  const prevOnly = !!prevSk && !Sk.known(p, prevSk.id) && un.reason === `Learn ${prevSk.name} first`;
  const act = !un.ok ? (prevOnly ? '' : gateOnly ? (known ? '<span class="warn">Inactive</span>' : '') : `<span class="warn">${known && !active ? 'Inactive · ' : ''}${esc(un.reason ?? 'Locked')}</span>`)
    : r >= max ? 'Max rank'
    : Sk.canAfford(p, costs) ? `Enter: ${known ? 'train' : 'learn'} rank ${r + 1}` : '<span class="warn">Missing materials</span>';
  const bound = Sk.barOf(p).indexOf(id);
  const slotsHint = `${(sk.type === 'buff' ? GROUP_SLOTS.buff : GROUP_SLOTS.attack).map(slotKey).join('/')}: equip`;
  box.innerHTML = `<div class="pv-head"><img src="${skillIconUrl(id)}"><div><div class="pv-name">${esc(sk.name)}</div><div class="pv-type">${sk.branch} · ${passive ? 'passive' : sk.type === 'buff' ? 'buff' : 'attack'} · rank ${r}/${max}${bound >= 0 ? ` · slot ${slotKey(bound)}` : ''}</div></div></div>
    ${prevSk ? (Sk.known(p, prevSk.id) ? `<div class="pv-chain">Needs ${esc(prevSk.name)} ✓</div>` : `<div class="pv-chain"><span class="warn">Needs ${esc(prevSk.name)}</span></div>`) : '<div class="pv-chain">Root of the path</div>'}
    ${gate ? `<div class="pv-gate">Requires ${gateChips(gate, p, 'pv-req')}</div>` : ''}
    <p>${esc(descOf(sk))}</p>
    ${passive ? '' : `<div class="pv-eff">${esc(sk.effect)}</div>`}
    <div class="pv-eff">${esc(Sk.rankPreview(id, r))}${passive ? '' : ` · ${sk.mp_cost} MP`}</div>
    ${r < max && un.ok ? costChips(`Cost for rank ${r + 1}`, costRows, hud.highlightSkill === id ? 'hl' : '') : ''}
    ${r < max && un.ok ? `<div class="pv-btns"><button data-train="${id}" class="train${Sk.canAfford(p, costs) ? '' : ' poor'}">${known ? 'Train' : 'Learn'} rank ${r + 1}</button></div>` : ''}
    ${r < max && un.ok ? `<div class="pv-farm"><button data-farm="${id}" class="${Farm.has(p, id) ? 'on' : ''}">${Farm.has(p, id) ? '✓ On the farm list (click to remove)' : 'Add to farm list'}</button></div>` : ''}
    <div class="pv-act">${[act, known && !passive && active ? slotsHint : ''].filter(Boolean).join(' · ')}</div>`;
}
