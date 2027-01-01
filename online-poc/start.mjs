/** One command: server + game pages, then two player windows. `node start.mjs --no-open` leaves the windows to you. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..');
if (Number(process.versions.node.split('.')[0]) < 22) { console.error(`This needs Node 22 or newer (you have ${process.versions.node}). Get it from nodejs.org.`); process.exit(1); }
for (const dir of [root, here]) if (!existsSync(join(dir, 'node_modules'))) {
  console.log(`First run: installing packages in ${dir} ...`);
  if (spawnSync('npm', ['ci'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' }).status !== 0) process.exit(1);
}

const { createServer } = await import('vite');
const PAGE = 5190;
const vite = await createServer({
  configFile: false, root: join(here, 'client'), publicDir: join(root, 'public'), logLevel: 'warn', cacheDir: join(here, 'node_modules/.vite'),
  define: { __APP_VERSION__: JSON.stringify('poc') },
  resolve: { dedupe: ['phaser'] },
  server: { port: PAGE, strictPort: true, hmr: false, watch: null, fs: { allow: [root] } },
  optimizeDeps: { include: ['phaser', '@colyseus/sdk'] },
});
await vite.listen();

const { Server } = await import('@colyseus/core');
const { WebSocketTransport } = await import('@colyseus/ws-transport');
const { PORT, ROOM } = await vite.ssrLoadModule(join(here, 'shared.ts'));
const { CombatRoom } = await vite.ssrLoadModule(join(here, 'server/room.ts'));
const game = new Server({ transport: new WebSocketTransport({ server: httpServer() }), greet: false });
game.define(ROOM, CombatRoom);
await game.listen(PORT);
const url = `http://localhost:${PAGE}/`;
console.log(`\nMeadows combat test is running. Two players: open ${url} twice.\nCtrl+C here stops it.\n`);

if (!process.argv.includes('--no-open')) {
  const apps = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'];
  const app = process.platform === 'darwin' && apps.find((a) => existsSync(`/Applications/${a}.app`));
  for (const i of [0, 1]) {
    if (app) {
      // its own throwaway profile, so the window keeps running at full speed when the other one is in front
      const profile = join(tmpdir(), `meadows-poc-${i + 1}`);
      mkdirSync(profile, { recursive: true });
      spawn(`/Applications/${app}.app/Contents/MacOS/${app}`, [`--app=${url}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
        '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
        `--window-position=${i * 730},60`, '--window-size=720,470'], { stdio: 'ignore', detached: true }).unref();
    } else if (process.platform === 'darwin') spawn('open', [...(i ? ['-n'] : []), url], { stdio: 'ignore' });
  }
  if (!app) console.log('No Chrome found: if only one window opened, open the address above in a second window, side by side.');
}
