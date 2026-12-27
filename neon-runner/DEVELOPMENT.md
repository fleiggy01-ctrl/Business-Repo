# Neon Runner — stability, mobile and progression

## Scope

This branch fixes the audit's technical defects, adds responsive mobile/keyboard controls, introduces local engagement features, and adds regression tests. The user specifically requested that roadmap #3 (difficulty balancing) be left alone.

- Original speed/duration formulas, obstacle spawn weights, geometry, spacing, hazard unlock levels and random generation are retained. The existing Normal and No Rez modes and original soundtrack remain.
- Simulation is fixed at 60 Hz, including at higher refresh rates. A frame gap longer than 0.5 s pauses instead of silently skipping game time. Swept horizontal and vertical overlap checks prevent tunnelling through barriers and moving blocks. Completion and pause freeze gameplay.
- Normal checkpoints save the start of the current/next level, including banked score and attempt count; they do not resume mid-jump. No Rez deliberately has no resume checkpoint. Choosing Normal when a checkpoint exists, or switching from No Rez to Normal replaces the existing Normal checkpoint.
- Score: 10 points per fully cleared hazard (platforms are not counted separately), 100 per level. Only cleared levels bank points; retrying cannot farm banked points. Best scores are separate by mode, as are highest reached/cleared levels. Existing legacy best levels are carried forward; clear/score records start fresh because prior data cannot establish them.
- Five achievements and three unlockable non-gameplay runner colours; records are local to this browser, not shared across devices. No online leaderboard.
- Responsive DOM menus and HUD, native accessible buttons, larger touch targets, tap-anywhere play area, explicit pause/resume/restart/menu/fullscreen (where supported), reduced visual effects, and automatic pause on blur or visibility loss. The game world retains 960×540 logical dimensions to preserve gameplay and reaction time. Portrait uses a letterboxed world and large tap target; landscape gives a larger game view.

## Regression tests

From the repository root:

    node --test neon-runner/physics.test.cjs

No dependencies. The tests execute the actual embedded game logic using local-only instrumentation and stub browser APIs. Covers 20/30/60/120/144 Hz timing, jump consistency, collision sweeping, pits/platforms, completion freeze, saving/legacy/malformed/blocked storage, both modes, progress/resume, scoring, unlocks, pause and 6,000 generated obstacle patterns across 500 levels. This checks invariants, not that every possible level is human-beatable.

Optional browser smoke tests (Node 22+; Chromium, Playwright):

    npm install --no-save --no-package-lock playwright
    npx playwright install chromium
    node --test neon-runner/browser.test.cjs

For an installed executable set `CHROMIUM_PATH`. The suite starts an isolated localhost server. It covers desktop keyboard, menus, sound/FX persistence, checkpoints, portrait touch, orientation change, landscape, 320px narrow viewport, blocked storage, touch target sizes and no uncaught page errors. Physical iOS/Android testing and listening to audio are still recommended before release.

Local verification: all ten dependency-free tests passed. The workspace's Chromium launcher lacked its binary; the browser suite could not be executed locally. It is included in CI for a browser-enabled runner. Do not claim the browser suite passed until the run result confirms it.
