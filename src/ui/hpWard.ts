import { Game } from '../systems/GameState';

/**
 * #232: the Mana Shield left, drawn as a blue chunk right after the HP fill on the HUD HP bar
 * (over the right end of the fill when HP is too full for it to fit, so it shows at full HP too).
 * Kept out of Hud.ts (already large). Only writes the DOM when the chunk changes.
 */
let last = '';

export function paintWard(bar: HTMLElement, hp: number, maxHp: number) {
  const ward = Game.manaShield > 0 && (Game.buffs.mana_shield ?? 0) > Date.now() ? Game.manaShield : 0;
  const from = Math.max(0, Math.min(1, hp / maxHp));
  // the chunk keeps its true size (shrinks only as the shield is absorbed); it slides left over the fill when needed
  const size = Math.max(0, Math.min(1, ward / maxHp));
  const left = Math.min(from, 1 - size);
  const key = ward > 0 ? `${Math.round(left * 1000)}|${Math.round(size * 1000)}` : '';
  if (key === last) return;
  last = key;
  let el = bar.querySelector<HTMLElement>('.ward');
  if (!el) { el = document.createElement('b'); el.className = 'ward'; bar.insertBefore(el, bar.lastElementChild); }
  el.hidden = !key;
  el.style.left = `${left * 100}%`;
  el.style.width = `${size * 100}%`;
}
