import Phaser from 'phaser';
import { bindOf, getBinds, keyLabel, onBindsChange, type BindAction } from './Keybinds';

/**
 * Keyboard bindings. v0.5.26: movement is the arrow keys only (no WASD); attack, dash and the hotbar keys come from
 * `Keybinds` (rebindable in Esc > Keybindings). No modifier keys are used, so browser shortcuts (Ctrl+W/T/N, ...)
 * can't be triggered by gameplay.
 */
export const FIXED = {
  left: ['LEFT'],
  right: ['RIGHT'],
  // v0.3.0: up / down climb ladders and ropes; v0.5.18: Up no longer jumps (Space does); down + jump drops
  // through a one-way ledge.
  jump: ['SPACE'],
  up: ['UP'],
  down: ['DOWN'],
  interact: ['E'],
  sit: ['X'], // v0.4.3: toggles the sit pose
} as const;
// Menu keys (I, C, K, J, T, Esc, Enter, arrows in menus, backtick console) are handled by the DOM UI (src/ui/Hud.ts).
export type Action = keyof typeof FIXED | BindAction;
const REBINDABLE: BindAction[] = ['attack', 'dash', 'skill1', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6', 'skill7'];

export class Controls {
  private keys: Record<string, Phaser.Input.Keyboard.Key[]> = {};
  /** Latched "was pressed since last check" flags, so quick taps are never missed. */
  private latched = new Set<string>();
  private downAt: Record<string, number> = {};
  private kb: Phaser.Input.Keyboard.KeyboardPlugin;

  constructor(scene: Phaser.Scene) {
    this.kb = scene.input.keyboard!;
    this.build();
    onBindsChange(() => { if (this.kb.manager) this.build(); });
  }

  /** (Re)create every Phaser key from the fixed keys and the current Keybinds. */
  private build(): void {
    for (const ks of Object.values(this.keys)) for (const k of ks) this.kb.removeKey(k, true);
    this.keys = {};
    const names: Record<string, readonly string[]> = { ...FIXED };
    for (const a of REBINDABLE) names[a] = [bindOf(a)];
    for (const [action, list] of Object.entries(names)) {
      // addKey(..., enableCapture=true) makes Phaser call preventDefault on these keys.
      this.keys[action] = list.map((n) => {
        const key = this.kb.addKey(Phaser.Input.Keyboard.KeyCodes[n as keyof typeof Phaser.Input.Keyboard.KeyCodes], true);
        key.on('down', () => { this.latched.add(action); this.downAt[action] = Date.now(); });
        return key;
      });
    }
  }

  /** Forget presses (used while a menu is open so nothing fires on close). */
  clear(): void { this.latched.clear(); }

  down(a: Action): boolean {
    // A tap shorter than a frame still counts once as "down".
    return this.keys[a].some((k) => k.isDown) || (a === 'attack' && this.latched.has(a) && (this.latched.delete(a), true));
  }
  /** v0.5.17: the key went down within the last `ms`, even if it is already up again (a brief tap). */
  recent(a: Action, ms = 220): boolean { return Date.now() - (this.downAt[a] ?? 0) < ms; }
  pressed(a: Action): boolean {
    const hit = this.latched.has(a);
    this.latched.delete(a);
    return hit;
  }
}

/**
 * Phaser already calls preventDefault for every bound key (enableCapture).
 * This guard only blocks stray Ctrl+<letter> page shortcuts (Ctrl+S, Ctrl+P, ...) and
 * the context menu. It must NOT touch keys Phaser handles: Phaser ignores events that
 * are already defaultPrevented.
 */
export function installCtrlGuard(): void {
  const phaserKeys = new Set(['e', 'x', 'i', 'c', 'k', 'j', 't', ' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'escape']);
  window.addEventListener('keydown', (e) => {
    // v0.5.26: bound keys are rebindable, so the live ones are checked too
    if (e.ctrlKey && !phaserKeys.has(e.key.toLowerCase()) && !Object.values(getBinds()).some((n) => keyLabel(n).toLowerCase() === e.key.toLowerCase())) e.preventDefault();
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
}
