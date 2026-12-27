# Neon Runner

Single-file neon side scroller. Open `index.html` in a browser; no build or external assets.

- Tap anywhere, click, Space, Up or W to jump. Clear barriers, cross pits, land on purple platforms.
- A new obstacle every 5 levels: purple platforms from level 5, spikes from level 10, moving blocks from level 15 (jump when down, run under when raised).
- Level 1 is 20 seconds. Each level adds one second and 5% of base speed; the original obstacle generation remains unchanged.
- Pick a mode on the title screen. Normal retries the current level. No Rez ends the run on death; restart from level 1 or switch to Normal at the reached level.
- P pauses/resumes; R restarts; Esc (or MENU on the Normal death screen) returns to the title screen. Losing focus pauses the run automatically.
- The speaker icon or M toggles sound. The bracket icon or F toggles fullscreen where the browser supports it. The game fills the screen width in portrait and landscape.
- Clearing level 1, clearing level 5 and clearing 100 hazards unlock runner colours. Change colour with the RUNNER button on the title screen, or C. Records and preferences are stored locally in the browser.
- See [DEVELOPMENT.md](DEVELOPMENT.md) for the latest implementation, limitations and test commands, and [DESIGN.md](DESIGN.md) for the original design baseline.

Run dependency-free QA: `node --test neon-runner/physics.test.cjs` (from repository root).
