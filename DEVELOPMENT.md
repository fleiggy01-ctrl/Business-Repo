# Neon Skedaddle — stability, mobile and progression

## Scope

This branch fixes the audit's technical defects, adds responsive mobile/keyboard controls, introduces local engagement features, and adds regression tests. The user specifically requested that roadmap #3 (difficulty balancing) be left alone. (Later change: jump physics now keep the arc fixed in pixels at every level, and obstacle lengths are fixed in pixels; see DESIGN.md §4 Fairness rule.)

- Original speed/duration formulas, obstacle spawn weights, geometry, spacing, hazard unlock levels and random generation are retained. The existing Normal and No Rez modes and original soundtrack remain.
- Simulation is fixed at 60 Hz, including at higher refresh rates. A frame gap longer than 0.5 s pauses instead of silently skipping game time. Swept horizontal and vertical overlap checks prevent tunnelling through barriers and moving blocks. Completion and pause freeze gameplay.
- Normal checkpoints save the start of the current/next level, including banked score and attempt count; they do not resume mid-jump. No Rez deliberately has no resume checkpoint. Choosing Normal when a checkpoint exists, or switching from No Rez to Normal replaces the existing Normal checkpoint.
- Score: 10 points per fully cleared hazard (platforms are not counted separately), 100 per level. Only cleared levels bank points; retrying cannot farm banked points. Best scores are separate by mode, as are highest reached/cleared levels. Existing legacy best levels are carried forward; clear/score records start fresh because prior data cannot establish them.
- Five achievements and three unlockable non-gameplay runner colours; records are local to this browser, not shared across devices. No online leaderboard.
- UI: the DOM menus, toolbar and HUD from this branch were later replaced by the PR #7 canvas-drawn screens (title, HUD, death, complete), plus a canvas pause screen, fullscreen icon (F) and runner-colour button (C). The canvas fills the window width in both orientations; the world stays 960 logical px wide (same reaction distance), and its view height follows the screen. Automatic pause on blur or visibility loss is kept. Score, checkpoints and the reduced-effects preference are still tracked and saved but no longer shown or controllable on screen; reduced effects follows the OS reduced-motion setting.

## Leaderboard (planned: Google Play)

Score, per-mode records and checkpoints are kept in the code for a future Google Play leaderboard, even though only the best level cleared is shown on screen.

- Play Games Services leaderboards are an Android API ([Android leaderboards guide](https://developer.android.com/games/pgs/android/leaderboards)). A web page can't submit to them directly, so the game needs an Android wrapper that can call native code.
- A plain Trusted Web Activity (Bubblewrap/PWABuilder) gets the game onto Play quickly but runs it in Chrome without native APIs. A Capacitor (or Cordova) wrapper can call Play Games Services through a plugin, for example [capacitor-play-games-services](https://github.com/gammafp/capacitor-play-games-services) or [capacitor-game-connect](https://github.com/openforge/capacitor-game-connect).
- `manifest.webmanifest` and the 192/512 px icons are already in place for packaging.
- Suggested boards: **No Rez best level** and **No Rez best score** (one unbroken run, so they compare fairly). Normal allows unlimited retries, so a Normal board mostly measures persistence. Values to submit: `saved.records.norez.completed` (level) and `saved.records.norez.bestScore` (score), at the end of a No Rez run.
- Scores are computed on the device, so a public board needs basic sanity limits (for example, score at most 100 per level plus 10 per hazard, and level at most what the run time allows).

Content was rephrased for compliance with licensing restrictions.

## Regression tests

From the repository root (the game lives at the repo root; `neon-runner/index.html` only redirects there for old links):

    node --test physics.test.cjs

No dependencies. The tests execute the actual embedded game logic using local-only instrumentation and stub browser APIs. Covers 20/30/60/120/144 Hz timing, jump consistency, collision sweeping, pits/platforms, completion freeze, saving/legacy/malformed/blocked storage, both modes, progress/resume, scoring, unlocks, pause and 6,000 generated obstacle patterns across 500 levels. This checks invariants, not that every possible level is human-beatable.

Optional browser smoke tests (Node 22+; Chromium, Playwright):

    npm install --no-save --no-package-lock playwright
    npx playwright install chromium
    node --test browser.test.cjs

For an installed executable set `CHROMIUM_PATH`. The suite starts an isolated localhost server. It covers desktop keyboard (modes, jump, pause, mute persistence, Esc, R), portrait touch, rotation to landscape, full-width canvas, tap highlight off, fullscreen toggle, the colour picker, the 320px viewport with blocked storage, the MENU button and no uncaught page errors. Physical iOS/Android testing and listening to audio are still recommended before release.

Local verification: all ten dependency-free tests passed. The workspace's Chromium launcher lacked its binary; the browser suite could not be executed locally. It is included in CI for a browser-enabled runner. Do not claim the browser suite passed until the run result confirms it.
