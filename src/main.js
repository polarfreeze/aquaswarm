import './style.css';
import { Simulation, FixedClock, CONFIG, CHALLENGE, CHALLENGE_LAYOUT, DEFAULT_WEIGHTS, RULES, STATE_NAMES } from './simulation.js';
import { SwimAnimator } from './animation.js';
import { createScene, STATE_COLORS } from './scene.js';

const RULE_TEXT = {
  separation: ['Separation', 'Steer away from fish closer than 1.65 u. Higher values create more personal space.'],
  alignment: ['Alignment', 'Match the average heading of neighbours within 7 u. Higher values give coordinated travel.'],
  cohesion: ['Cohesion', 'Steer toward the local centre of neighbours. Higher values pull groups tighter.'],
};
const SCENARIOS = {
  cruise: ['Cruise', 'Boids only. No food, no predator.'],
  feeding: ['Feeding', 'Three pellets at mid-depth.'],
  predator: ['Predator', 'One hunting predator.'],
  combined: ['Feed + predator', 'Food and danger together: escape wins.'],
};
const DEFAULT_OBSTACLES = [['boulder', -12, 4], ['boulder', 11, -5], ['column', -3, -6], ['column', 2, 6], ['column', 15, 8]];
// Click tools: what a click in the tank does. Keys in brackets.
const TOOLS = {
  food: ['Food', 'F', 'Click the water to drop food.'],
  boulder: ['Boulder', 'B', 'Click the sand to place a boulder.'],
  column: ['Coral', 'O', 'Click the sand to place a coral column.'],
  remove: ['Remove', 'X', 'Click a boulder or coral column to remove it.'],
  inspect: ['Inspect', 'I', 'Click a fish to inspect it, or tap on a touchscreen.'],
};
const EXPLORE_HINT = 'Select Inspect, then click or tap a fish. Click or tap the water with Food to feed.';
const OBSTACLE_TOOLS = ['boulder', 'column', 'remove'];
// Rule comparisons: each preset restarts the current scenario from the same seed,
// so the difference on screen comes from the rules alone.
const PRESETS = {
  default: ['Default school', 'All three rules at their default weights.', {}],
  'no-separation': ['No separation', 'Fish crowd into a dense ball; only body contact keeps them apart.', { off: ['separation'] }],
  'no-alignment': ['No alignment', 'Fish stay together but mill around without a shared heading.', { off: ['alignment'] }],
  'no-cohesion': ['No cohesion', 'Fish align locally, but the school drifts apart into small groups.', { off: ['cohesion'] }],
  'rules-off': ['All rules off', 'Each fish swims alone and only reacts to the walls.', { off: RULES }],
  tight: ['Tight school', 'Strong cohesion and alignment, weak separation.', { weights: { separation: 1.2, alignment: 2, cohesion: 1.6 } }],
};
const STATE_LABEL = ['Cruising', 'Feeding', 'Fleeing'];
const STRESS_LEVELS = [100, 250, 500, 1000, 1500, 2000];
const BEST_KEY = 'aquaswarm.challengeBest';
const icon = {
  predator: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 11c3-4 9-5 14-2l2-3v8l-2-3c-5 3-11 2-14 0z"/><path d="M9 7.4 10.5 4l1.5 3.6"/></svg>',
  clear: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/></svg>',
  food: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="7" r="2.4"/><path d="M6.5 13.5l1 2.5M13.5 13.5l-1 2.5M10 12.5v4"/></svg>',
  boulder: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 16c0-5 3-9.5 7.5-9.5 4.6 0 7.5 4.3 7.5 9.5z"/><path d="M8 9.5l2 2.2 2.3-1.4"/></svg>',
  column: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 17V5.5C7 3.8 8.3 3 10 3s3 .8 3 2.5V17"/><path d="M5 17h10M9.2 7.5h.1M10.8 11h.1M9.4 14h.1"/></svg>',
  clearRocks: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 16c0-4.6 2.8-8.6 6.8-8.8M17.5 16c0-2.6-.9-5-2.4-6.5"/><path d="M11.5 3.5l6 6M17.5 3.5l-6 6"/></svg>',
  remove: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M7.5 7.5l5 5M12.5 7.5l-5 5"/></svg>',
  inspect: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3 17 17"/></svg>',
};
const toggle = (id, label, checked = false) =>
  `<label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} aria-label="${label}"><span aria-hidden="true"></span></label>`;
const statesCard = `<div class="card">
    <h3>Behaviour states</h3>
    <ol class="states">
      <li><b style="--c:${STATE_COLORS[2]}"></b><div><strong>Flee</strong><span>Predator within ${CONFIG.fleeEnter} u. Stays until it is beyond ${CONFIG.fleeExit} u and at least ${CONFIG.fleeHold} s have passed. Top speed ${CONFIG.fleeSpeed} u/s.</span></div></li>
      <li><b style="--c:${STATE_COLORS[1]}"></b><div><strong>Feed</strong><span>Pellet within ${CONFIG.feedEnter} u; gives up beyond ${CONFIG.feedExit} u or when the pellet is eaten or expires.</span></div></li>
      <li><b style="--c:${STATE_COLORS[0]}"></b><div><strong>Cruise</strong><span>Boids rules only, top speed ${CONFIG.maxSpeed} u/s.</span></div></li>
    </ol>
    <p class="note">Priority runs top to bottom: escape always wins over food.</p>
  </div>`;

document.querySelector('#app').innerHTML = `
  <header class="masthead">
    <a class="brand" href="./" aria-label="AquaSwarm home"><span class="brand-mark" aria-hidden="true">≈</span>AquaSwarm<span class="brand-sub">COLLECTIVE BEHAVIOUR LAB</span></a>
    <div class="masthead-right">
      <nav class="masthead-meta" aria-label="Keyboard shortcuts"><kbd>Space</kbd> pause <kbd>R</kbd> restart <kbd>F</kbd><kbd>B</kbd><kbd>O</kbd><kbd>X</kbd><kbd>I</kbd> tools <kbd>V</kbd> follow <kbd>Esc</kbd> finish</nav>
      <button id="menu" class="menu-button" hidden>Menu</button>
    </div>
  </header>
  <main>
    <section class="observation" aria-label="Aquarium observation">
      <div class="scene-heading">
        <div><span class="eyebrow" id="eyebrow">BOIDS · STATE MACHINE · PROCEDURAL SWIMMING</span><h1 id="headline">Feed them. Frighten them.</h1><p id="tool-hint">Click the water to drop food. Drag to orbit, scroll to zoom.</p></div>
        <div class="pills"><span class="live-state" id="status" role="status">Running</span><span class="pill" id="fps" title="Rendered frames per second">— FPS</span></div>
      </div>
      <div class="hud" id="hud" hidden aria-label="Challenge progress">
        <div><span>TIME LEFT</span><strong id="hud-time">1:30</strong></div>
        <div class="hud-meals"><span>MEALS EATEN</span><strong id="hud-meals">0.0 <small>/ ${CHALLENGE.meals}</small></strong>
          <div class="meter" role="progressbar" aria-label="Meals eaten" aria-valuemin="0" aria-valuemax="${CHALLENGE.meals}" aria-valuenow="0" id="hud-meter"><i id="hud-fill"></i></div>
          <p class="hud-meals-hint">Counts up when fish eat.</p></div>
      </div>
      <div id="aquarium"><div id="loading" role="status">Preparing the aquarium…</div></div>
      <div id="fish-tag" class="fish-tag" hidden></div>
      <aside id="inspector" class="inspector" aria-label="Selected fish" hidden></aside>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>
      <div class="scene-bar">
        <div class="toolbar" role="group" aria-label="Interaction">
          <div class="click-tools" id="click-tools" role="radiogroup" aria-label="Click tool">${Object.entries(TOOLS).map(([id, [label, key]]) =>
            `<button class="tool-option" role="radio" data-tool="${id}" aria-checked="${id === 'food'}" title="${label} (${key})">${icon[id]}<span>${label}</span></button>`).join('')}</div>
          <button id="predator" class="tool danger" aria-pressed="false">${icon.predator}<span>Release predator</span></button>
          <button id="clear-food" class="tool" title="Remove all pellets (C)">${icon.clear}Clear food</button>
          <button id="clear-obstacles" class="tool" title="Remove all boulders and coral">${icon.clearRocks}Clear rocks</button>
        </div>
        <div class="view-tools" role="group" aria-label="Camera view"><button id="perspective" class="selected" aria-pressed="true">Perspective</button><button id="top" aria-pressed="false">Top view</button><button id="expand" aria-pressed="false">Expand</button></div>
      </div>
      <div class="readouts" aria-label="Live simulation measurements">
        <div><span>POPULATION</span><strong id="population">100 <small>fish</small></strong></div>
        <div><span>MEAN SPEED</span><strong id="speed">0.00 <small>u/s</small></strong></div>
        <div title="Magnitude of the average unit heading; 100% means all fish face the same way."><span>HEADING AGREEMENT</span><strong id="agreement">0 <small>%</small></strong></div>
        <div class="behaviour"><span>BEHAVIOUR</span>
          <div class="state-bar" aria-hidden="true">${STATE_NAMES.map(name => `<i id="bar-${name}"></i>`).join('')}</div>
          <div class="state-legend">${STATE_NAMES.map((name, i) => `<span><b style="--c:${STATE_COLORS[i]}"></b>${STATE_LABEL[i]} <em id="count-${name}">0</em></span>`).join('')}</div>
        </div>
      </div>
    </section>
    <aside class="controls" aria-label="Simulation controls">
      <div class="tabs" id="tabs" role="tablist" aria-label="Control panels">
        ${[['scenes', 'Scenarios'], ['rules', 'Rules'], ['view', 'Display'], ['perf', 'Stress test']].map(([id, label], i) =>
          `<button role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`).join('')}
      </div>
      <div class="panels">
        <section class="panel" id="panel-scenes" role="tabpanel" aria-labelledby="tab-scenes">
          <section class="card environment" aria-labelledby="environment-title">
            <h2 id="environment-title">Environment</h2>
            <div class="option"><div><strong>Obstacles</strong><span>Rocks and coral stay in place when you switch behaviour. Turn off for open water.</span></div>${toggle('environment-obstacles', 'Obstacles', true)}</div>
            <button id="restore-obstacles" class="secondary wide">Restore default layout</button>
          </section>
          <h2>Behaviour scenarios</h2>
          <p class="lede">Each behaviour restarts fish from seed ${CONFIG.seed} and keeps your environment.</p>
          <div class="scenarios">${Object.entries(SCENARIOS).map(([id, [name, text]]) =>
            `<button class="scenario" data-scenario="${id}"><strong>${name}</strong><span>${text}</span></button>`).join('')}</div>
          ${statesCard}
        </section>
        <section class="panel" id="panel-rules" role="tabpanel" aria-labelledby="tab-rules" hidden>
          <h2>Boids rules</h2>
          <p class="lede">Change one rule and watch what follows. Walls stay active with every rule off.</p>
          ${RULES.map((rule, index) => `<section class="rule card" data-rule="${rule}">
            <div class="rule-heading"><span class="rule-number">0${index + 1}</span><h3>${RULE_TEXT[rule][0]}</h3>${toggle(`${rule}-enabled`, `Enable ${rule}`, true)}</div>
            <div class="slider-heading"><label for="${rule}-weight">Weight</label><output for="${rule}-weight" id="${rule}-value"></output></div>
            <input type="range" id="${rule}-weight" min="0" max="3" step="0.05" aria-describedby="${rule}-description">
            <p class="rule-detail" id="${rule}-description">${RULE_TEXT[rule][1]}</p>
          </section>`).join('')}
          <div class="card">
            <h3>Compare rules</h3>
            <p class="note">Restarts the current scenario from seed ${CONFIG.seed} with the selected rule settings.</p>
            <div class="presets">${Object.entries(PRESETS).map(([id, [name, text]]) =>
              `<button class="preset" data-preset="${id}" title="${text}">${name}</button>`).join('')}</div>
            <p class="preset-detail" id="preset-detail" aria-live="polite">${PRESETS.default[1]}</p>
          </div>
          <div class="card options">
            <div class="option"><div><strong>Body contact</strong><span>Fish bodies push each other apart instead of overlapping, even with separation off.</span></div>${toggle('collisions', 'Body contact', true)}</div>
            <div class="option"><div><strong>Obstacle avoidance</strong><span>Fish look ${CONFIG.avoidLookahead} s ahead and steer around rocks. Off: they swim into them and only slide off the surface.</span></div>${toggle('avoidance', 'Obstacle avoidance', true)}</div>
          </div>
        </section>
        <section class="panel" id="panel-view" role="tabpanel" aria-labelledby="tab-view" hidden>
          <h2>Animation &amp; display</h2>
          <p class="lede">Swimming is a travelling wave in the vertex shader; its frequency and amplitude follow each fish's speed.</p>
          <div class="card options">
            <div class="option"><div><strong>Swim animation</strong><span>Tail beat and turning bend. Off shows the rigid model.</span></div>${toggle('swim', 'Swim animation', true)}</div>
            <div class="option"><div><strong>Colour by state</strong><span>Green feeding, red fleeing.</span></div>${toggle('color-state', 'Colour by state', true)}</div>
            <div class="option"><div><strong>Show sensing ranges</strong><span>Food attraction (${CONFIG.feedEnter} u) and predator flee rings (${CONFIG.fleeEnter} u enter, ${CONFIG.fleeExit} u exit).</span></div>${toggle('ranges', 'Show sensing ranges')}</div>
          </div>
        </section>
        <section class="panel" id="panel-perf" role="tabpanel" aria-labelledby="tab-perf" hidden>
          <h2>Population &amp; stress test</h2>
          <p class="lede">Neighbour search uses a uniform grid with ${CONFIG.perception}-unit cells. Each frame spends at most 12 ms on simulation steps, so an overloaded simulation slows down while the view stays responsive.</p>
          <div class="card">
            <div class="slider-heading"><label for="population-input">Fish</label><output id="population-value"></output></div>
            <input type="range" id="population-input" min="${CONFIG.minCount}" max="${CONFIG.maxCount}" step="10">
            <div class="range-labels"><span>${CONFIG.minCount}</span><span>${CONFIG.maxCount}</span></div>
          </div>
          <button id="stress" class="secondary wide">Run stress test (${STRESS_LEVELS[0]}–${STRESS_LEVELS.at(-1)} fish)</button>
          <table class="stress-table" aria-label="Stress test results"><thead><tr><th>Fish</th><th>FPS</th><th>Sim ms / step</th><th>Real-time</th></tr></thead><tbody id="stress-results"><tr><td colspan="4">No run yet.</td></tr></tbody></table>
          <p class="note" id="stress-summary">Each level runs for about 3 seconds. FPS depends on this device and browser.</p>
        </section>
        <section class="panel" id="panel-challenge" aria-label="Challenge" hidden>
          <h2>Feeding challenge</h2>
          <p class="lede">Get the school to eat ${CHALLENGE.meals} meals in ${CHALLENGE.seconds} seconds. A hunting predator patrols the tank, and fish that flee stop eating.</p>
          <div class="card">
            <h3>Tips</h3>
            <ul class="tips">
              <li>Drop food close to the school. Fish only notice food within ${CONFIG.feedEnter} u.</li>
              <li>Keep food away from the predator: fish within ${CONFIG.fleeEnter} u of it flee and stop eating.</li>
              <li>At most ${CONFIG.maxFood} pellets at once; a new one replaces the oldest, so spamming wastes food.</li>
              <li>The predator hunts for ${CONFIG.predatorHunt} s, then rests for ${CONFIG.predatorRest} s.</li>
              <li>Rocks and coral block sight: fish behind them do not see the predator, and it cannot target them (closer than ${CONFIG.coverSense} u they still feel it).</li>
            </ul>
          </div>
          <div class="card challenge-stats">
            <div><span>Food dropped</span><strong id="ch-drops">0</strong></div>
            <div><span>Times fish fled</span><strong id="ch-flees">0</strong></div>
            <div><span>Best time</span><strong id="ch-best">—</strong></div>
          </div>
          ${statesCard}
        </section>
      </div>
      <div class="transport"><button id="pause" class="primary">Pause</button><button id="reset" class="secondary">Restart</button><button id="finish" class="secondary">Finish</button></div>
    </aside>
  </main>
  <footer><span>Local rules → collective behaviour</span><span>Seed ${CONFIG.seed} <span class="footer-divider">/</span> <span id="sim-time">00:00</span> simulated</span></footer>
  <div class="screen" id="screen" role="dialog" aria-modal="true" aria-labelledby="screen-title"><div class="screen-card" id="screen-card"></div></div>
`;

const $ = selector => document.querySelector(selector);
const simulation = new Simulation();
const clock = new FixedClock();
const animator = new SwimAnimator(CONFIG.maxCount);
const predatorAnimator = new SwimAnimator(1, { frequencyScale: 0.55, amplitudeScale: 0.85 });
let scene;
try {
  scene = createScene($('#aquarium'));
  $('#loading').remove();
} catch (error) {
  $('#loading').textContent = 'The 3D view could not start. Please use a browser with WebGL 2 and hardware acceleration enabled, then reload.';
  console.error(error);
  document.querySelectorAll('button, input').forEach(input => input.disabled = true);
  $('#status').textContent = 'Unavailable';
  $('#screen').hidden = true;
  throw error;
}

const ui = { swim: true, colorByState: true, ranges: false, stress: null, stressResults: [], tool: 'food', selected: null, follow: false, preset: 'default', customRules: null, obstaclesEnabled: true, obstacleLayout: DEFAULT_OBSTACLES.map(o => [...o]) };
scene.setColorMode('state');
// Game loop: 'menu' (start screen) → 'active' (explore or challenge) → 'ended' (results).
const game = { phase: 'menu', mode: null, scenario: null, result: null, session: null, best: loadBest() };

function loadBest() { try { return Number(localStorage.getItem(BEST_KEY)) || null; } catch { return null; } }
function saveBest(seconds) { try { localStorage.setItem(BEST_KEY, String(seconds)); } catch { /* storage unavailable */ } }

let toastTimer;
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 1800);
}

function syncControls() {
  for (const rule of RULES) {
    const value = simulation.weights[rule];
    $(`#${rule}-weight`).value = value;
    $(`#${rule}-weight`).disabled = !simulation.enabled[rule];
    $(`#${rule}-value`).value = value.toFixed(2);
    $(`#${rule}-enabled`).checked = simulation.enabled[rule];
    $(`[data-rule="${rule}"]`).classList.toggle('disabled-rule', !simulation.enabled[rule]);
  }
  $('#collisions').checked = simulation.collisions;
  $('#avoidance').checked = simulation.avoidance;
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.setAttribute('aria-checked', String(button.dataset.tool === ui.tool));
    button.disabled = !ui.obstaclesEnabled && OBSTACLE_TOOLS.includes(button.dataset.tool);
  }
  $('#environment-obstacles').checked = ui.obstaclesEnabled;
  for (const button of document.querySelectorAll('[data-preset]')) {
    const selected = button.dataset.preset === ui.preset;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  const presetDetail = $('#preset-detail');
  const activeDescription = ui.preset === 'custom'
    ? 'Custom · Uses your rule settings when you restart or change scenarios.'
    : PRESETS[ui.preset][1];
  if (presetDetail.textContent !== activeDescription) presetDetail.textContent = activeDescription;
  $('#pause').textContent = simulation.paused ? 'Resume' : 'Pause';
  $('#status').classList.toggle('paused', simulation.paused);
  const predator = Boolean(simulation.predator), challenge = game.mode === 'challenge';
  $('#click-tools').hidden = challenge;
  $('#clear-obstacles').hidden = challenge;
  $('#clear-obstacles').disabled = !simulation.obstacles.length;
  $('#predator').classList.toggle('selected', predator);
  $('#predator').setAttribute('aria-pressed', String(predator));
  $('#predator').disabled = challenge;
  $('#predator span').textContent = challenge ? 'Predator hunting' : predator ? 'Remove predator' : 'Release predator';
  $('#population-input').value = simulation.fish.length;
  $('#population-value').value = simulation.fish.length;
  $('#population-input').disabled = Boolean(ui.stress);
  $('#stress').textContent = ui.stress ? 'Stop stress test' : `Run stress test (${STRESS_LEVELS[0]}–${STRESS_LEVELS.at(-1)} fish)`;
  $('#finish').textContent = challenge ? 'Give up' : 'Finish';
}

function pause() {
  // Pausing mid-stress-test would record frames with no simulation as results, so it stops the test.
  if (!simulation.paused && ui.stress) stopStress();
  simulation.paused = !simulation.paused; clock.clear(); syncControls(); updateReadouts();
}
function setView(view) {
  setFollow(false);
  scene.resetCamera(view);
  for (const name of ['perspective', 'top']) {
    $(`#${name}`).classList.toggle('selected', name === view);
    $(`#${name}`).setAttribute('aria-pressed', String(name === view));
  }
}
// Restart resets fish, food and predator. Obstacles placed in the lab stay unless asked otherwise.
function restart(keepObstacles = false) {
  stopStress();
  const kept = keepObstacles ? simulation.obstacles : [];
  select(null);
  simulation.reset(); clock.clear(); animator.reset(); predatorAnimator.reset();
  for (const o of kept) simulation.addObstacle(o.kind, o.x, o.z);
  applyPreset();
  document.querySelectorAll('.scenario').forEach(b => b.classList.remove('selected'));
}
// Restores the Explore rules to the freshly reset simulation.
// The challenge always plays with the default rules.
function applyPreset() {
  if (game.mode === 'challenge') return;
  if (ui.preset === 'custom') {
    for (const rule of RULES) {
      simulation.setWeight(rule, ui.customRules.weights[rule]);
      simulation.setEnabled(rule, ui.customRules.enabled[rule]);
    }
    return;
  }
  const { off = [], weights = {} } = PRESETS[ui.preset][2];
  for (const rule of RULES) {
    simulation.setWeight(rule, weights[rule] ?? DEFAULT_WEIGHTS[rule]);
    simulation.setEnabled(rule, !off.includes(rule));
  }
}
function choosePreset(id) {
  ui.preset = id;
  ui.customRules = null;
  const scenario = game.scenario;
  if (scenario) runScenario(scenario); else { restart(true); game.session = newSession(); syncControls(); }
  toast(`${PRESETS[id][0]}: restarted from seed ${CONFIG.seed}`);
}

function keepCustomRules() {
  ui.preset = 'custom';
  ui.customRules = { weights: { ...simulation.weights }, enabled: { ...simulation.enabled } };
  syncControls();
}

// Selection: the inspected fish gets a perception sphere, heading arrow and state tag in the scene,
// and the inspector panel lists what it senses.
function select(id) {
  ui.selected = id;
  if (id === null) {
    $('#inspector').hidden = true; $('#fish-tag').hidden = true;
    setFollow(false);
    return;
  }
  $('#inspector').hidden = false;
  $('#inspector').innerHTML = `
    <div class="inspector-head"><strong>Fish #${id}</strong>
      <button id="follow-fish" class="follow" aria-pressed="false" title="Camera follows this fish (V)">Follow</button>
      <button id="close-inspector" aria-label="Clear selection" title="Clear selection (Esc)">×</button></div>
    <div id="inspector-body"></div>
    <details class="inspector-key"${matchMedia('(max-width: 800px)').matches ? '' : ' open'}>
      <summary>Overlay legend</summary>
      <ul>
        <li><span class="key-perception" aria-hidden="true"></span>Perception sphere (${CONFIG.perception} u)</li>
        <li><span class="key-separation" aria-hidden="true"></span>Personal space (Separation, ${CONFIG.separationRadius} u)</li>
        <li><span class="key-velocity" aria-hidden="true">➜</span>Velocity arrow</li>
      </ul>
    </details>`;
  $('#follow-fish').addEventListener('click', () => setFollow(!ui.follow));
  $('#close-inspector').addEventListener('click', () => select(null));
  setFollow(ui.follow);
  updateInspector(); updateFishTag();
}
function setFollow(on) {
  const wasFollowing = ui.follow;
  ui.follow = on && ui.selected !== null;
  if (ui.follow) scene.setFollow(true);
  else if (wasFollowing) scene.setFollow(false);
  const button = $('#follow-fish');
  if (button) { button.setAttribute('aria-pressed', String(ui.follow)); button.classList.toggle('selected', ui.follow); }
}
function setTool(tool) {
  if (game.mode === 'challenge' || !TOOLS[tool] || (!ui.obstaclesEnabled && OBSTACLE_TOOLS.includes(tool))) return;
  ui.tool = tool;
  scene.setGhost(null);
  $('#tool-hint').textContent = `${TOOLS[tool][2]} Drag to orbit, scroll to zoom.`;
  syncControls();
}
function placeObstacle(kind, x, z) {
  const problem = simulation.placementProblem(kind, x, z);
  if (problem) { toast(problem); return; }
  simulation.addObstacle(kind, x, z);
  rememberObstacleLayout();
  toast(kind === 'boulder' ? 'Boulder placed' : 'Coral column placed');
  syncControls();
}
function removeObstacle(id) {
  if (id === null || !simulation.removeObstacle(id)) { toast('Click a boulder or coral column to remove it'); return; }
  scene.setGhost(null);
  rememberObstacleLayout();
  toast('Obstacle removed');
  syncControls();
}
function rememberObstacleLayout() { ui.obstacleLayout = simulation.obstacles.map(o => [o.kind, o.x, o.z]); }
function clearObstacles() { simulation.clearObstacles(); rememberObstacleLayout(); scene.setGhost(null); toast('Rocks cleared'); syncControls(); }
function setObstaclesEnabled(enabled) {
  if (game.mode !== 'explore' || enabled === ui.obstaclesEnabled) return;
  if (!enabled) rememberObstacleLayout();
  ui.obstaclesEnabled = enabled;
  simulation.clearObstacles();
  if (enabled) for (const [kind, x, z] of ui.obstacleLayout) simulation.addObstacle(kind, x, z);
  else if (OBSTACLE_TOOLS.includes(ui.tool)) setTool('food');
  scene.setGhost(null);
  syncControls();
  toast(enabled ? 'Obstacle environment restored' : 'Open water: obstacle layout saved');
}
function restoreDefaultObstacles() {
  if (game.mode !== 'explore') return;
  ui.obstaclesEnabled = true;
  ui.obstacleLayout = DEFAULT_OBSTACLES.map(o => [...o]);
  simulation.clearObstacles();
  for (const [kind, x, z] of ui.obstacleLayout) simulation.addObstacle(kind, x, z);
  scene.setGhost(null);
  syncControls();
  toast('Default obstacle layout restored');
}
function setPredator(on) {
  if (game.mode === 'challenge') return;
  simulation.setPredator(on); predatorAnimator.reset();
  syncControls();
  toast(on ? 'Predator released: nearby fish flee' : 'Predator removed: fish recover');
}
function dropFood(x, z, y) {
  const before = simulation.food.length;
  const pellet = simulation.addFood(x, z, y);
  if (!pellet) return;
  if (game.session) game.session.drops++;
  if (y === undefined) scene.ripple(pellet.x, pellet.z);
  toast(before >= CONFIG.maxFood ? `At most ${CONFIG.maxFood} pellets: the oldest was replaced` : 'Food dropped: it sinks slowly');
}
function clearFood() { simulation.clearFood(); toast('Food cleared'); }
function runScenario(name) {
  if (!SCENARIOS[name]) return;
  restart(true);
  if (name === 'feeding' || name === 'combined') for (const [x, z] of [[-10, 4], [4, -6], [13, 7]]) simulation.addFood(x, z, 11);
  if (name === 'predator' || name === 'combined') simulation.setPredator(true);
  for (const button of document.querySelectorAll('.scenario')) button.classList.toggle('selected', button.dataset.scenario === name);
  game.scenario = name;
  game.session = newSession();
  syncControls(); updateReadouts();
  toast(`${SCENARIOS[name][0]} scenario from seed ${CONFIG.seed}`);
}

// ---- Game states -----------------------------------------------------------------------------
const newSession = () => ({ drops: 0, peakFeed: 0, peakFlee: 0 });
const meals = () => simulation.foodEaten / CONFIG.foodAmount;

function showScreen(html, focus) {
  $('#screen-card').innerHTML = html;
  $('#screen').hidden = false;
  document.body.classList.add('screen-open');
  for (const el of document.querySelectorAll('main, header, footer')) el.inert = true;
  $(focus)?.focus();
}
function hideScreen() {
  $('#screen').hidden = true;
  document.body.classList.remove('screen-open');
  for (const el of document.querySelectorAll('main, header, footer')) el.inert = false;
}

function showMenu() {
  game.phase = 'menu'; game.mode = null; game.result = null; game.session = null;
  restart();
  setView('perspective');
  applyMode();
  const best = game.best ? `Your best: ${game.best.toFixed(1)} s` : 'No best time yet';
  showScreen(`
    <p class="screen-eyebrow">CS 549 · COLLECTIVE BEHAVIOUR LAB</p>
    <h2 id="screen-title" class="screen-title">AquaSwarm</h2>
    <p class="screen-lede">One hundred fish follow three local rules. Feed them, frighten them, and watch a school emerge.</p>
    <div class="modes">
      <button class="mode" id="start-explore"><strong>Explore the lab</strong>
        <span>Run behaviour scenarios, compare Boids rules, or inspect a fish. No time limit.</span><em>Start exploring →</em></button>
      <button class="mode" id="start-challenge"><strong>Feeding challenge</strong>
        <span>Feed the school ${CHALLENGE.meals} meals in ${CHALLENGE.seconds} s while a predator hunts. Fish that flee stop eating.</span><em>Start challenge → <small>${best}</small></em></button>
    </div>
    <ul class="how"><li><b>Click the water</b> drop food</li><li><b>Drag / scroll</b> orbit and zoom</li><li><kbd>Space</kbd> pause</li><li><kbd>R</kbd> restart</li><li><kbd>Esc</kbd> finish</li></ul>`, '#start-explore');
  $('#start-explore').addEventListener('click', () => startMode('explore'));
  $('#start-challenge').addEventListener('click', () => startMode('challenge'));
}

function startMode(mode, keepObstacles = false) {
  game.phase = 'active'; game.mode = mode; game.result = null; game.scenario = null;
  restart(keepObstacles && mode === 'explore');
  if (mode === 'challenge') {
    for (const [kind, x, z] of CHALLENGE_LAYOUT) simulation.addObstacle(kind, x, z);
    simulation.setPredator(true);
    ui.tool = 'food';
  } else {
    if (!keepObstacles) {
      ui.obstaclesEnabled = true;
      ui.obstacleLayout = DEFAULT_OBSTACLES.map(o => [...o]);
      for (const [kind, x, z] of ui.obstacleLayout) simulation.addObstacle(kind, x, z);
      ui.tool = 'food';
    }
    game.scenario = 'cruise';
    $('[data-scenario="cruise"]').classList.add('selected');
  }
  game.session = newSession();
  setView('perspective');
  applyMode();
  hideScreen();
  toast(mode === 'challenge' ? `Feed ${CHALLENGE.meals} meals in ${CHALLENGE.seconds} s. Click the water to drop food` : 'Click the water to drop food');
}

// Switches the panels and headings between the lab and the challenge.
function applyMode() {
  const challenge = game.mode === 'challenge';
  $('#tabs').hidden = challenge;
  $('#hud').hidden = !challenge;
  $('#menu').hidden = game.mode === null;
  $('#eyebrow').textContent = challenge ? 'FEEDING CHALLENGE · BEAT THE CLOCK' : 'BOIDS · STATE MACHINE · PROCEDURAL SWIMMING';
  $('#headline').textContent = challenge ? 'Feed the school. Dodge the hunter.' : 'Feed them. Frighten them.';
  $('#tool-hint').textContent = challenge
    ? 'Drop food near the school, behind rocks and away from the predator.'
    : ui.tool === 'food' ? EXPLORE_HINT : `${TOOLS[ui.tool][2]} Drag to orbit, scroll to zoom.`;
  for (const panel of document.querySelectorAll('.panel')) panel.hidden = true;
  if (challenge) $('#panel-challenge').hidden = false;
  else selectTab(tabs.find(tab => tab.getAttribute('aria-selected') === 'true') ?? tabs[0]);
  $('#ch-best').textContent = game.best ? `${game.best.toFixed(1)} s` : '—';
  syncControls(); updateReadouts(); updateHud();
}

function finish(result) {
  if (game.phase !== 'active') return;
  stopStress();
  game.phase = 'ended'; game.result = result;
  simulation.paused = true; clock.clear(); syncControls(); updateReadouts();
  const s = game.session, time = simulation.time, eaten = meals();
  const stat = (label, value) => `<div><span>${label}</span><strong>${value}</strong></div>`;
  const stats = [stat('Meals eaten', eaten.toFixed(1)), stat('Food dropped', s.drops), stat('Times fish fled', simulation.stats.fleeStarts),
    stat('Peak fleeing', `${s.peakFlee} fish`)].join('');
  let title, lede, primary;
  if (game.mode === 'challenge') {
    const newBest = result === 'win' && (!game.best || time < game.best);
    if (newBest) { game.best = time; saveBest(time); }
    title = result === 'win' ? 'School fed!' : result === 'timeout' ? 'Time\'s up' : 'Challenge abandoned';
    lede = result === 'win'
      ? `The school ate ${CHALLENGE.meals} meals in <b>${time.toFixed(1)} s</b>.${newBest ? ' New best time!' : ` Best: ${game.best.toFixed(1)} s.`}`
      : `The school ate ${eaten.toFixed(1)} of ${CHALLENGE.meals} meals. Drop food closer to the school and further from the predator.`;
    primary = 'Play again';
  } else {
    title = 'Session summary';
    lede = `You explored for <b>${formatTime(time)}</b> of simulated time with ${simulation.fish.length} fish.`;
    primary = 'New session';
  }
  showScreen(`
    <p class="screen-eyebrow">${game.mode === 'challenge' ? 'FEEDING CHALLENGE' : 'EXPLORE THE LAB'}</p>
    <h2 id="screen-title" class="screen-title ${result}">${title}</h2>
    <p class="screen-lede">${lede}</p>
    <div class="result-stats">${stats}</div>
    <div class="screen-actions">
      <button class="primary" id="again">${primary}</button>
      ${game.mode === 'explore' ? '<button class="secondary" id="resume">Keep exploring</button>' : ''}
      <button class="secondary" id="to-menu">Main menu</button>
    </div>`, '#again');
  $('#again').addEventListener('click', () => startMode(game.mode));
  $('#resume')?.addEventListener('click', () => { game.phase = 'active'; game.result = null; hideScreen(); pause(); });
  $('#to-menu').addEventListener('click', showMenu);
}

function updateHud() {
  if (game.mode !== 'challenge') return;
  const left = Math.max(0, CHALLENGE.seconds - simulation.time), eaten = Math.min(CHALLENGE.meals, meals());
  const seconds = Math.ceil(left);
  $('#hud-time').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  $('#hud-time').classList.toggle('urgent', left < 15);
  $('#hud-meals').innerHTML = `${eaten.toFixed(1)} <small>/ ${CHALLENGE.meals}</small>`;
  $('#hud-fill').style.width = `${eaten / CHALLENGE.meals * 100}%`;
  $('#hud-meter').setAttribute('aria-valuenow', eaten.toFixed(1));
  $('#ch-drops').textContent = game.session.drops;
  $('#ch-flees').textContent = simulation.stats.fleeStarts;
}
function checkGame() {
  if (game.phase !== 'active') return;
  const counts = simulation.stateCounts();
  game.session.peakFeed = Math.max(game.session.peakFeed, counts.feed);
  game.session.peakFlee = Math.max(game.session.peakFlee, counts.flee);
  if (game.mode !== 'challenge') return;
  if (meals() >= CHALLENGE.meals) finish('win');
  else if (simulation.time >= CHALLENGE.seconds) finish('timeout');
}

// ---- Wiring ----------------------------------------------------------------------------------
for (const rule of RULES) {
  $(`#${rule}-weight`).addEventListener('input', event => { simulation.setWeight(rule, Number(event.target.value)); keepCustomRules(); });
  $(`#${rule}-enabled`).addEventListener('change', event => { simulation.setEnabled(rule, event.target.checked); keepCustomRules(); });
}
$('#collisions').addEventListener('change', event => { simulation.setCollisions(event.target.checked); syncControls(); });
$('#avoidance').addEventListener('change', event => { simulation.setAvoidance(event.target.checked); syncControls(); });
$('#pause').addEventListener('click', pause);
// Restart repeats what is running: the selected scenario, or a fresh session of the current mode.
function restartSession() {
  if (game.scenario) { runScenario(game.scenario); setView('perspective'); }
  else startMode(game.mode, true);
}
$('#reset').addEventListener('click', restartSession);
$('#finish').addEventListener('click', () => finish(game.mode === 'challenge' ? 'abandoned' : 'summary'));
$('#menu').addEventListener('click', showMenu);
$('#perspective').addEventListener('click', () => setView('perspective'));
$('#top').addEventListener('click', () => setView('top'));
$('#expand').addEventListener('click', () => {
  const expanded = document.querySelector('main').classList.toggle('expanded');
  $('#expand').textContent = expanded ? 'Show controls' : 'Expand';
  $('#expand').setAttribute('aria-pressed', String(expanded));
});
$('#predator').addEventListener('click', () => setPredator(!simulation.predator));
$('#clear-food').addEventListener('click', clearFood);
$('#clear-obstacles').addEventListener('click', clearObstacles);
$('#environment-obstacles').addEventListener('change', event => setObstaclesEnabled(event.target.checked));
$('#restore-obstacles').addEventListener('click', restoreDefaultObstacles);
document.querySelectorAll('[data-tool]').forEach(button => button.addEventListener('click', () => setTool(button.dataset.tool)));
document.querySelectorAll('.scenario').forEach(button => button.addEventListener('click', () => runScenario(button.dataset.scenario)));
$('#swim').addEventListener('change', event => { ui.swim = event.target.checked; scene.setSwimEnabled(ui.swim); });
$('#color-state').addEventListener('change', event => { ui.colorByState = event.target.checked; scene.setColorMode(ui.colorByState ? 'state' : 'species'); });
$('#ranges').addEventListener('change', event => { ui.ranges = event.target.checked; scene.setShowRanges(ui.ranges); });
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => choosePreset(button.dataset.preset)));
$('#population-input').addEventListener('input', event => { simulation.setCount(Number(event.target.value)); syncControls(); updateReadouts(); });
$('#stress').addEventListener('click', () => (ui.stress ? stopStress() : startStress()));
// A mouse click leaves focus on the button, and the keyboard handler then ignores Space/R/C
// (Space would click that button again). Drop focus after pointer clicks; keyboard focus stays.
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button && event.detail > 0 && !button.closest('#screen')) button.blur();
});
// The same for switches: clicking one leaves focus on its checkbox.
document.addEventListener('pointerup', event => {
  if (event.target.closest('.switch')) setTimeout(() => document.activeElement?.blur());
});

// Tabs with arrow-key navigation.
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(tab) {
  for (const other of tabs) {
    const active = other === tab;
    other.setAttribute('aria-selected', String(active));
    other.tabIndex = active ? 0 : -1;
    $(`#${other.getAttribute('aria-controls')}`).hidden = !active;
  }
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    const offset = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!offset) return;
    const next = tabs[(i + offset + tabs.length) % tabs.length];
    selectTab(next); next.focus();
  });
});

// A click (not a drag) on the canvas uses the current tool: food at the surface, obstacles on the sand.
let down = null;
const toolKind = () => (game.mode === 'challenge' ? 'food' : ui.tool);
scene.domElement.addEventListener('pointerdown', event => { down = { x: event.clientX, y: event.clientY, t: performance.now() }; });
scene.domElement.addEventListener('pointerup', event => {
  if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6 || performance.now() - down.t > 500) { down = null; return; }
  down = null;
  if (game.phase !== 'active') return;
  const tool = toolKind();
  if (tool === 'remove') { removeObstacle(scene.obstacleAt(event.clientX, event.clientY)); return; }
  if (tool === 'inspect') {
    const id = scene.pickFish(event.clientX, event.clientY, simulation.fish);
    if (id === null) toast('No fish there. Try clicking directly on one'); else select(id);
    return;
  }
  if (tool === 'boulder' || tool === 'column') {
    const point = scene.floorPoint(event.clientX, event.clientY);
    if (point) placeObstacle(tool, point.x, point.z); else toast('Click the sand inside the tank');
    return;
  }
  const point = scene.surfacePoint(event.clientX, event.clientY);
  if (point) dropFood(point.x, point.z); else toast('Click inside the tank to drop food');
});
// Preview where an obstacle would go (green fits, red does not) or which one would be removed.
scene.domElement.addEventListener('pointermove', event => {
  const tool = toolKind();
  if (game.phase !== 'active' || tool === 'food' || tool === 'inspect' || event.buttons) { scene.setGhost(null); return; }
  if (tool === 'remove') {
    const target = simulation.obstacles.find(o => o.id === scene.obstacleAt(event.clientX, event.clientY));
    scene.setGhost(target ? { kind: 'remove', x: target.x, z: target.z, r: target.r, ok: false } : null);
    return;
  }
  const point = scene.floorPoint(event.clientX, event.clientY);
  scene.setGhost(point && { kind: tool, x: point.x, z: point.z, r: tool === 'boulder' ? CONFIG.boulderRadius : CONFIG.columnRadius,
    ok: !simulation.placementProblem(tool, point.x, point.z) });
});
scene.domElement.addEventListener('pointerleave', () => scene.setGhost(null));

document.addEventListener('keydown', event => {
  if (game.phase !== 'active') return;
  if (event.target.closest('input, button, summary, a, textarea, select, [role="tab"]') || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const actions = {
    Space: pause, KeyR: restartSession, KeyC: clearFood,
    KeyF: () => setTool('food'), KeyB: () => setTool('boulder'), KeyO: () => setTool('column'), KeyX: () => setTool('remove'),
    KeyI: () => setTool('inspect'), KeyP: () => setPredator(!simulation.predator),
    KeyV: () => { if (ui.selected === null) toast('Inspect a fish first (I), then V follows it'); else setFollow(!ui.follow); },
    // Esc first clears a selection, then finishes the session.
    Escape: () => (ui.selected !== null ? select(null) : finish(game.mode === 'challenge' ? 'abandoned' : 'summary')),
  };
  if (!actions[event.code]) return;
  event.preventDefault(); actions[event.code]();
});
document.addEventListener('visibilitychange', () => clock.clear());

function formatTime(seconds) {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function updateReadouts() {
  const summary = simulation.summary();
  $('#population').innerHTML = `${summary.count} <small>fish</small>`;
  $('#speed').innerHTML = `${summary.speed.toFixed(2)} <small>u/s</small>`;
  $('#agreement').innerHTML = `${Math.round(summary.alignment * 100)} <small>%</small>`;
  for (const name of STATE_NAMES) {
    $(`#count-${name}`).textContent = summary.states[name];
    $(`#bar-${name}`).style.flexGrow = summary.states[name];
  }
  $('#sim-time').textContent = formatTime(simulation.time);
  const label = game.phase === 'menu' ? 'Menu' : game.phase === 'ended' ? 'Finished' : simulation.paused ? 'Paused' : 'Running';
  $('#status').textContent = `${label} · ${formatTime(simulation.time)}`;
}
const STATE_HINT = ['Boids rules only', 'Swimming to the nearest pellet', 'Escaping the predator'];
function updateInspector() {
  if (ui.selected === null) return;
  const info = simulation.inspect(ui.selected);
  if (!info) { select(null); return; }
  const distance = value => value === null ? '—' : `${value.toFixed(1)} u`;
  const predator = info.predatorDistance === null ? '—' : `${info.predatorDistance.toFixed(1)} u${info.hidden ? ' · hidden by a rock' : ''}`;
  $('#inspector').style.setProperty('--fish-state-color', STATE_COLORS[info.state]);
  $('#inspector-body').innerHTML = `
    <span class="state-chip" style="--c:${STATE_COLORS[info.state]}">${STATE_LABEL[info.state]} · ${info.stateTime.toFixed(1)} s</span>
    <p class="state-hint">${STATE_HINT[info.state]}</p>
    <dl>
      <dt>Speed</dt><dd>${info.speed.toFixed(2)} u/s</dd>
      <dt>Neighbours (${CONFIG.perception} u)</dt><dd>${info.neighbors}</dd>
      <dt>Nearest food</dt><dd>${distance(info.foodDistance)}</dd>
      <dt>Predator</dt><dd>${predator}</dd>
      <dt>Nearest rock</dt><dd>${distance(info.obstacleDistance)}</dd>
    </dl>`;
}
// The state tag floats above the selected fish in screen space.
function updateFishTag() {
  const fish = ui.selected === null ? null : simulation.fish.find(f => f.id === ui.selected);
  if (!fish) { $('#fish-tag').hidden = true; return; }
  const point = scene.project(fish.x, fish.y + 1.6, fish.z);
  $('#fish-tag').hidden = !point.visible;
  $('#fish-tag').textContent = `#${fish.id} ${STATE_LABEL[fish.state]}`;
  $('#fish-tag').style.setProperty('--c', STATE_COLORS[fish.state]);
  $('#fish-tag').style.transform = `translate(${point.x}px, ${point.y + $('#aquarium').offsetTop}px) translate(-50%, -100%)`;
}

// Stress test: step the population up, measuring rendered FPS and simulation cost at each level.
function startStress() {
  ui.stress = { level: 0, phaseStart: performance.now(), warm: true, frames: 0, stepMs: 0, steps: 0, simStart: 0, previous: simulation.fish.length };
  ui.stressResults = [];
  if (simulation.paused) pause();
  simulation.setCount(STRESS_LEVELS[0]);
  renderStress(); syncControls();
  toast('Stress test started');
}
function stopStress(finished = false) {
  if (!ui.stress) return;
  const previous = ui.stress.previous;
  ui.stress = null;
  simulation.setCount(previous);
  const ok = ui.stressResults.filter(r => r.fps >= 30).at(-1);
  $('#stress-summary').textContent = finished
    ? (ok ? `At least 30 FPS up to ${ok.count} fish on this device. Population restored to ${previous}.` : `Below 30 FPS at every level on this device.`)
    : 'Stress test stopped.';
  syncControls(); updateReadouts();
}
function renderStress() {
  $('#stress-results').innerHTML = ui.stressResults.length
    ? ui.stressResults.map(r => `<tr class="${r.fps < 30 ? 'slow' : ''}"><td>${r.count}</td><td>${r.fps.toFixed(0)}</td><td>${r.stepMs.toFixed(2)}</td><td>${Math.round(r.realtime * 100)}%</td></tr>`).join('')
    : '<tr><td colspan="4">Measuring…</td></tr>';
}
function stressFrame(now, stepMs, steps) {
  const s = ui.stress;
  if (!s) return;
  if (s.warm) {
    if (now - s.phaseStart > 800) Object.assign(s, { warm: false, phaseStart: now, frames: 0, stepMs: 0, steps: 0, simStart: simulation.time });
    return;
  }
  s.frames++; s.stepMs += stepMs; s.steps += steps;
  const elapsed = now - s.phaseStart;
  if (elapsed < 2200) return;
  const result = { count: simulation.fish.length, fps: s.frames * 1000 / elapsed,
    stepMs: s.steps ? s.stepMs / s.steps : 0, realtime: (simulation.time - s.simStart) / (elapsed / 1000) };
  ui.stressResults.push(result); renderStress();
  if (s.level + 1 >= STRESS_LEVELS.length || result.fps < 12) { stopStress(true); return; }
  s.level++;
  simulation.setCount(STRESS_LEVELS[s.level]);
  Object.assign(s, { warm: true, phaseStart: now });
  syncControls();
}

showMenu();
let frames = 0, lastMetrics = performance.now(), lastSimTime = 0, animationId;
function frame(now) {
  if (!document.hidden) {
    const start = performance.now();
    const steps = clock.advance(now, simulation);
    const stepMs = performance.now() - start;
    // Animation advances by simulated time only, so pause freezes the tail and resume continues it.
    const simDelta = Math.max(0, simulation.time - lastSimTime);
    if (simulation.time < lastSimTime) { animator.reset(); predatorAnimator.reset(); }
    lastSimTime = simulation.time;
    animator.update(simulation.fish, simDelta);
    if (simulation.predator) predatorAnimator.update([simulation.predator], simDelta);
    scene.render(simulation, animator, predatorAnimator, ui.selected);
    if (ui.selected !== null) { updateFishTag(); if (frames % 6 === 0) updateInspector(); }
    frames++;
    stressFrame(now, stepMs, steps);
    checkGame();
    if (game.mode === 'challenge') updateHud();
    if (now - lastMetrics >= 500) {
      $('#fps').textContent = `${Math.round(frames * 1000 / (now - lastMetrics))} FPS`;
      updateReadouts(); frames = 0; lastMetrics = now;
    }
  } else { clock.clear(); frames = 0; lastMetrics = now; }
  animationId = requestAnimationFrame(frame);
}
animationId = requestAnimationFrame(frame);

// Read-only snapshots are available only with ?test, for end-to-end checks on the actual app.
if (new URLSearchParams(location.search).has('test')) {
  window.aquaswarmSnapshot = () => structuredClone({ fish: simulation.fish, time: simulation.time,
    paused: simulation.paused, weights: simulation.weights, enabled: simulation.enabled, collisions: simulation.collisions,
    avoidance: simulation.avoidance, obstacles: simulation.obstacles, obstacleStats: simulation.obstacleStats, tool: ui.tool,
    selected: ui.selected, follow: ui.follow, ranges: ui.ranges, preset: ui.preset,
    food: simulation.food, predator: simulation.predator, summary: simulation.summary(),
    game: { phase: game.phase, mode: game.mode, result: game.result, meals: meals(), session: game.session, best: game.best },
    stats: simulation.stats, stress: { running: Boolean(ui.stress), results: ui.stressResults },
    swim: { phase: Array.from(animator.phase.slice(0, 8)), amplitude: Array.from(animator.amplitude.slice(0, 8)) },
    rendering: scene.getInfo(), config: CONFIG, challenge: CHALLENGE });
  // Projects a world point (or a fish) to page coordinates so scripted tests can click it.
  window.aquaswarmProjectPoint = (x, y, z) => {
    const point = scene.project(x, y, z);
    const rect = scene.domElement.getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y };
  };
  window.aquaswarmProject = id => {
    const f = simulation.fish.find(fish => fish.id === id);
    return window.aquaswarmProjectPoint(f.x, f.y, f.z);
  };
}
if (import.meta.hot) import.meta.hot.dispose(() => { cancelAnimationFrame(animationId); scene.dispose(); });
