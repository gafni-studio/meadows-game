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
  const place = (cx: number, cy: number) => {
    const r = ui.getBoundingClientRect();
    const s = r.width / ui.offsetWidth || 1;
    let x = (cx - r.left) / s + 18, y = (cy - r.top) / s + 14;
    x = Math.min(x, ui.offsetWidth - tip.offsetWidth - 8);
    y = Math.min(y, ui.offsetHeight - tip.offsetHeight - 8);
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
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
    place(e.clientX, e.clientY);
  });
  document.addEventListener('mousemove', (e) => { if (current && !tip.hidden) place(e.clientX, e.clientY); });
  document.addEventListener('mouseout', (e) => {
    if (current && !(e.relatedTarget as HTMLElement | null)?.closest?.('[data-nav]')) hide();
  });
  // A re-render replaces the hovered element: drop the tooltip rather than show a stale one.
  document.addEventListener('mousedown', hide);
}
