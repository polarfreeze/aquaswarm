# Validation

## Assignment 7 verification

Candidate measurements from 2026-11-02, before the final interface changes. Same laptop as below (Windows 11, Intel Core Ultra 5 125H, Intel Arc graphics, Node 22.19.0, Chromium 145 with GPU via ANGLE/D3D11), on mains power. The final A7 revision uses the published A6 environment behaviour and keeps its simulation step.

### Final acceptance checks from the plan

| Plan check | Result |
| --- | --- |
| Feed, predator, obstacles, rule controls, observation, pause, restart and presets all work; repeated switching does not break the scene | The final browser suite covers the released A6 environment and the four A7 interface changes. Candidate soak: 60 switches without errors. |
| No lasting visible penetration with the six walls and a few simple obstacles; no jitter or flinging from the correction | A5 obstacle table below (deepest overlap 0 in all five situations) |
| Default scene runs 10 minutes: no crash, NaN, lasting freeze or object leak | Soak run below |
| No big jump after switching back from another tab | 5 s stall: 0.067 s of simulated time (soak run) |
| 100 fish at 30 FPS or more most of the time on the presentation laptop | 119.9 FPS mean over five minutes in the candidate on headless Intel Arc. The A2 goal is 60 FPS and the minimum is a 30 FPS mean. A headed run on the presentation device remains pending. |
| Fresh clone installs, builds and runs from the README | `git clone` of the published branch into an empty folder, then `npm ci`, `npm test`, `npm run build` (below) |
| Rule comparison and speed–animation link recorded with a fixed seed | `evidence/rule-comparison-a3.json`, A6 preset figures, `tests/animation.test.js` |

### Soak run (`evidence/soak-a7.json`, `npm run soak`)

Production build, 1600 × 1000. Feed + predator scenario with a pellet every 20 s, sampled each minute.

| Sample | Simulated time | Finite / inside | Heap | Geometries / textures / programs |
| --- | ---: | --- | ---: | --- |
| Start | 0 s | yes / yes | 7.9 MB | 14 / 1 / 8 |
| Minutes 1–10 | 60.0–600.4 s at 60–602 s wall time | yes / yes every minute | 7.0–13.3 MB, no trend | 15 / 1 / 8 every minute |
| After 10, 35, 60 switches | — | yes / yes | 9.4, 17.8, 12.6 MB | 21 / 1 / 11 each time |
| After a 5 s stall | +0.067 s | yes / yes | 12.8 MB | 21 / 1 / 11 |

The switches cycle through all five scenarios, rule presets, placing a boulder, inspect and follow, Clear rocks, and every 20th switch the menu and the feeding challenge. The first run showed one console error per load, a 404 for `/favicon.ico`; the page now has an inline icon and the run has no errors.

### Performance (`evidence/performance-a7.json`)

| Run | Mean FPS | p95 frame | Worst frame | Real time |
| --- | ---: | ---: | ---: | ---: |
| Obstacle course, 100 fish, 5 min | 119.9 | 8.4 ms | 66.7 ms | 100% |
| Same, with inspected fish, rings and follow camera, 1 min | 119.4 | 8.4 ms | 274.9 ms | 99.7% |

The worst observation frame is the first selection, when the browser compiles the overlay's shaders (8 → 11 programs).

| Fish | Stress test FPS (perf run) | Three repeats | Sim ms / step |
| ---: | ---: | ---: | ---: |
| 100–500 | 120 | 119–120 | 0.4–3.1 |
| 1000 | 111.4 | 113.7–119.6 | 8.7–9.1 |
| 1500 | 49.4 | 46.7–48.5 | 17.0–18.0 |
| 2000 | 36.1 | 34.3–36.2 | 23.6–25.3 |

2000 fish crowding one pellet: 41.4 FPS at 0.69× real time. Headless frames are capped at 120 FPS here, not by the display.

The spread I reported in A6 (45–100 FPS at 1000 fish) came from my repeat script, not the battery. It launched Playwright's default headless shell, while `npm run perf` launches the full Chromium build. On mains the headless shell still gave 44–51 FPS at 1000 fish and a 13.6–16.8 ms step, against 8.7–9.1 ms here. The repeats above use the same browser mode as `npm run perf`.

### Fresh clone

I cloned the published branch (the `aquaswarm/` folder on its own, as on GitHub) into an empty folder and followed the README: `npm ci`, `npm test` (49/49), `npm run build` (passes). `npm run preview` then served the app; it opened in Chromium and started the lab with no console errors or failed requests.


## Assignment 6 release candidate (v0.6.0)

Date: 2026-11-02. Same laptop as below (Windows 11, Intel Core Ultra 5 125H, Intel Arc graphics, Node 22.19.0, Chromium 145 headless with GPU via ANGLE/D3D11), running on battery.

### Requirements from the plan

| A6 goal | Evidence |
| --- | --- |
| Select a fish: perception sphere, heading arrow, state tag | Inspect tool (I) and click; overlay and tag follow the fish (browser test 5, figures in the A6 report) |
| Sensing ranges | Display switch: food ring 13 u, predator rings 8 u / 12 u (browser test 5) |
| Follow camera | V or **Follow**; camera target ends within 2 u of the fish (browser test 5); rocks in the way turn see-through |
| Overlay cleared on reset | Restart, scenarios and the menu clear inspection. A population decrease clears inspection if it removes the selected fish (browser test 5) |
| Rule switches and comparison presets explain behaviour | Six presets restart from the seed with the selected rule settings; the challenge ignores them (browser test 5) |
| Neighbour cap for 2000-fish crowds | Tried and dropped, see below |
| Performance pass, backup video | `evidence/performance-a6.json`. Generate a local walkthrough with `npm run record`. |

### Automated results

The test counts immediately below describe the original A6 candidate. The release adds the A5 environment regression and tests preserving custom rocks when changing Boids presets. The published revision is checked by GitHub Actions.

- `npm test`: 49/49 pass. New file `tests/observation.test.js` (2 tests): the inspector's neighbour count, food and rock distances, a missing fish, and the "hidden by a rock" flag in cover, in the open and within 4 u.
- `npm run test:browser`: 7/7 pass in Chromium (3.8 min). New test: inspect tool, picking a fish, inspector and state tag, a miss on empty water, follow camera, Esc and Restart clearing the selection, the ranges switch, the presets (rules, pellets kept, restart keeps the preset) and the challenge using the default rules.
- `npm run build`: passes.
- The simulation step is unchanged from v0.5.0 (the only addition is the read-only `inspect()`), so the obstacle and challenge-balance results in the A5 section still apply.

### Neighbour cap and grid experiments (Node, seeds 549, 7 and 42)

Obstacle course with three pellets and the predator, mean ms per step over steps 300–1500:

| Variant | 1000 fish | 2000 fish | Fish capped at 1000 |
| --- | ---: | ---: | ---: |
| Finer grid (3.5 u cells), no cap | 10.6 | 50.5 | 0% |
| + cap 96 | 14.8 | 52.9 | 63% |
| + cap 64 | 15.2 | 44.0 | 72% |
| + cap 32 | 13.5 | 40.3 | 86% |

At 100 fish a cap of 32 is reached by 62% of fish while cruising, so it changes normal behaviour; 96 never triggers at 100 fish but does not help crowds.

Old grid (7 u cells) against the finer grid, two interleaved rounds, ms per step:

| Case | Old grid | Finer grid |
| --- | ---: | ---: |
| 1000 cruising | 16.2 / 11.5 | 17.3 / 14.1 |
| 2000 cruising | 50.3 / 47.7 | 42.9 / 46.9 |
| 1000 feeding | 24.0 / 24.0 | 22.3 / 24.6 |
| 2000 feeding | 83.9 / 77.2 | 67.1 / 56.4 |

The largest gain was in the 2000-fish feeding case. I kept the old grid and dropped the cap.

### Performance (`evidence/performance-a6.json`)

| Run | Mean FPS | p95 frame | Worst frame | Real time |
| --- | ---: | ---: | ---: | ---: |
| Obstacle course, 100 fish, 5 min | 119.9 | 8.4 ms | 50.0 ms | 100% |
| Same, with inspected fish, rings and follow camera, 1 min | 118.9 | 8.4 ms | 83.5 ms | 100% |

Both runs recorded an 8.4 ms p95. They had different lengths and feeding schedules, so the benchmark does not isolate the tools’ cost. A visible tab runs at the display refresh rate.

Stress test in the same tank, this run: 120 FPS up to 500 fish, 99.7 at 1000, 41.8 at 1500, 29.6 at 2000; 2000 fish crowding one pellet 30.3 FPS at 0.51× real time. Three follow-up runs in the headless shell, rather than full Chromium, gave 45–60 FPS at 1000 fish and 15–28 at 2000 (step 9–17 ms and 32–60 ms). The A5 run of the same simulation step gave 49 and 18 FPS. The 100-fish case ran at full frame rate in every run.

### Visual check

Screenshots from the GPU build at 1600 × 1000 and 390 × 844: the selection overlay, tag and rings render; on a phone the inspector shrinks to state and numbers and sits above the tool bar; in follow mode a coral column in front of the camera turns see-through.

## A5 environment controls revision

Explore now opens with five rocks in Cruise. Environment is independent of the four behaviour presets. Five targeted browser regressions passed for controls/camera, Explore, obstacles, environment and mobile layout. These cover placement/removal, restoring defaults, preserving custom rocks across behaviours and Restart, saving/restoring the layout with the environment switch, and keeping Challenge's fixed rocks independent. Restart still restores the perspective camera. The production build passed. Earlier measurements below describe the original A5 benchmark layout and remain historical evidence.

## Assignment 5 obstacles (v0.5.0)

Date: 2026-11-02. Same machine as below (Windows 11, Intel Core Ultra 5 125H, Intel Arc graphics, Node 22.19.0).

### Requirements from the plan

| A5 goal | Evidence |
| --- | --- |
| Place and remove a few simple obstacles | Boulders (spheres) and coral columns (full-depth cylinders), up to six; tool bar and keys F/B/O/X, preview, Clear rocks (browser test 4) |
| Fish avoid them while cruising, feeding and fleeing | Look-ahead steering in every state; table below; unit test with food + predator sees all three states and no overlap |
| Bounding-volume contact and penetration correction | Fish body capsule against sphere / vertical cylinder; push-out along the normal after every step |
| No lasting stuck fish, no crossing, no jitter, no flinging | Unit tests: fast swims straight at a column and a boulder, a sharp turn beside a column, no fish in contact for 2 s; table below |
| Obstacles never close a channel | Placement keeps 3.2 u to the glass and between obstacles (unit test 1) |
| Predator handles them too | Same steering; push-out with its larger body; patrol points never inside a rock (unit test) |

### Automated results

- `npm test`: 47/47 pass. New file `tests/obstacles.test.js` (9 tests): placement rules; no fish body inside an obstacle after any step while cruising, feeding beside a boulder or columns, with food + predator, and with separation off; avoidance needs at least 5× fewer push-outs than push-out alone; a fish swimming straight at a column or a boulder at cruise and flee speed turns away, never overlaps and keeps its minimum speed; a fleeing fish pushed into a column slides along it without a jump; no fish stays in contact for 2 s; the predator never overlaps a rock; obstacles placed on fish push them out; pellets avoid columns and rest on boulders; cover blocks sight both ways. The challenge test now uses the rock layout.
- `npm run test:browser`: 6/6 pass in Chromium. New: placing with buttons and keys, refused spots with their reasons, fish outside the obstacles, Restart keeping rocks, Remove, Clear rocks, the Obstacle course scenario and the avoidance switch. The challenge test checks the rock layout and plays by dropping food behind the rock nearest the school.
- `npm run build`: passes.

### Obstacle behaviour (`evidence/obstacles-a5.json`)

Seed 549, 100 fish, 60 s, boulders at (-10, 3) and (13, -6), columns at (0, -4) and (8, 6). Overlap is measured independently of the simulation by sampling each fish's body capsule. "Touching" means a fish centre within body radius + 0.2 u of a surface.

| Situation | Deepest overlap after a step | Push-outs, avoidance on / off | Fish touching (mean), on / off | Longest contact, on / off | Largest one-step move, on / off |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cruise | 0 | 29 / 4,040 | 0.00 / 2.68 | 0.2 / 3.9 s | 0.10 / 0.11 u |
| Food on a boulder | 0 | 31 / 1,761 | 0.00 / 1.31 | 0.2 / 4.1 s | 0.33 / 0.24 u |
| Food beside columns | 0 | 259 / 5,987 | 0.29 / 3.77 | 3.2 / 9.5 s | 0.26 / 0.34 u |
| Food + predator | 0 | 288 / 5,549 | 0.21 / 3.63 | 3.2 / 8.3 s | 0.38 / 0.29 u |
| Separation off, food | 0 | 23 / 1,794 | 0.00 / 0.91 | 0.2 / 4.2 s | 0.32 / 0.38 u |

- No body ever ended a step inside an obstacle; the push-out catches what steering misses.
- With avoidance on, the push-out acts 19–139 times less often, and fish rarely touch a rock.
- The 3.2 s contacts are fish feeding along a column next to a pellet; the test for stuck fish (no food) stays under 2 s.
- One-step moves above 0.1 u (top speed is 6.4 u/s, about 0.11 u per step) come from fish-fish body contact in crowds on food. Without any obstacles the same crowds give 0.29–0.35 u, so obstacles do not add flinging.
- Cost: 0.14 → 0.18 ms per step at 100 fish and no measurable change at 1000 fish (11.1 ms) with four obstacles (Node).

### Challenge balance (`evidence/challenge-balance-a5.json`)

Target unchanged: 11 meals in 90 s, hunting predator, now with two boulders and two columns. Scripted players, not people.

| Strategy | Every 4 s, 5 seeds | Irregular 2.5–6.5 s, 20 seeds |
| --- | ---: | ---: |
| Behind the rock nearest the school, away from the predator | 5/5 (54–87 s) | 13/20 |
| Near the school, away from the predator | 2/5 | 17/20 |
| Random spot | 0/5 | 1/20 |
| No food | 0/5 | 0/20 |

Both informed strategies stay viable and random placement does not win, so the target stays at 11.

### Performance (`evidence/performance-a5.json`)

Production build, headless Chromium with the Intel Arc GPU (D3D11), 1920 × 1080. Headless frames are not vsync-capped.

- Obstacle course scenario (100 fish, five obstacles, hunting predator, a pellet every 20 s) for 5 minutes: 120.0 FPS mean, p95 frame 8.4 ms, worst 16.7 ms, simulation at real time, no page errors.
- Stress test in the same tank (food and predator active): 120 FPS up to 500 fish, 49.4 at 1000, 27.6 at 1500, 17.9 at 2000; at least 30 FPS up to 1000 fish.
- Crowding (2000 fish on one pellet): 20.5 FPS, simulation at 0.35× real time.

The stress levels are lower than in A4 (1000 fish: 56.8 → 49.4 FPS; 1500: 32.5 → 27.6). The A4 run used the Feed + predator tank; this one uses the obstacle course, where feeding crowds press against the rocks and produce more fish-fish contacts. In Node, the same two set-ups cost 18.5 vs 20.7 ms per step at 1000 fish and 32.9 vs 37.8 ms at 1500 (12–15% more). At 100 fish obstacles cost almost nothing. The neighbour cap planned for A6 targets these crowds.

### Visual check

Screenshots from the GPU build at 1600 × 1000 and 390 × 844: the coral, boulders and sea grass render, the placement preview turns red when an obstacle does not fit, and the tool bar collapses to icons on narrow screens with distinct icons for Clear food and Clear rocks.

## Assignment 4 alpha (v0.4.0)

Date: 2026-10-26. Same machine as below (Windows 11, Intel Core Ultra 5 125H, Intel Arc graphics, Node 22.19.0).

### Game loop

| A4 requirement | Evidence |
| --- | --- |
| Start state | Start menu with two modes; the school swims live behind it and the lab is locked until a mode starts (browser tests 1, 5) |
| Active state | Explore lab and feeding challenge with HUD (browser tests 2, 3) |
| End state | Challenge win, time-out and give-up screens; explore session summary; Play again / Keep exploring / Main menu (browser tests 2, 3) |
| UI | HUD timer, meal counter and progress bar; best time; shortcuts Space/R/C/P/Esc only during a session |
| Both pillars | Boids state machine drives the challenge; tail beat follows speed in both modes |
| Stability | Unit and browser tests below; 5-minute run with zero page errors |

Screenshots: `evidence/a4-menu.png`, `evidence/a4-challenge.png`, `evidence/a4-win.png`.

### Automated results

- `npm test`: 38/38 pass. New: session counters for flee/feed switches; a challenge test where good food placement wins and random placement loses; body contact with separation off (cruising and a crowd on food); two fish swimming head-on do not pass through each other. The pellet-cap test now checks three pellets.
- `npm run test:browser`: 5/5 pass in Chromium. Covered:
  - Menu, pause, restart, the Body contact switch, and the Space-after-click regression.
  - Explore: feeding, pellet cap, scenarios, hunting predator, recovery, session summary, Keep exploring, Esc, Main menu.
  - Challenge: HUD, a scripted player wins, best time saved, Play again, time-out loss.
  - Stress test, and pausing stops it (regression).
  - 390 × 844 mobile menu and lab.
- `npm run build`: passes.

### Challenge balance (`evidence/challenge-balance-a4.json`)

Scripted players drop one pellet every 4 s over 5 seeds. Target: 11 meals in 90 s with the hunting predator.

| Strategy | Wins | Result |
| --- | ---: | --- |
| Near the school, away from the predator | 5/5 | 54.5–89.4 s |
| Random spot | 0/5 | 6.7–10.6 meals |
| No food | 0/5 | 0 meals |

These are bots, not people; playtesting is planned for Week 9. The target was 10 meals until body contact was added: feeding got slightly faster in the bot runs, and random placement then won 2 of 5 seeds (83–88 s). At 11 meals it wins none.

A wider check with human-like timing (each drop 4–5 s after the last, 20 seeds): the near-school player wins 16 of 20 at both 10 and 11 meals, and random placement goes from 4 of 20 wins at 10 meals to 0 of 20 at 11. The 4 lost seeds are runs where the predator keeps scattering the school, so the higher target costs good players nothing. The browser test's scripted player therefore gets up to three attempts.

### Body contact

Each fish is a capsule along its heading (from 0.7 u behind to 0.5 u ahead of its origin, radius 0.22 u). Overlap is measured independently in the tests by sampling both body segments. Seed 549, 100 fish, separation off, 60 s, checked once per second (food dropped at mid-depth every 10 s in the food case):

| Case | Overlapping pairs (> 0.05 u), contact off → on | Deepest overlap, off → on |
| --- | ---: | ---: |
| Cruising | 101,499 → 1 | 0.44 → 0.06 u |
| Crowd on food | 215,687 → 18 | 0.44 → 0.10 u |
| Crowd on food, separation on | 14,850 → 2 | 0.43 → 0.05 u |

Even with separation on, crossing fish used to overlap briefly; contact removes that too.

### Scenario comparison (`evidence/scenario-comparison-a4.json`, seed 549, 60 s, predator removed at 40 s)

Three pellets at (-10, 4), (4, -6), (13, 7); hunting predator (6 s hunt at 4.3 u/s, 5 s rest).

| Scenario | Mean cruise / feed / flee | Peak feed | Peak flee | All food gone | Feed→flee switches | Shortest flee |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Food only | 78.73 / 21.27 / 0 | 100 | 0 | 13.4 s | 0 | — |
| Predator only | 95.92 / 0 / 4.08 | 0 | 52 | — | 0 | 1.02 s |
| Food + predator | 71.71 / 23.01 / 5.28 | 92 | 47 | 21.17 s | 60 | 1.02 s |

Fish recover from flee 0.02 s after the predator is removed, and no flee episode is shorter than the 1 s hold.

### Performance (`evidence/performance-a4.json`)

Production build, Chromium 145 headless with the Intel Arc GPU, 1920 × 1080.

- **5 minutes, 100 fish, hunting predator, food every 20 s:** 17,930 frames, 59.8 FPS mean, p95 16.8 ms, simulation at 0.997× real time. The worst single frame was 283 ms; I was building the report PDF on the same laptop during the run, which is the likely cause.
- **Stress test:**

| Fish | FPS | Sim ms / step | Real-time |
| ---: | ---: | ---: | ---: |
| 100 | 60.0 | 0.37 | 100% |
| 250 | 60.0 | 1.63 | 100% |
| 500 | 60.0 | 4.08 | 100% |
| 1000 | 56.8 | 13.34 | 95% |
| 1500 | 32.5 | 25.36 | 54% |
| 2000 | 21.0 | 37.96 | 35% |

- **2000 fish crowding one pellet:** 23.4 FPS at 0.39× real time.
- **Cost of body contact.** Measured separately in Node, back to back on the same laptop: +16% per step at 500 fish, +14% at 1000, +13% at 2000. The rest of the difference from the A3 run below is this laptop's run-to-run variation (see the A3 note), so the large-population numbers are a range. The 100-fish target is unaffected.

---: | ---: | ---: | ---: |
| 100 | 60.0 | 0.29 | 100% |
| 250 | 60.0 | 0.85 | 100% |
| 500 | 60.0 | 2.35 | 100% |
| 1000 | 57.7 | 8.54 | 100% |
| 1500 | 45.5 | 16.06 | 77% |
| 2000 | 25.5 | 31.33 | 43% |

- **2000 fish crowding one pellet:** 28.3 FPS at 0.48× real time.
- Per-step costs are about twice the A3 run below. The A3 notes already saw this range on this laptop when warm, so the large-population numbers are a range. The 100-fish target is unaffected.

---

## Assignment 3 MVP (v0.3.0)

Date: 2026-10-12. Machine: Windows 11 (10.0.26200), Intel Core Ultra 5 125H with Intel Arc graphics, Node 22.19.0. The checks below follow the MVP proof defined in Assignment 2. The Assignment 2 record (2D/3D Boids prototype) is in git history at commit `d8f03bb`.

### MVP scope

| A2 MVP requirement | Evidence |
| --- | --- |
| One tank, 100 fish of one type | Default scene; `tests/simulation.test.js` |
| Cruise, feed, flee, recover; escape priority | `tests/behaviour.test.js` (10 tests); `evidence/scenario-comparison-a3.json`; demo video sections 3–6 |
| One food point | Click to drop food that sinks, is eaten gradually and expires after 45 s. A new click moves the food point (tested) |
| One stationary predator | Fixed at the tank centre; it never moves and never removes fish (tested) |
| Tail motion follows speed; smooth turning | `tests/animation.test.js` (frequency and amplitude rise with speed, gradual turns, bend into turns, phase offsets, pause freezes the pose); demo video section 2 with animation off/on |
| Controls and behaviour counts | Browser tests; live cruise/feed/flee counts |
| Pause / reset | Unit and browser tests: positions and tail phases are identical while paused; reset restores seed, rules, population, food, predator and camera |
| 10-minute simulation checks | Two 600 s runs: default cruise, and the full loop with food every 20 s and the predator throughout. All values stay finite, fish stay in bounds, and speeds stay within limits |
| ≥ 30 FPS average, 1920×1080, 100 fish | See Performance below |

### Automated results

- `npm test`: 34/34 pass.
  - Simulation (17):
    - Invariants, the two 10-minute runs, and all rule combinations at extreme weights.
    - Reset and determinism.
    - Grid neighbour search equals brute force; traversal order does not change the result.
    - Zero-distance neighbours.
    - Fixed clock: per-frame step cap and 12 ms budget.
    - 2000 fish with food and predator.
  - Behaviour (10) and animation (7).
- `npm run test:browser`: 4/4 pass in Chromium. Covered:
  - Rule sliders and switches by keyboard, pause/resume, reset, camera views, shortcuts.
  - Click-to-feed versus drag-to-orbit; a second click moves the single food point.
  - Food next to the predator shows both feed and flee, then recovery after removing the predator.
  - Display toggles (swim animation, colour by state), population slider, stress test.
  - 390 × 844 mobile layout.
  - Zero page errors.
- `npm run build`: passes. The single JS bundle is about 600 kB (154 kB gzip), mostly Three.js.

### Scenario comparison (seed 549, 60 s, predator removed at 40 s)

| Scenario | Mean cruise / feed / flee | Peak feed | Peak flee | All food gone | Feed→flee switches | Shortest flee | Max speed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Food only | 83.38 / 16.62 / 0 | 81 | 0 | 13.37 s | 0 | — | 4.32 |
| Predator only | 98.89 / 0 / 1.11 | 0 | 16 | — | 0 | 1.07 s | 5.55 |
| Food + predator | 69.15 / 22.07 / 8.78 | 68 | 25 | 27.63 s | 298 | 1.07 s | 5.58 |

Food is dropped at (5, 3), close to the stationary predator at the tank centre.

- Escape has priority: feeding fish switched straight to flee 298 times.
- No flee episode was shorter than the 1 s hold.
- Every fish was out of flee 0.02 s after the predator was removed. The shortest-flee check confirms they had already served their hold.
- Food takes about twice as long to finish when the predator is present (27.6 s versus 13.4 s), because fish keep breaking off to flee.
- These results describe one seed and one layout; they are not a general proof.

### Rule comparison (`evidence/rule-comparison-a3.json`)

| Disabled rule | Mean nearest spacing | Local heading cosine | RMS school radius |
| --- | ---: | ---: | ---: |
| none | 1.648 | 0.960 | 13.31 |
| separation | 0.039 | 0.949 | 13.28 |
| alignment | 2.603 | 0.012 | 11.51 |
| cohesion | 1.772 | 0.910 | 12.76 |

Turning cohesion off did not increase the school radius, the same as in A2. Alignment and the tank walls are enough to keep the fish together at this tank size.

### Performance (`evidence/performance-a3.json`)

Measured on the production build in Chromium 145 (headless, real GPU: Intel Arc via ANGLE/D3D11) at 1920 × 1080. Headless frames are not vsync-capped, so 120 FPS is the browser's frame cap there. A visible tab is capped at the display refresh rate.

- **Steady state, 5 minutes, 100 fish, stationary predator and new food every 20 s:** 36,002 frames, 120.0 FPS mean, p95 frame time 8.4 ms, worst frame 16.8 ms. The simulation kept pace with real time (1.000×). This meets the ≥ 30 FPS target and the 60 FPS goal.
- **In-app stress test** (run right after the 5-minute test):

| Fish | FPS | Sim ms / step | Real-time |
| ---: | ---: | ---: | ---: |
| 100 | 120.0 | 0.19 | 100% |
| 250 | 120.0 | 0.42 | 100% |
| 500 | 120.0 | 1.20 | 100% |
| 1000 | 120.0 | 3.81 | 100% |
| 1500 | 120.0 | 7.75 | 100% |
| 2000 | 60.2 | 13.67 | 97% |

- **Worst case, 2000 fish crowding the one food point:** 34.2 FPS, and simulated time at 0.57× real time.
- **Run-to-run variation.** An earlier run of the same measurement on a warm laptop gave per-step costs about 1.7× higher: 23.5 ms at 2000 fish, with 34 FPS and 57% real time, and 26 FPS at 0.43× in the crowding case. CPU speed on this laptop changes with temperature and power state, so treat the numbers for more than 1000 fish as a range, not a constant.

### Known limits

- **Crowding.** Dense crowding degrades the neighbour search toward O(N²). The 12 ms frame budget keeps the view responsive by slowing simulated time instead of dropping frames. Planned fix: cap the number of neighbours per fish.
- **Collisions.** Fish are point agents, with no body collision. With separation off they overlap. There are no obstacles yet (planned for A5).
- **Measurement setup.** Measured in headless Chromium on the GPU, not in a visible Chrome tab on the presentation laptop. That check is planned for A4.
- **Video FPS.** FPS during the video recording is lower than in the measurement because screen capture costs frames.
