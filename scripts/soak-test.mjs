// Final acceptance checks on the production build in Chromium (GPU): the default lab runs 10 minutes
// with food and the predator, then 60 scenario switches, rule presets and obstacle edits, then the
// main thread is blocked for 5 s, the same long gap between frames that a background tab produces.
// Records NaN checks, JS heap, GPU geometry/texture/program counts and the largest simulated-time
// jump. Writes evidence/soak-a7.json.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const PORT = 4179, URL = `http://127.0.0.1:${PORT}/?test`, MINUTES = Number(process.env.SOAK_MINUTES ?? 10);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', windowsHide: true });
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(URL)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.aquaswarmSnapshot?.().game.phase === 'menu');
  await page.getByRole('button', { name: /Explore the lab/ }).click();
  const sample = label => page.evaluate(label => {
    const s = window.aquaswarmSnapshot();
    const finite = s.fish.every(f => [f.x, f.y, f.z, f.vx, f.vy, f.vz].every(Number.isFinite))
      && (!s.predator || [s.predator.x, s.predator.y, s.predator.z].every(Number.isFinite));
    const inside = s.fish.every(f => Math.abs(f.x) <= s.config.halfWidth && Math.abs(f.z) <= s.config.halfDepth && f.y >= 0 && f.y <= s.config.height);
    return { label, wall: Math.round(performance.now() / 1000), time: +s.time.toFixed(1), fish: s.fish.length, food: s.food.length,
      finite, inside, heapMB: +(performance.memory.usedJSHeapSize / 2 ** 20).toFixed(1),
      geometries: s.rendering.geometries, textures: s.rendering.textures, programs: s.rendering.programs };
  }, label);
  const surface = (x, z) => page.evaluate(([x, z]) => window.aquaswarmProjectPoint(x, 18, z), [x, z]);

  // 1. Long run: Feed + predator, a pellet every 20 s at rotating spots.
  await page.click('[data-scenario="combined"]');
  const long = [await sample('start')];
  const spots = [[-12, 4], [10, -6], [0, 8], [14, 6], [-6, -9]];
  for (let s = 1; s <= MINUTES * 3; s++) {
    await page.waitForTimeout(20000);
    const [x, z] = spots[s % spots.length];
    const p = await surface(x, z); await page.mouse.click(p.x, p.y);
    if (s % 3 === 0) { long.push(await sample(`minute ${s / 3}`)); console.log(long.at(-1)); }
  }

  // 2. Repeated switching: scenarios, presets, obstacles, selection, menu and challenge.
  // Samples are taken in the same state (Feed + predator) after a warm-up pass, since overlays and
  // obstacle meshes are uploaded to the GPU the first time they are drawn.
  const settle = async label => {
    await page.getByRole('tab', { name: 'Scenarios' }).click();
    await page.click('[data-scenario="combined"]');
    await page.waitForTimeout(1000);
    return sample(label);
  };
  const scenarios = ['cruise', 'feeding', 'predator', 'combined'];
  let before, middle;
  for (let i = 0; i < 60; i++) {
    if (i === 10) before = await settle('after 10 switches');
    if (i === 35) middle = await settle('after 35 switches');
    await page.getByRole('tab', { name: 'Scenarios' }).click();
    await page.click(`[data-scenario="${scenarios[i % scenarios.length]}"]`);
    await page.waitForTimeout(150);
    if (i % 5 === 0) {
      await page.getByRole('tab', { name: 'Rules' }).click();
      await page.getByRole('button', { name: ['No separation', 'No alignment', 'No cohesion', 'Tight school', 'Default school'][i / 5 % 5] }).click();
      await page.keyboard.press('KeyB'); let p = await page.evaluate(() => window.aquaswarmProjectPoint(-14, 0, -8)); await page.mouse.click(p.x, p.y);
      await page.keyboard.press('KeyI'); p = await page.evaluate(() => window.aquaswarmProject(window.aquaswarmSnapshot().fish[5].id)); await page.mouse.click(p.x, p.y);
      await page.keyboard.press('KeyV'); await page.waitForTimeout(300); await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Clear rocks' }).click();
      await page.keyboard.press('KeyF');
    }
    if (i % 20 === 19) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: /Feeding challenge/ }).click(); await page.waitForTimeout(1500);
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: /Explore the lab/ }).click();
    }
  }
  await page.waitForTimeout(3000);
  const after = await settle('after 60 switches');

  // 3. Long frame gap: block the main thread for 5 s, then watch the simulated clock frame by frame.
  await page.waitForTimeout(2000);
  const jumps = await page.evaluate(async () => {
    const times = [];
    const frame = () => new Promise(r => requestAnimationFrame(r));
    for (let k = 0; k < 10; k++) { times.push(window.aquaswarmSnapshot().time); await frame(); }
    const start = performance.now(); while (performance.now() - start < 5000) { /* blocked, like a hidden tab */ }
    for (let k = 0; k < 60; k++) { await frame(); times.push(window.aquaswarmSnapshot().time); }
    let largest = 0; for (let k = 1; k < times.length; k++) largest = Math.max(largest, times[k] - times[k - 1]);
    return { largestFrameJump: largest, simulatedAcrossGap: times[10] - times[9] };
  });
  const resumed = { blockedSeconds: 5, simulatedAcrossGap: +jumps.simulatedAcrossGap.toFixed(3), largestFrameJump: +jumps.largestFrameJump.toFixed(3), ...(await sample('after gap')) };
  console.log(before, middle, after, resumed);

  await mkdir('evidence', { recursive: true });
  await writeFile('evidence/soak-a7.json', JSON.stringify({ date: new Date().toISOString(), browser: `Chromium ${browser.version()} (headless, GPU)`,
    minutes: MINUTES, longRun: long, switching: { before, middle, after }, background: resumed, errors }, null, 2));
  console.log(`errors: ${errors.length ? errors.join('; ') : 'none'}`);
} finally { if (browser) await browser.close(); server.kill(); }
