import { Game } from '../systems/GameState';

/**
 * #232: the Mana Shield left, drawn as a blue chunk right after the HP fill on the HUD HP bar.
 * Kept out of Hud.ts (already large). Only writes the DOM when the chunk changes.
 */
let last = '';

export function paintWard(bar: HTMLElement, hp: number, maxHp: number) {
  const ward = Game.manaShield > 0 && (Game.buffs.mana_shield ?? 0) > Date.now() ? Game.manaShield : 0;
  const from = Math.max(0, Math.min(1, hp / maxHp));
  const size = Math.min(1 - from, ward / maxHp);
  const key = ward > 0 ? `${Math.round(from * 1000)}|${Math.round(size * 1000)}` : '';
  if (key === last) return;
  last = key;
  let el = bar.querySelector<HTMLElement>('.ward');
  if (!el) { el = document.createElement('b'); el.className = 'ward'; bar.insertBefore(el, bar.lastElementChild); }
  el.hidden = !key;
  el.style.left = `${from * 100}%`;
  el.style.width = `${size * 100}%`;
}
