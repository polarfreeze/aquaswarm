import { test, expect } from '@playwright/test';

const snapshot = page => page.evaluate(() => window.aquaswarmSnapshot());
const surface = (page, x, z) => page.evaluate(([x, z]) => window.aquaswarmProjectPoint(x, 18, z), [x, z]);
const sand = (page, x, z) => page.evaluate(([x, z]) => window.aquaswarmProjectPoint(x, 0, z), [x, z]);
async function open(page, mode) {
  await page.goto('/?test');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.aquaswarmSnapshot?.().game.phase)).toBe('menu');
  if (!mode) return;
  await page.getByRole('button', { name: mode === 'explore' ? /Explore the lab/ : /Feeding challenge/ }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(async () => (await snapshot(page)).time).toBeGreaterThan(0.3);
}

test('start menu, live rule controls, pause, resume, restart and camera', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page);
  // The menu runs the school live behind it and blocks clicks on the tank.
  await expect.poll(async () => (await snapshot(page)).time).toBeGreaterThan(0.3);
  expect((await snapshot(page)).game).toMatchObject({ phase: 'menu', mode: null });
  await page.getByRole('button', { name: /Explore the lab/ }).click();
  const initial = await snapshot(page);
  expect(initial.game).toMatchObject({ phase: 'active', mode: 'explore' });
  expect(initial.fish).toHaveLength(100); expect(initial.rendering.calls).toBeGreaterThan(0);
  expect(initial.time).toBeLessThan(0.5);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const paused = await snapshot(page);
  await page.waitForTimeout(450);
  const still = await snapshot(page);
  expect(still.fish).toEqual(paused.fish);
  expect(still.swim.phase).toEqual(paused.swim.phase);
  await page.getByRole('tab', { name: 'Rules' }).click();
  for (const rule of ['separation', 'alignment', 'cohesion']) {
    const slider = page.locator(`#${rule}-weight`);
    await slider.press('Home');
    await expect(page.locator(`#${rule}-value`)).toHaveText('0.00');
    await slider.press('End');
    await slider.press('ArrowLeft');
    await expect(page.locator(`#${rule}-value`)).toHaveText('2.95');
    await page.getByRole('checkbox', { name: `Enable ${rule}`, exact: true }).uncheck();
    await expect(page.locator(`#${rule}-weight`)).toBeDisabled();
    expect((await snapshot(page)).enabled[rule]).toBe(false);
  }
  // Body contact is separate from the Boids rules and stays on with all of them off.
  const contact = page.getByRole('checkbox', { name: 'Body contact', exact: true });
  await expect(contact).toBeChecked();
  expect((await snapshot(page)).collisions).toBe(true);
  await contact.uncheck(); expect((await snapshot(page)).collisions).toBe(false);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect.poll(async () => (await snapshot(page)).time).toBeGreaterThan(paused.time);
  await expect.poll(async () => (await snapshot(page)).swim.phase).not.toEqual(paused.swim.phase);
  await page.getByRole('button', { name: 'Top view', exact: true }).click();
  await expect(page.locator('#top')).toHaveAttribute('aria-pressed', 'true');
  const edited = await snapshot(page);
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  const reset = await snapshot(page);
  expect(reset).toMatchObject({ preset: 'custom', weights: edited.weights, enabled: edited.enabled });
  expect(reset.time).toBeLessThan(0.5);
  expect(reset.collisions).toBe(true); await expect(contact).toBeChecked();
  await expect(page.locator('#perspective')).toHaveAttribute('aria-pressed', 'true');
  // Regression: after a mouse click on a button, Space must pause instead of clicking that button again.
  await page.locator('#predator').click();
  await page.keyboard.press('Space');
  await expect(page.locator('#status')).toContainText('Paused');
  expect((await snapshot(page)).predator).not.toBeNull();
  await page.keyboard.press('r'); await expect(page.locator('#status')).toContainText('Running');
  expect((await snapshot(page)).predator).toBeNull();
  expect(errors).toEqual([]);
});

test('explore: feeding, pellet cap, scenarios, hunting predator, recovery and session summary', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page, 'explore');
  // Clicking the water drops a pellet at the surface; fish nearby start feeding.
  let p = await surface(page, 5, 3);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).food.length).toBe(1);
  await expect(page.locator('#toast')).toContainText('Food dropped');
  await expect.poll(async () => (await snapshot(page)).summary.states.feed, { timeout: 10000 }).toBeGreaterThan(0);
  // At most three pellets: the fourth replaces the oldest.
  for (const [x, z] of [[-8, -4], [10, -8], [-14, 8]]) { p = await surface(page, x, z); await page.mouse.click(p.x, p.y); }
  await expect(page.locator('#toast')).toContainText('oldest was replaced');
  const food = (await snapshot(page)).food;
  expect(food).toHaveLength(3); expect(food.map(f => f.id)).toEqual([1, 2, 3]);
  // A drag orbits the camera and must not drop food.
  const box = await page.locator('canvas').boundingBox();
  await page.mouse.move(box.x + 200, box.y + 200); await page.mouse.down();
  await page.mouse.move(box.x + 320, box.y + 240, { steps: 6 }); await page.mouse.up();
  expect((await snapshot(page)).food.map(f => f.id)).toEqual([1, 2, 3]);
  await page.getByRole('button', { name: 'Clear food' }).click();
  expect((await snapshot(page)).food).toEqual([]);

  // Scenario presets restart from the seed and leave nothing behind when switching.
  await page.getByRole('button', { name: /Feed \+ predator/ }).click();
  let s = await snapshot(page);
  expect(s.food).toHaveLength(3); expect(s.predator).not.toBeNull(); expect(s.time).toBeLessThan(0.5);
  await expect.poll(async () => (await snapshot(page)).summary.states.flee, { timeout: 15000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await snapshot(page)).summary.states.feed, { timeout: 15000 }).toBeGreaterThan(0);
  // The predator hunts: it moves.
  const start = (await snapshot(page)).predator;
  await expect.poll(async () => {
    const now = (await snapshot(page)).predator;
    return Math.hypot(now.x - start.x, now.z - start.z);
  }).toBeGreaterThan(1);
  // Restart repeats the selected scenario.
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  s = await snapshot(page);
  expect(s.food).toHaveLength(3); expect(s.predator).not.toBeNull(); expect(s.time).toBeLessThan(0.5);
  await page.getByRole('button', { name: /^Cruise/ }).click();
  s = await snapshot(page);
  expect(s.food).toEqual([]); expect(s.predator).toBeNull();
  // Removing the predator lets every fish recover.
  await page.getByRole('button', { name: /^Predator/ }).click();
  await expect.poll(async () => (await snapshot(page)).summary.states.flee, { timeout: 15000 }).toBeGreaterThan(0);
  await page.locator('#predator').click();
  await expect.poll(async () => (await snapshot(page)).summary.states.flee, { timeout: 5000 }).toBe(0);

  // Display options.
  await page.getByRole('tab', { name: 'Display' }).click();
  await page.getByRole('checkbox', { name: 'Swim animation' }).uncheck();
  await page.getByRole('checkbox', { name: 'Colour by state' }).uncheck();
  await page.getByRole('checkbox', { name: 'Swim animation' }).check();

  // End state: Finish shows a summary; Keep exploring resumes; Esc finishes too.
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Session summary');
  const ended = await snapshot(page);
  expect(ended.game).toMatchObject({ phase: 'ended', result: 'summary' }); expect(ended.paused).toBe(true);
  await page.getByRole('button', { name: 'Keep exploring' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(async () => (await snapshot(page)).time).toBeGreaterThan(ended.time);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toContainText('Session summary');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(page.getByRole('dialog')).toContainText('Feeding challenge');
  expect((await snapshot(page)).game.phase).toBe('menu');
  expect(errors).toEqual([]);
});

test('feeding challenge: HUD, win screen, best time, play again and time-out loss', async ({ page }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page, 'challenge');
  let s = await snapshot(page);
  expect(s.game).toMatchObject({ phase: 'active', mode: 'challenge' });
  expect(s.predator).not.toBeNull();
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.getByText('Counts up when fish eat.')).toBeVisible();
  await expect(page.locator('#tabs')).toBeHidden();
  await expect(page.locator('#predator')).toBeDisabled();
  // The challenge tank has its fixed rocks, and the lab's obstacle tools are hidden.
  expect(s.obstacles.map(o => o.kind)).toEqual(['boulder', 'boulder', 'column', 'column']);
  await expect(page.locator('#click-tools')).toBeHidden();
  await expect(page.locator('#clear-obstacles')).toBeHidden();
  // Play like a person: every 4 simulated seconds (one pellet lasts about 12 s and at most 3 exist),
  // drop food behind the rock nearest the school, on the side away from the predator. Bots playing
  // this way win most but not all runs, so a lost run is retried with Play again.
  for (let attempt = 1; ; attempt++) {
    let lastDrop = -4;
    while ((await snapshot(page)).game.phase === 'active') {
      s = await snapshot(page);
      if (s.time - lastDrop >= 4) {
        lastDrop = s.time;
        const n = s.fish.length, cx = s.fish.reduce((a, f) => a + f.x / n, 0), cz = s.fish.reduce((a, f) => a + f.z / n, 0);
        const o = s.obstacles.reduce((a, b) => Math.hypot(a.x - cx, a.z - cz) < Math.hypot(b.x - cx, b.z - cz) ? a : b);
        const d = Math.hypot(o.x - s.predator.x, o.z - s.predator.z) || 1;
        const p = await surface(page, o.x + (o.x - s.predator.x) / d * (o.r + 2.5), o.z + (o.z - s.predator.z) / d * (o.r + 2.5));
        await page.mouse.click(p.x, p.y);
      }
      await page.waitForTimeout(250);
    }
    if ((await snapshot(page)).game.result === 'win' || attempt === 3) break;
    await page.getByRole('button', { name: 'Play again' }).click();
  }
  s = await snapshot(page);
  expect(s.game.result).toBe('win');
  expect(s.game.meals).toBeGreaterThanOrEqual(s.challenge.meals);
  expect(s.time).toBeLessThan(90);
  expect(s.game.best).toBeCloseTo(s.time, 5);
  await expect(page.getByRole('dialog')).toContainText('School fed!');
  // Play again starts a fresh attempt; without food the clock runs out.
  await page.getByRole('button', { name: 'Play again' }).click();
  s = await snapshot(page);
  expect(s.game).toMatchObject({ phase: 'active', mode: 'challenge' }); expect(s.time).toBeLessThan(0.5); expect(s.game.meals).toBe(0);
  await expect(page.locator('#ch-best')).not.toHaveText('—');
  await expect.poll(async () => (await snapshot(page)).game.phase, { timeout: 300000, intervals: [2000] }).toBe('ended');
  s = await snapshot(page);
  expect(s.game.result).toBe('timeout'); expect(s.time).toBeGreaterThanOrEqual(90);
  await expect(page.getByRole('dialog')).toContainText('Time\'s up');
  await expect(page.locator('#hud-time')).toHaveText('0:00');
  expect(errors).toEqual([]);
});

test('obstacles: place with preview, reject blocked spots, remove, clear, keep on restart, restore layout', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page, 'explore');
  expect((await snapshot(page)).obstacles).toHaveLength(5);
  await page.getByRole('button', { name: 'Clear rocks' }).click();
  await page.getByRole('button', { name: 'Top view' }).click();
  await page.waitForTimeout(600);
  // Boulder tool (button), then a click on open sand places one.
  await page.getByRole('radio', { name: 'Boulder' }).click();
  expect((await snapshot(page)).tool).toBe('boulder');
  await expect(page.locator('#tool-hint')).toContainText('place a boulder');
  let p = await sand(page, -8, 0);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).obstacles.length).toBe(1);
  let s = await snapshot(page);
  expect(s.obstacles[0]).toMatchObject({ kind: 'boulder' });
  expect(Math.hypot(s.obstacles[0].x + 8, s.obstacles[0].z)).toBeLessThan(0.6);
  // Coral by keyboard; too close to the boulder or the glass is refused with a reason.
  await page.keyboard.press('KeyO');
  expect((await snapshot(page)).tool).toBe('column');
  p = await sand(page, -3, 0);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#toast')).toContainText('Too close to another obstacle');
  p = await sand(page, 22, 0);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#toast')).toContainText('Too close to the glass');
  p = await sand(page, 8, 2);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).obstacles.length).toBe(2);
  // The school keeps swimming around them; no fish ends a step inside one.
  await page.waitForTimeout(3000);
  s = await snapshot(page);
  expect(s.obstacleStats.deepest).toBeLessThan(0.3);
  for (const f of s.fish) for (const o of s.obstacles)
    expect(Math.hypot(f.x - o.x, o.kind === 'column' ? 0 : f.y - o.y, f.z - o.z)).toBeGreaterThan(o.r);
  // Restart keeps the lab's rocks; Remove takes one out; Clear rocks empties the tank.
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await snapshot(page)).time).toBeGreaterThan(0.3);
  expect((await snapshot(page)).obstacles).toHaveLength(2);
  await page.keyboard.press('KeyX');
  s = await snapshot(page);
  const column = s.obstacles.find(o => o.kind === 'column');
  p = await page.evaluate(([x, z]) => window.aquaswarmProjectPoint(x, 17, z), [column.x, column.z]);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).obstacles.map(o => o.kind)).toEqual(['boulder']);
  await page.getByRole('button', { name: 'Clear rocks' }).click();
  expect((await snapshot(page)).obstacles).toHaveLength(0);
  await expect(page.getByRole('button', { name: 'Clear rocks' })).toBeDisabled();
  // Restoring the environment leaves behaviour independent.
  await page.keyboard.press('KeyF');
  p = await surface(page, 0, 0);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).food.length).toBe(1);
  await page.getByRole('tab', { name: 'Scenarios' }).click();
  await page.getByRole('button', { name: 'Restore default layout' }).click();
  expect((await snapshot(page)).food).toHaveLength(1);
  expect((await snapshot(page)).predator).toBeNull();
  await page.getByRole('button', { name: /Feed \+ predator/ }).click();
  s = await snapshot(page);
  expect(s.obstacles).toHaveLength(5); expect(s.predator).not.toBeNull(); expect(s.food).toHaveLength(3);
  // Avoidance switch on the Rules tab.
  await page.getByRole('tab', { name: 'Rules' }).click();
  await page.getByRole('checkbox', { name: 'Obstacle avoidance' }).uncheck();
  expect((await snapshot(page)).avoidance).toBe(false);
  await page.getByRole('checkbox', { name: 'Obstacle avoidance' }).check();
  expect((await snapshot(page)).avoidance).toBe(true);
  expect(errors).toEqual([]);
});

test('environment: default rocks, independent behaviours, saved custom layout and mode isolation', async ({ page }) => {
  await open(page, 'explore');
  const layout = s => s.obstacles.map(({ kind, x, z }) => [kind, x, z]);
  const defaults = layout(await snapshot(page));
  expect(defaults).toHaveLength(5);
  await expect(page.getByRole('checkbox', { name: 'Obstacles', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: /Obstacle course/ })).toHaveCount(0);
  expect((await snapshot(page)).food).toEqual([]);
  expect((await snapshot(page)).predator).toBeNull();
  for (const [scenario, food, predator] of [['feeding', 3, true], ['predator', 0, false], ['combined', 3, false], ['cruise', 0, true]]) {
    await page.locator(`[data-scenario="${scenario}"]`).click();
    const s = await snapshot(page);
    expect(layout(s)).toEqual(defaults);
    expect(s.food).toHaveLength(food);
    expect(s.predator === null).toBe(predator);
  }
  // Remove one rock to form a custom layout, then preserve it through Restart and off/on.
  await page.getByRole('button', { name: 'Top view' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('radio', { name: 'Remove', exact: true }).click();
  const column = (await snapshot(page)).obstacles.find(o => o.kind === 'column');
  const p = await page.evaluate(([x, z]) => window.aquaswarmProjectPoint(x, 17, z), [column.x, column.z]);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).obstacles.length).toBe(4);
  const custom = layout(await snapshot(page));
  await page.getByRole('tab', { name: 'Rules' }).click();
  await page.getByRole('button', { name: 'No alignment', exact: true }).click();
  expect(layout(await snapshot(page))).toEqual(custom);
  await page.getByRole('tab', { name: 'Scenarios' }).click();
  await page.getByRole('button', { name: 'Restart', exact: true }).click();
  expect(layout(await snapshot(page))).toEqual(custom);
  await page.getByRole('checkbox', { name: 'Obstacles', exact: true }).uncheck();
  expect((await snapshot(page)).obstacles).toEqual([]);
  await expect(page.getByRole('radio', { name: 'Boulder', exact: true })).toBeDisabled();
  await page.getByRole('radio', { name: 'Inspect', exact: true }).click();
  expect((await snapshot(page)).tool).toBe('inspect');
  await page.locator('[data-scenario="feeding"]').click();
  expect((await snapshot(page)).obstacles).toEqual([]);
  await page.getByRole('checkbox', { name: 'Obstacles', exact: true }).check();
  expect(layout(await snapshot(page))).toEqual(custom);
  expect((await snapshot(page)).food).toHaveLength(3);
  await page.getByRole('button', { name: 'Restore default layout' }).click();
  expect(layout(await snapshot(page))).toEqual(defaults);
  expect((await snapshot(page)).food).toHaveLength(3);
  await page.getByRole('checkbox', { name: 'Obstacles', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: /Feeding challenge/ }).click();
  expect((await snapshot(page)).obstacles.map(o => o.kind)).toEqual(['boulder', 'boulder', 'column', 'column']);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: /Explore the lab/ }).click();
  expect(layout(await snapshot(page))).toEqual(defaults);
});

test('observation: inspect a fish, follow it, sensing ranges, rule presets, selection cleared on restart', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page, 'explore');
  // Inspect tool, then a click on a fish selects it: inspector panel and state tag appear.
  await expect(page.locator('#tool-hint')).toContainText('Select Inspect, then click or tap a fish');
  await page.keyboard.press('KeyI');
  expect((await snapshot(page)).tool).toBe('inspect');
  await expect(page.locator('#tool-hint')).toContainText('Click a fish to inspect it');
  await page.getByRole('button', { name: 'Pause' }).click();
  let s = await snapshot(page);
  const fish = s.fish.reduce((a, b) => (Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) ? a : b));
  const p = await page.evaluate(id => window.aquaswarmProject(id), fish.id);
  await page.mouse.click(p.x, p.y);
  await expect.poll(async () => (await snapshot(page)).selected).not.toBeNull();
  const id = (await snapshot(page)).selected;
  await expect(page.locator('#inspector')).toBeVisible();
  await expect(page.locator('#inspector')).toContainText(`Fish #${id}`);
  await expect(page.locator('#inspector')).toContainText('Neighbours');
  await expect(page.locator('.inspector-key')).toHaveAttribute('open', '');
  await expect(page.getByText(/Personal space \(Separation/)).toBeVisible();
  await expect(page.locator('#fish-tag')).toContainText(`#${id} Cruising`);
  // A click on empty water selects nothing and says why.
  const corner = await page.evaluate(() => window.aquaswarmProjectPoint(-21, 1, 13));
  await page.mouse.click(corner.x, corner.y);
  await expect(page.locator('#toast')).toContainText('No fish there');
  expect((await snapshot(page)).selected).toBe(id);
  await page.getByRole('button', { name: 'Resume' }).click();
  // V follows the fish: the camera target moves onto it. Esc clears the selection, then finishes.
  await page.keyboard.press('KeyV');
  expect((await snapshot(page)).follow).toBe(true);
  await expect(page.getByRole('button', { name: 'Follow' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => {
    const snap = await snapshot(page), f = snap.fish.find(f => f.id === id), t = snap.rendering.target;
    return Math.hypot(f.x - t.x, f.y - t.y, f.z - t.z);
  }, { timeout: 8000 }).toBeLessThan(2);
  await page.keyboard.press('Escape');
  s = await snapshot(page);
  expect(s.selected).toBeNull();
  expect(s.follow).toBe(false);
  expect(s.game.phase).toBe('active');
  await expect(page.locator('#inspector')).toBeHidden();
  await expect(page.locator('#fish-tag')).toBeHidden();
  // Restart clears an old selection.
  const q = await page.evaluate(i => window.aquaswarmProject(i), id);
  await page.mouse.click(q.x, q.y);
  await page.getByRole('button', { name: 'Restart' }).click();
  expect((await snapshot(page)).selected).toBeNull();
  await expect(page.locator('#inspector')).toBeHidden();
  // Sensing ranges switch.
  await page.getByRole('tab', { name: 'Display' }).click();
  await page.locator('label:has(#ranges)').click();
  expect((await snapshot(page)).ranges).toBe(true);
  // Rule presets restart the running scenario from the seed with one change, and survive Restart.
  await page.getByRole('tab', { name: 'Scenarios' }).click();
  await page.getByRole('button', { name: /^Feeding/ }).click();
  await page.getByRole('tab', { name: 'Rules' }).click();
  await page.getByRole('button', { name: 'No cohesion' }).click();
  s = await snapshot(page);
  expect(s.preset).toBe('no-cohesion');
  expect(s.enabled).toEqual({ separation: true, alignment: true, cohesion: false });
  expect(s.food.length).toBe(3);
  expect(s.time).toBeLessThan(0.5);
  await expect(page.locator('#cohesion-enabled')).not.toBeChecked();
  await expect(page.locator('#preset-detail')).toContainText('drifts apart');
  await page.getByRole('button', { name: 'Restart' }).click();
  expect((await snapshot(page)).enabled.cohesion).toBe(false);
  await page.getByRole('button', { name: 'No alignment' }).click();
  await page.locator('label:has(#alignment-enabled)').click();
  await page.locator('#cohesion-weight').press('ArrowRight');
  await expect(page.locator('#preset-detail')).toContainText('Custom');
  await expect(page.getByRole('button', { name: 'No alignment' })).toHaveAttribute('aria-pressed', 'false');
  const custom = await snapshot(page);
  expect(custom.enabled.alignment).toBe(true);
  expect(custom.weights.cohesion).not.toBe(0.55);
  await page.getByRole('button', { name: 'Restart' }).click();
  expect(await snapshot(page)).toMatchObject({ preset: 'custom', weights: custom.weights, enabled: custom.enabled });
  await page.getByRole('tab', { name: 'Scenarios' }).click();
  await page.getByRole('button', { name: /^Cruise/ }).click();
  expect(await snapshot(page)).toMatchObject({ preset: 'custom', weights: custom.weights, enabled: custom.enabled });
  await page.getByRole('tab', { name: 'Rules' }).click();
  await page.getByRole('button', { name: 'Tight school' }).click();
  s = await snapshot(page);
  expect(s.weights).toEqual({ separation: 1.2, alignment: 2, cohesion: 1.6 });
  expect(s.enabled.cohesion).toBe(true);
  await page.getByRole('button', { name: 'Default school' }).click();
  expect((await snapshot(page)).weights).toEqual({ separation: 2.4, alignment: 1.1, cohesion: 0.55 });
  // The challenge always uses the default rules, whatever preset the lab had.
  await page.getByRole('button', { name: 'No separation' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /Feeding challenge/ }).click();
  s = await snapshot(page);
  expect(s.enabled).toEqual({ separation: true, alignment: true, cohesion: true });
  await expect(page.locator('#click-tools')).toBeHidden();
  expect(errors).toEqual([]);
});

test('population slider and stress test', async ({ page }) => {
  test.setTimeout(90000);
  await open(page, 'explore');
  await page.getByRole('tab', { name: 'Stress test' }).click();
  await page.locator('#population-input').focus();
  await page.keyboard.press('End');
  await expect.poll(async () => (await snapshot(page)).fish.length).toBe(2000);
  await expect(page.locator('#population')).toContainText('2000');
  await page.keyboard.press('Home');
  await expect.poll(async () => (await snapshot(page)).fish.length).toBe(10);
  await page.getByRole('button', { name: /Run stress test/ }).click();
  await expect.poll(async () => (await snapshot(page)).stress.results.length, { timeout: 60000 }).toBeGreaterThan(1);
  // Regression: pausing stops the test instead of recording paused frames as results.
  const recorded = (await snapshot(page)).stress.results.length;
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const after = await snapshot(page);
  expect(after.stress.running).toBe(false);
  expect(after.stress.results).toHaveLength(recorded);
  expect(after.fish).toHaveLength(10);
  for (const row of after.stress.results) expect(row.fps).toBeGreaterThan(0);
});

test('mobile layout: menu and lab fit the viewport and controls are reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: /Explore the lab/ }).click();
  await expect(page.locator('canvas')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#pause').scrollIntoViewIfNeeded(); await page.locator('#pause').click();
  await expect(page.locator('#pause')).toHaveText('Resume');
  const inspect = page.getByRole('radio', { name: 'Inspect' });
  const inspectLabel = inspect.getByText('Inspect', { exact: true });
  expect(await inspectLabel.evaluate(label => Number.parseFloat(getComputedStyle(label).fontSize))).toBeGreaterThan(0);
  await inspect.click();
  await expect(page.locator('#tool-hint')).toContainText('tap on a touchscreen');
  const { fish } = await snapshot(page);
  const middle = fish.reduce((a, b) => Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) ? a : b);
  const point = await page.evaluate(id => window.aquaswarmProject(id), middle.id);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('#inspector')).toBeVisible();
  await expect(page.getByText(/Personal space \(Separation/)).toBeHidden();
  await page.getByText('Overlay legend').click();
  await expect(page.getByText(/Personal space \(Separation/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await page.locator('#predator').click();
  expect((await snapshot(page)).predator).not.toBeNull();
});
