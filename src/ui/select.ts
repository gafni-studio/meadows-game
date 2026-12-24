/**
 * v0.5.16: the one list-selection behaviour every menu shares (inventory, shop, Paths, journal, ...).
 *  - click or the arrow keys SELECT; the selection is sticky (Hud.sel) and the detail pane shows it;
 *  - hovering only shows a floating tooltip of the hovered entry, it never moves the selection;
 *  - acting (use, buy, train) is a separate button or Enter.
 * Windows without a detail pane (pause, confirm, drop, dialog) keep plain hover-to-select buttons.
 */

/** Panels whose entries have a detail pane and so get the sticky selection plus hover tooltip. */
export const LIST_PANELS = new Set(['inventory', 'storage', 'shop', 'skills', 'journal', 'passives', 'exchange', 'upgrade']);

/** Elements that are controls (tabs, close, plain actions), not list entries: no tooltip for them. */
const CONTROL = '[data-tab],[data-ptab],[data-invtab],[data-tree],[data-close],[data-act],[data-farmx]';

export interface ListSelectHost {
  /** The data-key currently selected in a panel. */
  selected(panel: string): string | undefined;
  /** Fill `box` with the preview of `el` (the same renderer the detail pane uses). */
  renderInto(panel: string, box: HTMLElement, el: HTMLElement): void;
  /** Old behaviour for panels without a detail pane: hover moves the selection. */
  hoverSelect(panel: string, el: HTMLElement): void;
}

/** Wire hover handling once. Returns nothing; the tooltip lives in #ui and ignores the pointer. */
export function installListSelect(host: ListSelectHost): void {
  const ui = document.getElementById('ui')!;
  const tip = document.createElement('div');
  tip.id = 'hover-tip';
  tip.className = 'preview';
  tip.hidden = true;
  ui.appendChild(tip);
  let current: HTMLElement | null = null;

  const hide = () => { tip.hidden = true; current = null; };
  /** #ui is scaled to fit the window: convert client px to its own layout px. */
  const place = (cx: number, cy: number, el: HTMLElement) => {
    const r = ui.getBoundingClientRect();
    const s = r.width / ui.offsetWidth || 1;
    const W = ui.offsetWidth, H = ui.offsetHeight, w = tip.offsetWidth, h = tip.offsetHeight;
    const px = (cx - r.left) / s, py = (cy - r.top) / s;
    const clamp = (v: number, max: number) => Math.max(8, Math.min(v, max - 8));
    // The selected entry's detail pane must stay readable: try the four sides of the cursor, keep the first that misses it.
    const pv = el.closest('.panel')?.querySelector('.preview') as HTMLElement | null;
    const pr = pv && !pv.hidden ? pv.getBoundingClientRect() : null;
    const box = pr && { l: (pr.left - r.left) / s, t: (pr.top - r.top) / s, r: (pr.right - r.left) / s, b: (pr.bottom - r.top) / s };
    const hit = (x: number, y: number) => !!box && x < box.r && x + w > box.l && y < box.b && y + h > box.t;
    const cand: [number, number][] = [[px + 18, py + 14], [px - w - 18, py + 14], [px + 18, py - h - 14], [px - w - 18, py - h - 14]];
    let pos: [number, number] | undefined;
    for (const [x, y] of cand) {
      const c: [number, number] = [clamp(x, W - w + 8), clamp(y, H - h + 8)];
      if (!hit(c[0], c[1])) { pos = c; break; }
    }
    // Last resort: slide beside the pane (left of it, else right) at the cursor height.
    if (!pos && box) pos = [clamp(box.l - w - 8 >= 8 ? box.l - w - 8 : box.r + 8, W - w + 8), clamp(py, H - h + 8)];
    pos ??= [clamp(cand[0][0], W - w + 8), clamp(cand[0][1], H - h + 8)];
    tip.style.left = `${pos[0]}px`;
    tip.style.top = `${pos[1]}px`;
  };

  document.addEventListener('mouseover', (e) => {
    const el = (e.target as HTMLElement).closest('[data-nav]') as HTMLElement | null;
    const panel = el?.closest('.panel')?.id.replace('p-', '');
    if (!el || !panel) { if (current) hide(); return; }
    if (!LIST_PANELS.has(panel)) { host.hoverSelect(panel, el); return; }
    // Controls, empty slots and the already selected entry need no tooltip (the detail pane covers them).
    const emptyTile = el.classList.contains('tile') && el.dataset.item === '' && !el.dataset.slot;
    if (el.matches(CONTROL) || emptyTile || el.dataset.key === host.selected(panel)) { hide(); return; }
    tip.innerHTML = '';
    host.renderInto(panel, tip, el);
    if (!tip.innerHTML.trim()) { hide(); return; }
    current = el;
    tip.hidden = false;
    place(e.clientX, e.clientY, el);
  });
  document.addEventListener('mousemove', (e) => { if (current && !tip.hidden) place(e.clientX, e.clientY, current); });
  document.addEventListener('mouseout', (e) => {
    if (current && !(e.relatedTarget as HTMLElement | null)?.closest?.('[data-nav]')) hide();
  });
  // A re-render replaces the hovered element: drop the tooltip rather than show a stale one.
  document.addEventListener('mousedown', hide);
}
