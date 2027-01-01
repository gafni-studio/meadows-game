/** Proof of concept client: Meadow West, your Hero (instant), the other player and the mobs (0.1 s behind). */
import Phaser from 'phaser';
import { SCREEN_H, SCREEN_W } from '../../src/view';
import { installRenderScale, makeContext } from '../../src/renderScale';
import { installPhaserPatches } from '../../src/phaserPatches';
import { AttackScene } from './scene';
import { Link } from './link';

installPhaserPatches(Phaser);
const link = new Link();
const over = document.getElementById('over')!;
const say = (t: string) => { over.style.display = 'block'; over.textContent = t; };

link.join().then(() => {
  link.onClose(() => say('The server stopped. Start it again and reload this window.'));
  // as src/main.ts: draw only as many pixels as the window shows (two windows share one computer here)
  const canvas = document.createElement('canvas');
  const gl = makeContext(canvas, { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  const game = new Phaser.Game({
    type: gl ? Phaser.WEBGL : Phaser.AUTO, ...(gl ? { canvas, context: gl } : {}), parent: 'game', width: SCREEN_W, height: SCREEN_H, antialias: true, render: { antialiasGL: false, powerPreference: 'high-performance' },
    audio: { noAudio: true }, backgroundColor: '#aee3ff',
    physics: { default: 'arcade', arcade: { debug: false, fixedStep: false } },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  } as unknown as Phaser.Types.Core.GameConfig);
  if (gl) game.events.once(Phaser.Core.Events.READY, () => installRenderScale(canvas, gl, () => game.renderer.resize(SCREEN_W, SCREEN_H)));
  game.loop.smoothDelta = (d: number) => Math.min(d, 100); // as src/main.ts
  game.scene.add('World', new AttackScene(link), true);
  (window as unknown as { __poc: unknown }).__poc = { game, link };
}).catch((e) => say(/locked|full|seat/i.test(String(e?.message)) ? 'Two players are already in.' : `Could not join: ${e?.message ?? e}`));
