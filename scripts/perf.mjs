#!/usr/bin/env node
/**
 * v0.5.45 perf harness: frame-time capture (own rAF sampler) on a built dist, headless.
 * Usage: node scripts/perf.mjs <distDir> [label] [--canvas]   (software GL in CI: compare runs, not absolute fps)
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
const dist = process.argv[2], label = process.argv[3] ?? dist, canvas = process.argv.includes('--canvas');
const PORT = 4300 + Math.floor(Math.random() * 500);
const CHROME = process.env.CHROME_PATH ?? ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res) => { server.stdout.on('data', (d) => String(d).includes(String(PORT)) && res()); setTimeout(res, 6000); });
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const out = {};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const url = `http://localhost:${PORT}/?perf=1${canvas ? '&canvas' : ''}`;
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  let bytes = 0;
  page.on('response', async (r) => { try { bytes += (await r.body()).length; } catch {} });
  const tb = Date.now();
  await page.reload();
  await page.waitForSelector('#p-title [data-t="new"]', { timeout: 60000 });
  out.bootToTitleMs = Date.now() - tb; out.bootMB = +(bytes / 1e6).toFixed(1);
  await page.evaluate(() => {
    window.__dts = []; let last = performance.now();
    const tick = (t) => { window.__dts.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    // v0.5.50: JS main-thread time per frame (Phaser step start -> render submitted). GPU-independent, so it is valid in software GL.
    window.__js = []; let t0 = 0, calls = 0;
    const ev = window.__game.events;
    ev.on('prestep', () => { t0 = performance.now(); });
    ev.on('postrender', () => { window.__js.push(performance.now() - t0); });
  });
  const mark = () => page.evaluate(() => [window.__dts.length, window.__js.length]);
  const stats = async (name, from) => {
    const d = await page.evaluate((f) => window.__dts.slice(f[0]), from);
    const j = (await page.evaluate((f) => window.__js.slice(f[1]), from)).sort((a, b) => a - b);
    const jq = (p) => +(j[Math.min(j.length - 1, Math.floor(p * j.length))] ?? 0).toFixed(2);
    const s = [...d].sort((a, b) => a - b), sum = d.reduce((a, b) => a + b, 0);
    const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
    out[name] = { frames: d.length, fps: +(d.length * 1000 / sum).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +Math.max(...d).toFixed(0), over50: d.filter((v) => v > 50).length, over100: d.filter((v) => v > 100).length, jsP50: jq(0.5), jsP95: jq(0.95), jsMax: jq(1) };
  };
  let m = await mark();
  const t0 = Date.now();
  await page.waitForSelector('#p-title [data-t="new"]', { timeout: 30000 });
  await page.click('#p-title [data-t="new"]');
  await page.waitForFunction(() => window.__state?.player && window.__game?.scene.isActive('World'), null, { timeout: 60000 });
  out.loginMs = Date.now() - t0;
  await page.waitForTimeout(4000);
  await stats('login_4s', m);
  await page.keyboard.press('Enter');
  const go = async (area, x) => {
    const t = Date.now(); const f = await mark();
    await page.evaluate(([a, x]) => window.__state.scene.travel(a, x), [area, x]);
    await page.waitForFunction((a) => window.__state.player.area === a && window.__game?.scene.isActive('World'), area, { timeout: 60000 });
    const ready = Date.now() - t;
    await page.waitForTimeout(2500);
    await stats(`zone_${area}`, f); out[`zone_${area}`].readyMs = ready;
  };
  await page.evaluate(() => { window.__state.player.cheats.god = true; });
  await go('meadow_town', 6 * 32);
  // town: walk back and forth
  m = await mark();
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(3000); await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(3000); await page.keyboard.up('ArrowLeft');
  await stats('town_walk_6s', m);
  await go('sunny_pasture', 6 * 32);
  await go('meadow_west', 6 * 32);
  await go('whisperwood', 6 * 32);
  // combat: pull mobs onto the Hero and swing
  await go('meadow_west', 40 * 32);
  m = await mark();
  await page.evaluate(() => { const w = window.__state.scene; w.monsters.forEach((o) => { o.x = w.player.x + 40 + Math.random() * 120; }); });
  await page.keyboard.down('f'); await page.waitForTimeout(6000); await page.keyboard.up('f');
  await stats('combat_6s', m);
  out.texMpx = await page.evaluate(() => { const t = window.__game.textures.list; let px = 0; for (const k of Object.keys(t)) { const im = t[k].source[0]; if (im) px += im.width * im.height; } return Math.round(px / 1e6); });
  out.mobs = await page.evaluate(() => window.__state.scene.monsters.length);
} finally { await browser.close(); server.kill(); }
console.log(`== ${label}`); console.log(JSON.stringify(out, null, 1));
