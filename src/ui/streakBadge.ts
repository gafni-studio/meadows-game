/** v0.5.10: the subtle kill-streak badge under the HUD bars, and the brief XP-bar flash on every kill. Both are event driven. */
import { Game } from '../systems/GameState';
import { STREAK } from '../systems/Streak';

export function initStreakBadge(): void {
  const badge = document.createElement('div');
  badge.id = 'streak';
  document.getElementById('hud')?.appendChild(badge);
  let fade = 0, flash = 0;
  Game.events.on('streak', (n: number, pct: number) => {
    if (!pct) return; // a streak below its start shows nothing
    badge.textContent = `Streak ×${n} · +${pct}% XP`;
    badge.classList.add('on');
    clearTimeout(fade);
    fade = window.setTimeout(() => badge.classList.remove('on'), STREAK.fadeMs);
  });
  Game.events.on('xpgain', () => {
    const bar = document.querySelector('#hud .xp');
    if (!bar) return;
    bar.classList.add('flash');
    clearTimeout(flash);
    flash = window.setTimeout(() => bar.classList.remove('flash'), 350);
  });
}
