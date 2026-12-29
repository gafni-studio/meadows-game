import Phaser from 'phaser';
import './style.css';
import '@fontsource/fraunces/600.css'; // v0.5.40: bundled UI fonts (offline / itch.io safe)
import '@fontsource/fraunces/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/500.css'; // v0.5.53: medium + semibold, so text stops snapping to chunky 700
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './skin.css'; // v0.4.6: chibi UI skin, layered over style.css
import './ui.css'; // v0.5.40: UI foundation, wide dialogue box, cards
import './menus.css'; // v0.5.42: unified menus
import './cozy.css'; // v0.5.53: one button / tab / choice-card / dimming system, loaded last
import { BootScene } from './scenes/BootScene';
import { WorldScene } from './scenes/WorldScene';
import { Hud } from './ui/Hud';
import { installCtrlGuard } from './systems/Controls';
import { Game } from './systems/GameState';
import { isWiping } from './systems/Save';
import { SCREEN_W, SCREEN_H, ZOOM } from './view';
import { makeContext, installRenderScale, halfRes } from './renderScale';
import { installPhaserPatches, dropPatternsWith } from './phaserPatches';
import { installFrameCap, frameCapOn } from './frameCap';
import { perfSettings, effectiveSwitches } from './perfSwitches';
import { installPerfReadout } from './ui/perfReadout';

/** In-world text (names, damage numbers) is drawn at this share of its 960x540-era size: the zoomed world made it too big. */
const TEXT_K = 1.4;
/** v0.5.0: the UI skin's warm rounded face, bold, cream fill with the skin's brown edge (was thin monospace with a black edge). */
const TEXT_FONT = '"Trebuchet MS", "Segoe UI", "Hiragino Maru Gothic ProN", system-ui, sans-serif';
const TEXT_EDGE = '#603818';
import { fitUi } from './ui/fit';
import { perfEvent, setPerfEnv } from './systems/Perf';
import { setSignalsGl } from './systems/perfSignals';
import { DebugMenu } from './ui/debugMenu';

installCtrlGuard();
installPhaserPatches(Phaser); // v0.5.77: cheap depth sort

// v0.4.0: the camera zooms the world, so in-world text is rendered at zoom resolution (and drawn at 1/ZOOM) to stay sharp.
const G = Phaser.GameObjects.GameObjectFactory.prototype as unknown as { text: (...a: unknown[]) => Phaser.GameObjects.Text };
const makeText = G.text;
G.text = function (this: unknown, ...a: unknown[]) {
  const st = a[3] as Phaser.Types.GameObjects.Text.TextStyle | undefined;
  if (st) {
    st.fontFamily = TEXT_FONT;
    st.fontStyle = 'bold';
    // parchment tags keep their own ink on paper; everything else gets the skin's edge
    if (!st.backgroundColor) { st.stroke = TEXT_EDGE; st.strokeThickness = Math.max(3, st.strokeThickness ?? 0); }
  }
  return makeText.apply(this, a).setResolution(ZOOM).setScale(TEXT_K / ZOOM);
};

// v0.5.3: Phaser's WebGL text renderer divides the frame by the text resolution, the canvas renderer does not, so WebGL drew
// every in-world text ZOOM times smaller than `?canvas` (~10 px vs ~32 px). Draw WebGL text at the canvas size (the size
// the v0.5.2 numbers were tuned in): render with resolution 1 so the frame is not divided down.
const TextProto = Phaser.GameObjects.Text.prototype as unknown as { renderWebGL: (...a: unknown[]) => void };
const textWebGL = TextProto.renderWebGL;
TextProto.renderWebGL = function (this: Phaser.GameObjects.Text, ...a: unknown[]) {
  const st = this.style, r = st.resolution;
  st.resolution = 1;
  try { textWebGL.apply(this, a); } finally { st.resolution = r; }
};

// v0.5.77: our own canvas + WebGL context (no depth / stencil buffer; see renderScale.ts). Falls back to Phaser's own choice.
const glCanvas = document.createElement('canvas');
const gl = makeContext(glCanvas, { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
// v0.5.91: Settings > Performance's single-texture batching switch is read here, at boot (it needs a reload).
const singleTexture = effectiveSwitches(perfSettings()).single;
const game = new Phaser.Game({
  type: gl ? Phaser.WEBGL : new URLSearchParams(location.search).has('canvas') ? Phaser.CANVAS : Phaser.AUTO,
  ...(gl ? { canvas: glCanvas, context: gl as unknown as CanvasRenderingContext2D } : {}),
  parent: 'game',
  width: SCREEN_W,
  height: SCREEN_H,
  // v0.4.0: painted art is smoothed; the old pixel sprites are set to NEAREST per texture (BootScene).
  pixelArt: false,
  antialias: true,
  // v0.5.50: Phaser's `antialiasGL` defaults to true, i.e. a 4x MSAA 1920x1080 back buffer that is resolved every frame: ~33 MB of
  // extra bandwidth per frame, which hurts on integrated GPUs, and the art is textured quads with linear filtering, so MSAA adds
  // nothing visible. `high-performance` asks dual-GPU laptops for the discrete GPU instead of the integrated one.
  render: { antialiasGL: false, powerPreference: 'high-performance', ...(singleTexture ? { maxTextures: 1 } : {}) },
  // v0.5.91: all sound goes through Sfx.ts (its own AudioContext + <audio>); Phaser's unused sound manager made a second AudioContext.
  audio: { noAudio: true },
  // v0.5.86: no Pre/Post FX is used anywhere, but Phaser's FX pipeline preallocates ~100 render targets (~180 MB of GPU memory).
  disablePreFX: true,
  disablePostFX: true,
  backgroundColor: '#1d2a1f',
  // v0.5.22: Arcade's default fixed 60 Hz step moved bodies only every other frame on a 120 Hz display (move, freeze, move...),
  // which read as stutter while running and jumping. Step with the real frame delta instead, so motion is smooth at any refresh rate.
  physics: { default: 'arcade', arcade: { debug: false, fixedStep: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, WorldScene],
});

installFrameCap(game as unknown as Parameters<typeof installFrameCap>[0]); // v0.5.86: 60 fps on 120 Hz displays, 20 fps when idle

// v0.5.18: Phaser's delta smoothing averaged 10 frames and, for ~120 frames after load or a focus change (and on frames over 200 ms),
// pinned the delta to the target, so the world ran slow while our timers (Date.now) ran in real time. Use the raw delta, capped at
// 100 ms so one long frame cannot make physics jump. (`smoothDelta` is only called while `smoothStep` is on.)
// v0.5.77: draw into a back buffer the size the canvas is shown at (device px, max 1080p; 720p when embedded on itch.io).
if (gl) game.events.once(Phaser.Core.Events.READY, () => installRenderScale(glCanvas, gl, () => game.renderer.resize(SCREEN_W, SCREEN_H)));
// v0.5.95 (issue #272): the perf report counts draw calls and texture uploads on this context (hooked only while it is on).
game.events.once(Phaser.Core.Events.READY, () => setSignalsGl((game.renderer as unknown as { gl?: WebGLRenderingContext }).gl ?? null));

game.loop.smoothDelta = (delta: number) => Math.min(delta, 100);

// v0.5.22: note new textures (first-use uploads) in the perf report's long frames.
// v0.5.86: a removed tile picture takes its shared TileSprite fill pattern with it (phaserPatches.ts).
game.textures.on('removetexture', (key: string) => { if (game.renderer?.type === Phaser.WEBGL) dropPatternsWith(key, game.renderer as unknown as { deleteTexture: (t: unknown) => void }); });
game.textures.on('addtexture', (key: string) => perfEvent(`tex:${/^[0-9a-f]{8}-/.test(key) ? 'canvas' : key}`));

// v0.5.91 (issue #266): Settings > Performance readout and report facts.
installPerfReadout();
let battery: string | undefined;
(navigator as unknown as { getBattery?: () => Promise<{ charging: boolean; level: number }> }).getBattery?.()
  .then((b) => { battery = `${b.charging ? 'charging' : 'on battery'} ${Math.round(b.level * 100)}%`; }).catch(() => undefined);
const gpu = (() => {
  if (!gl) return 'none (canvas renderer)';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  } catch { return 'unknown'; }
})();
setPerfEnv(() => {
  const r = game.canvas?.getBoundingClientRect();
  const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
  return {
    gpu, renderer: game.renderer?.type === Phaser.WEBGL ? 'webgl' : 'canvas',
    buffer: `${game.canvas?.width}x${game.canvas?.height}`, css: r ? `${Math.round(r.width)}x${Math.round(r.height)}` : '',
    dpr: window.devicePixelRatio || 1, embedded, battery: battery ?? 'unknown',
    // what is running now (single-texture is fixed at boot), plus any URL switches
    switches: [...(frameCapOn() ? [] : ['no-cap']), ...(halfRes() ? ['half-res'] : []), ...(singleTexture ? ['single-texture'] : []), ...(location.search ? [location.search] : [])],
    cores: navigator.hardwareConcurrency, userAgent: navigator.userAgent,
  };
});

const hud = new Hud();
game.events.on(Phaser.Core.Events.POST_STEP, (time: number) => hud.tick(time)); // v0.5.77: the HUD's 20 Hz repaint rides the game loop
new DebugMenu();
fitUi();
window.addEventListener('beforeunload', () => { if (Game.player && !isWiping()) Game.save(); });
(window as unknown as { __game: Phaser.Game; __state: typeof Game }).__game = game;
(window as unknown as { __state: typeof Game }).__state = Game;
(window as unknown as { __version: string }).__version = __APP_VERSION__;
