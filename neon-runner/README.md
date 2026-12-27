# Neon Runner

Single-file neon side scroller. Open `index.html` in a browser; no build or external assets.

- Tap the game area or Jump button, click, Space, Up or W to jump. Clear barriers, cross pits, land on purple platforms.
- From level 10: spikes. From level 25: moving blocks; jump when down, run under when raised.
- Level 1 is 20 seconds. Each level adds one second and 5% of base speed; the original obstacle generation remains unchanged.
- Normal retries the current level. Continue Normal resumes the saved level from its beginning. No Rez ends the run on death; restart from level 1 or switch to Normal at the reached level. A new Normal run replaces its prior checkpoint.
- P pauses/resumes; R restarts; Esc returns to the main menu. On-screen controls provide the same actions. Losing focus pauses the run automatically.
- Use Sound or M to toggle the original synthesized music/sounds, Effects to reduce glow, shake and trails, and Fullscreen where supported.
- Score 10 points per hazard and 100 per level; points bank on clear. Achievements unlock cosmetic runner colours. Records and preferences are stored locally in the browser.
- See [DEVELOPMENT.md](DEVELOPMENT.md) for the latest implementation, limitations and test commands, and [DESIGN.md](DESIGN.md) for the original design baseline.

Run dependency-free QA: `node --test neon-runner/physics.test.cjs` (from repository root).
