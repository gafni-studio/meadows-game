import { perfEvent } from './Perf';
/**
 * v0.5.20: audio. Area music (one loop per area, crossfaded) and sound effects, both from the files in
 * `public/art/audio/` (relative paths so they load on the itch subpath). Plain HTMLAudio, no dependencies.
 * Nothing plays before the first click or key press (browsers block it); the wanted area is remembered and starts then.
 * Settings (mute, music and SFX volume) live under their own localStorage key and survive a New game.
 */

export type SfxName =
  | 'swing_1' | 'swing_2' | 'swing_finisher' | 'hit' | 'crit' | 'miss' | 'hurt' | 'mob_death' | 'jump' | 'dash' | 'cast'
  | 'loot_pickup' | 'coin_pickup' | 'sell' | 'buy' | 'add_attribute' | 'ui_open' | 'ui_close' | 'ui_click'
  | 'levelup' | 'quest_accept' | 'quest_complete' | 'potion' | 'upgrade_success' | 'portal';
/** The old synth names still work. */
const LEGACY: Record<string, SfxName> = { pickup: 'loot_pickup', train: 'upgrade_success', quest: 'quest_complete' };

const BASE = './art/audio';
export const SETTINGS_KEY = 'meadows.audio.v1';
export const FADE_MS = 1500;
export const SFX_GAP_MS = 50;

export interface AudioSettings { muted: boolean; music: number; sfx: number }
export const DEFAULTS: AudioSettings = { muted: false, music: 0.35, sfx: 0.6 };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Pure: read settings from stored JSON, falling back to the defaults for anything missing or bad. */
export function parseSettings(raw: string | null): AudioSettings {
  try {
    const o = raw ? JSON.parse(raw) : {};
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : d);
    return { muted: o.muted === true, music: num(o.music, DEFAULTS.music), sfx: num(o.sfx, DEFAULTS.sfx) };
  } catch { return { ...DEFAULTS }; }
}

/** Pure: one fade step. `level` moves toward `target` (0 or 1) so a full fade takes FADE_MS. */
export function fadeStep(level: number, target: number, dtMs: number): number {
  const d = dtMs / FADE_MS;
  return target > level ? Math.min(target, level + d) : Math.max(target, level - d);
}

/** Pure: true when the same sound played less than SFX_GAP_MS ago. */
export const tooSoon = (last: number | undefined, now: number) => last !== undefined && now - last < SFX_GAP_MS;

const hasDom = typeof window !== 'undefined' && typeof Audio !== 'undefined';
let settings: AudioSettings = hasDom ? parseSettings(localStorage.getItem(SETTINGS_KEY)) : { ...DEFAULTS };
let unlocked = false;
let wantArea: string | null = null;

export const getAudio = (): AudioSettings => ({ ...settings });
export function setAudio(patch: Partial<AudioSettings>): void {
  settings = { ...settings, ...patch, music: clamp01(patch.music ?? settings.music), sfx: clamp01(patch.sfx ?? settings.sfx) };
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage blocked: keep going */ }
  applyMusicVolume();
}

function ext(): 'ogg' | 'mp3' {
  const a = document.createElement('audio');
  return a.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
}
let fileExt: 'ogg' | 'mp3' | null = null;
const MUSIC_FILE: Record<string, string> = { meadow_east: 'meadow_east_v2', whisperwood_camp: 'whisperwood', briar_trail: 'whisperwood', shrine_camp: 'whisperwood', stag_hollow: 'whisperwood', veil_glade: 'charred_glade', forest_shrine: 'charred_glade', sunlit_hollow: 'meadow_west', canopy_sanctum: 'whisperwood', solhaven: 'meadow_town', pilgrims_road: 'meadow_town', sunlit_ridge: 'meadow_east_v2', weeping_grotto: 'whisperwood', windcrest_ruins: 'meadow_east_v2' }; // v0.5.36: hidden zones share their parent loop // v0.5.29: the camps share the forest loop
const url = (kind: 'music' | 'sfx', name: string) => `${BASE}/${kind}/${kind === 'music' ? 'music_' : 'sfx_'}${kind === 'music' ? (MUSIC_FILE[name] ?? name) : name}.${(fileExt ??= ext())}`;

// ───────────────────────────── music ─────────────────────────────
interface Track { el: HTMLAudioElement; level: number; target: 0 | 1 }
const tracks = new Map<string, Track>();
let ticker: number | undefined;
let lastTick = 0;

/** v0.5.22: one HTMLAudio element per area, created once (at the first gesture when possible) and kept. */
const musicEls = new Map<string, HTMLAudioElement>();
function musicEl(area: string): HTMLAudioElement {
  let el = musicEls.get(area);
  if (!el) {
    perfEvent(`music-new:${area}`);
    el = new Audio(url('music', area));
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    musicEls.set(area, el);
  }
  return el;
}
const MUSIC_AREAS = ['meadow_town', 'meadow_west', 'meadow_east', 'sunny_pasture', 'whisperwood', 'dirt_banks_west', 'dirt_banks_east', 'veil_glade', 'forest_shrine', 'solhaven'];
const SFX_ALL: SfxName[] = ['swing_1', 'swing_2', 'swing_finisher', 'hit', 'crit', 'miss', 'hurt', 'mob_death', 'jump', 'dash', 'cast',
  'loot_pickup', 'coin_pickup', 'sell', 'buy', 'add_attribute', 'ui_open', 'ui_close', 'ui_click', 'levelup', 'quest_accept', 'quest_complete', 'potion', 'upgrade_success', 'portal'];

/**
 * v0.5.22: warm audio after the first gesture, spread out: decode every SFX into its Web Audio buffer (the first play of a
 * sound used to fetch + decode it and, until the decode finished, build a 3-element HTMLAudio fallback pool mid-frame),
 * and create every area's music element so a zone entry does not create/load one.
 */
function prewarmAudio(): void {
  const c = audioCtx();
  SFX_ALL.forEach((n, i) => window.setTimeout(() => { if (c && buffers.get(n) === undefined) loadBuffer(n, c); }, 300 + i * 120));
  MUSIC_AREAS.forEach((a, i) => window.setTimeout(() => { musicEl(a); }, 400 + i * 250));
}

const musicGain = () => (settings.muted ? 0 : settings.music);
function applyMusicVolume() { for (const t of tracks.values()) t.el.volume = clamp01(t.level * musicGain()); }

function tick() {
  const now = performance.now();
  const dt = now - lastTick;
  lastTick = now;
  let busy = false;
  for (const [area, t] of tracks) {
    t.level = fadeStep(t.level, t.target, dt);
    t.el.volume = clamp01(t.level * musicGain());
    if (t.level !== t.target) busy = true;
    else if (t.target === 0) { t.el.pause(); tracks.delete(area); } // faded out: free it (a return later restarts it)
  }
  if (!busy && ticker !== undefined) { window.clearInterval(ticker); ticker = undefined; }
}
function runTicker() {
  if (ticker !== undefined) return;
  lastTick = performance.now();
  ticker = window.setInterval(tick, 50);
}

/** Tell the music which area the Hero is in. Safe to call before the first gesture. */
export function playMusic(area: string): void {
  wantArea = area;
  if (!hasDom || !unlocked) return;
  for (const [a, t] of tracks) if (a !== area) t.target = 0;
  const cur = tracks.get(area);
  if (cur) cur.target = 1; // coming back within the fade: same element, no restart
  else {
    // v0.5.22: reuse the area's element (kept after it faded out) instead of creating + loading a new one on every zone entry.
    const el = musicEl(area);
    try { el.currentTime = 0; } catch { /* not seekable yet */ }
    el.volume = 0;
    tracks.set(area, { el, level: 0, target: 1 });
    el.play().catch(() => { /* missing file or blocked: stay silent */ });
  }
  runTicker();
}

// ───────────────────────────── effects ─────────────────────────────
// v0.5.21a: no per-play cloneNode. Web Audio with a decoded-buffer cache; a small pre-allocated HTMLAudio pool is the fallback
// (no AudioContext, or the buffer is still decoding / failed to load).
const POOL_SIZE = 3;
const pools = new Map<string, { els: HTMLAudioElement[]; next: number }>();
const buffers = new Map<string, AudioBuffer | 'loading' | 'failed'>();
const lastAt = new Map<string, number>();
let ctx: AudioContext | null | undefined;

function audioCtx(): AudioContext | null {
  if (ctx !== undefined) return ctx;
  const C = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  try { ctx = C ? new C() : null; } catch { ctx = null; }
  return ctx;
}

function loadBuffer(name: string, c: AudioContext): void {
  buffers.set(name, 'loading');
  fetch(url('sfx', name))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('missing'))))
    .then((data) => c.decodeAudioData(data))
    .then((buf) => { buffers.set(name, buf); })
    .catch(() => { buffers.set(name, 'failed'); });
}

function playPooled(name: string): void {
  let p = pools.get(name);
  if (!p) {
    perfEvent(`sfx-pool:${name}`);
    const els = Array.from({ length: POOL_SIZE }, () => { const a = new Audio(url('sfx', name)); a.preload = 'auto'; return a; });
    p = { els, next: 0 };
    pools.set(name, p);
  }
  const el = p.els[p.next];
  p.next = (p.next + 1) % p.els.length;
  el.currentTime = 0;
  el.volume = clamp01(settings.sfx);
  el.play().catch(() => { /* ignore */ });
}

export function playSfx(kind: SfxName | 'pickup' | 'train' | 'quest'): void {
  if (!hasDom || !unlocked || settings.muted || settings.sfx <= 0) return;
  const name = LEGACY[kind] ?? kind;
  const now = performance.now();
  if (tooSoon(lastAt.get(name), now)) return;
  lastAt.set(name, now);
  const c = audioCtx();
  if (c) {
    const b = buffers.get(name);
    if (b === undefined) loadBuffer(name, c);
    if (b && b !== 'loading' && b !== 'failed') {
      if (c.state === 'suspended') void c.resume();
      const src = c.createBufferSource(), gain = c.createGain();
      src.buffer = b;
      gain.gain.value = clamp01(settings.sfx);
      src.connect(gain).connect(c.destination);
      src.start();
      return;
    }
    if (b === 'loading' || b === undefined) { playPooled(name); return; }
  }
  playPooled(name);
}

// ───────────────────────────── first gesture ─────────────────────────────
if (hasDom) {
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    if (wantArea) playMusic(wantArea);
    prewarmAudio();
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

/** v0.5.40: a soft synthesized voice blip for the dialogue typewriter (quiet, short, pitched per speaker). */
export function playBlip(freq: number): void {
  if (!hasDom || !unlocked || settings.muted || settings.sfx <= 0) return;
  const c = audioCtx();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.type = 'triangle';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.045 * clamp01(settings.sfx), t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.08);
}
