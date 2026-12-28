# Neon Skedaddle

Single-file neon side scroller. Play it at https://fleiggy01-ctrl.github.io/Neon-Skedaddle/ or open `index.html` in a browser; no build or external assets.

- Tap anywhere, click, Space, Up or W to jump. Clear barriers, cross pits, land on purple platforms.
- A new obstacle every 5 levels: purple platforms (5), spikes (10), moving blocks (15: jump when down, run under when raised), lasers (20: stay on the ground), light cycles (25: faster than they look), boost pads (30: run onto the pad to clear the tall wall, don't jump), trap floors (35: floor that drops away just before you) and chasers (40: a light cycle catching up from behind).
- Level 1 is 20 seconds. Each level adds one second and 5% of base speed; the jump and obstacle sizes are the same on every level, so faster levels mean tighter timing.
- Pick a mode on the title screen. Normal retries the current level. No Rez ends the run on death; restart from level 1 or switch to Normal at the reached level.
- P pauses/resumes; R restarts; Esc (or MENU on the Normal death screen) returns to the title screen. Losing focus pauses the run automatically.
- The speaker icon or M toggles sound. The bracket icon or F toggles fullscreen where the browser supports it. The game fills the screen width in portrait and landscape.
- Clearing level 1, clearing level 5 and clearing 100 hazards unlock skedaddler colours. Change colour with the SKEDADDLER button on the title screen, or C. Records and preferences are stored locally in the browser.
- See [DEVELOPMENT.md](DEVELOPMENT.md) for the latest implementation, limitations and test commands, [DESIGN.md](DESIGN.md) for the design, and [PLAYTEST.md](PLAYTEST.md) for running a playtest.

Run dependency-free QA: `node --test physics.test.cjs` (from repository root).

## License

Copyright (c) 2026 fleiggy01-ctrl. All rights reserved. See [LICENSE](LICENSE).
