/**
 * v0.5.42: the Settings tab of the unified menu: audio, keybind quick-reference, save / export / reset. Moved out of Hud.ts in
 * v0.5.91 (pure move) when the Performance section was added (issue #266): "Show performance" and "Copy report"; the A/B
 * switches (frame cap, half resolution, single-texture batching) show only while the readout is on.
 */
import { Game } from '../../systems/GameState';
import { bindOf, keyLabel, BIND_ROWS } from '../../systems/Keybinds';
import { getAudio, setAudio } from '../../systems/Sfx';
import { perfOn, perfCopy, resetPerf } from '../../systems/Perf';
import { perfSettings } from '../../perfSwitches';
import { perfSettingClick } from '../perfReadout';
import { esc } from '../Hud';
import { menuTabsHtml } from '../menuTabs';

const onOff = (v: boolean) => (v ? 'On' : 'Off');

function perfHtml(): string {
  const on = perfOn(), s = perfSettings();
  const btn = (key: string, label: string, title = '') => `<button data-nav data-key="pf-${key}" data-perf="${key}"${title ? ` title="${title}"` : ''}>${label}</button>`;
  return `<section class="set-perf"><h4>Performance</h4><div class="aud-row">${btn('show', `Show performance: ${onOff(on)}`)}${btn('copy', 'Copy report')}${on ? btn('reset', 'Reset numbers')
    + btn('cap', `Frame cap: ${onOff(s.cap)}`, 'Off: no 60 fps cap on fast displays and no idle slow-down')
    + btn('half', `Half resolution: ${onOff(s.half)}`, 'Draws the game at about half its usual resolution')
    + btn('single', `Single-texture batching: ${onOff(s.single)}`, 'Takes effect after a reload') : ''}</div></section>`;
}

export function settingsHtml(): string {
  const p = Game.player;
  const saved = p.savedAt ? new Date(p.savedAt).toLocaleTimeString() : 'never';
  const au = getAudio();
  const quick = BIND_ROWS.slice(0, 6).map((r) => `<span class="kq"><kbd>${keyLabel(bindOf(r.action))}</kbd><span>${esc(r.label)}</span></span>`).join('');
  return `<div class="frame-title">Settings<button class="x" data-close="pause">×</button></div>${menuTabsHtml('pause')}
        <div class="set-grid"><section><h4>Audio</h4>
        <div class="set-row"><span class="sr-l">Sound</span><button data-nav data-key="mute" data-aud="mute" class="sr-wide">${au.muted ? 'Off' : 'On'}</button></div>
        <div class="set-row"><span class="sr-l">Music</span><button class="step" data-nav data-key="mdn" data-aud="music" data-step="-0.05">−</button><span class="sr-v">${Math.round(au.music * 100)}%</span><button class="step" data-nav data-key="mup" data-aud="music" data-step="0.05">+</button></div>
        <div class="set-row"><span class="sr-l">Effects</span><button class="step" data-nav data-key="sdn" data-aud="sfx" data-step="-0.05">−</button><span class="sr-v">${Math.round(au.sfx * 100)}%</span><button class="step" data-nav data-key="sup" data-aud="sfx" data-step="0.05">+</button></div></section>
        <section><h4>Keys</h4><div class="kquick">${quick}</div><div class="set-row"><button data-nav data-key="keys" data-act="openkeys" class="sr-wide">Rebind keys</button></div></section>
        <section><h4>Save</h4><p class="muted">Last saved: ${saved}${p.cheated ? ' · <span class="warn">test console used</span>' : ''}</p>
        <div class="aud-row"><button data-nav data-key="save" data-act="save">Save now</button><button data-nav data-key="export" data-act="export">Export save</button><button data-nav data-key="import" data-act="import">Import save</button></div>
        <div class="aud-row"><button data-nav data-key="reset" data-act="reset" class="danger">New game (erase save)</button></div></section>
        ${perfHtml()}</div>
        <div class="btns"><button data-nav data-key="resume" data-close="pause">Resume</button></div>`;
}

/** v0.5.20: audio buttons keep the window open. */
export function audioClick(what: string, step: string | undefined): void {
  const a = getAudio();
  if (what === 'mute') setAudio({ muted: !a.muted });
  else if (what === 'music') setAudio({ music: Math.round((a.music + Number(step)) * 20) / 20 });
  else if (what === 'sfx') setAudio({ sfx: Math.round((a.sfx + Number(step)) * 20) / 20 });
}

/** v0.5.91: Performance buttons. Returns a toast line, if any. */
export function perfClick(what: string): string | void {
  if (what === 'copy') { perfCopy(); return perfOn() ? 'Report copied (or shown selected: press Cmd/Ctrl+C)' : 'Report copied. Turn on Show performance and play a while for frame numbers'; }
  if (what === 'reset') { resetPerf(); return 'Numbers reset'; }
  return perfSettingClick(what);
}
