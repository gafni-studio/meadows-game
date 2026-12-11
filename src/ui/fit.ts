import { SCREEN_W, SCREEN_H } from '../view';

/** v0.4.0: scale and centre the DOM UI (#ui, 1920x1080) to match the FIT-scaled canvas. */
export function fitUi(): void {
  const ui = document.getElementById('ui');
  if (!ui) return;
  const apply = () => {
    const s = Math.min(window.innerWidth / SCREEN_W, window.innerHeight / SCREEN_H);
    ui.style.transform = `translate(${(window.innerWidth - SCREEN_W * s) / 2}px, ${(window.innerHeight - SCREEN_H * s) / 2}px) scale(${s})`;
  };
  apply();
  window.addEventListener('resize', apply);
}
