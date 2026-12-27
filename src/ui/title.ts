/**
 * v0.5.3: title screen shown before the world. Continue (only when a save exists) loads it; New game starts fresh and asks
 * before erasing an existing save. A new game also arms the one-time control hint (`Game.newGameHint`, shown by the scene).
 */
import { Game } from '../systems/GameState';
import { clearSave } from '../systems/Save';
import { hint } from './Hud';

const SAVE_KEY = 'meadows.save.v1';
const hasSave = () => { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } };

export function showTitle(start: () => void): void {
  const saved = hasSave();
  const el = document.createElement('div');
  el.className = 'panel top';
  el.id = 'p-title';
  const ui = document.getElementById('ui')!;
  ui.classList.add('title-up'); // v0.5.3: hides every HUD element but the title and its backdrop
  const bg = document.createElement('div');
  bg.id = 'title-bg';
  const logo = document.createElement('img'); // v0.5.8: painted logo replaces the plain heading
  logo.id = 'title-logo'; logo.src = `${import.meta.env.BASE_URL}art/title/title_logo.png`; logo.alt = 'Meadows';
  ui.append(bg, logo, el);
  Game.titleOpen = true;
  let confirming = false, sel = 0;

  const finish = (fresh: boolean) => {
    window.removeEventListener('keydown', onKey, true);
    el.remove(); bg.remove(); logo.remove(); ui.classList.remove('title-up');
    Game.titleOpen = false;
    Game.newGameHint = fresh;
    start();
  };
  const newGame = () => {
    clearSave(); // arms the wipe flag; the old save is gone for good
    localStorage.removeItem(SAVE_KEY);
    // clearSave() blocks saving until the reload; the flag lets the reloaded page skip the title and start the new game
    sessionStorage.setItem('meadows.fresh', '1');
    location.reload();
  };
  const buttons = (): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('[data-nav]')];
  const paint = () => {
    if (confirming) {
      el.innerHTML = `<h3>Erase save?</h3><p>This deletes your character and starts over.</p>
        <div class="btns"><button data-nav data-t="no" class="primary">Cancel</button><button data-nav data-t="yes" class="danger">Erase save</button></div>${hint('Enter choose · Y erase · N / Esc cancel')}`;
      sel = 0;
    } else {
      el.innerHTML = `<div class="btns col">${saved ? '<button data-nav data-t="continue" class="primary">Continue</button>' : ''}<button data-nav data-t="new" class="${saved ? 'secondary' : 'primary'}">New game</button></div>${hint('↑↓ select · Enter choose')}`;
    }
    buttons().forEach((b, i) => b.classList.toggle('sel', i === sel));
  };
  const act = (t: string) => {
    if (t === 'continue') finish(false);
    else if (t === 'new') { if (saved) { confirming = true; paint(); } else finish(true); }
    else if (t === 'yes') newGame();
    else if (t === 'no') { confirming = false; sel = 0; paint(); }
  };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    const n = buttons().length;
    if (k === 'ArrowDown' || k === 'ArrowRight') sel = (sel + 1) % n;
    else if (k === 'ArrowUp' || k === 'ArrowLeft') sel = (sel + n - 1) % n;
    else if (k === 'Enter' || k === ' ') { act(buttons()[sel].dataset.t!); return; }
    else if (confirming && (k === 'y' || k === 'Y')) { act('yes'); return; }
    else if (confirming && (k === 'n' || k === 'N' || k === 'Escape')) { act('no'); return; }
    buttons().forEach((b, i) => b.classList.toggle('sel', i === sel));
  };
  el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-t]'); if (b) act(b.dataset.t!); });
  window.addEventListener('keydown', onKey, true);
  paint();
}
