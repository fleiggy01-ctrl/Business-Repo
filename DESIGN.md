# Neon Skedaddle: Design Document

## 1. Requirements

| ID | Requirement | Where it is met |
|----|-------------|-----------------|
| R1 | Fast-paced side scroller | Constant-speed auto-scroll, 340 px/s at level 1 (§4) |
| R2 | One-input control: tap to avoid obstacles or land on a small platform | Single jump action on tap, click, Space, Up, W (§5) |
| R3 | Each level is 20 s long (originally 30 s) | Level 1 duration is 20 s (§3) |
| R4 | Small speed increase per level | +5% of base speed per level (§3) |
| R5 | Each level is 1 s longer than the last | Duration = 19 + level seconds (§3) |
| R6 | Simple, Tron-like style | Neon cyan and orange line art on black, glow, grid floor (§8) |
| R7 | Spikes as an obstacle from level 10 | Spike strips (§4) |
| R8 | Moving obstacles (originally from level 25) | Moving blocks (§4) |
| R20 | A new obstacle type every 5 levels | Platforms 5, spikes 10, moving blocks 15 (§4) |
| R21 | A new obstacle every 5 levels through level 40 | Lasers 20, light cycles 25, boost pads 30, trap floors 35, chasers 40 (§4) |
| R9 | Upbeat, copyright-free music in the Tron style | Synthesized synthwave loop (§9) |
| R10 | Copyright-free derez sound on death | Synthesized glitch effect (§9) |
| R11 | Light, fun jump sound in the game's style | Synthesized rising blip (§9) |
| R12 | Different music each level, same style | Per-level generated tracks (§9) |
| R13 | Title screen to choose between Normal and No Rez | Mode menu (§2) |
| R14 | Normal: the game as before | Normal mode (§2) |
| R15 | No Rez: on death, choose restarting from level 1 or playing Normal | No Rez death menu (§2) |
| R16 | Title and in-game screens look as they did after PR #7 | Canvas-drawn screens (§2, §8) |
| R17 | Fullscreen mode | Fullscreen icon and F key (§7) |
| R18 | Game fills the screen width in portrait and landscape | Width-filling layout (§7) |
| R19 | Runner colour can be changed once unlocked | Title-screen colour button (§2) |

Assumptions (not specified in the request):
- Single player, one file, no build step, no external assets. Audio is synthesized in code.
- Normal: dying retries the current level. `R` restarts from level 1.
- No Rez "play Normal" means switching to Normal and retrying the level where the No Rez run ended.
- The best level reached is saved in `localStorage`, separately per mode.
- Desktop and mobile browsers are both supported.

## 2. Game Overview

The player is a glowing cube that runs at a fixed screen position while the world scrolls toward it. The player survives by jumping over barriers, across pits, and onto small platforms that bridge wider pits. Surviving until the level timer ends completes the level. The next level is slightly faster and one second longer. The run continues until the player dies.

### Game modes

The title screen shows two mode buttons.

### Title screen

Drawn on the canvas in the PR #7 style, over the scrolling grid: "NEON SKEDADDLE" in glowing cyan, "TAP / CLICK / SPACE to jump", a blinking "CHOOSE A MODE", and two outlined buttons (cyan NORMAL, red NO REZ) with the death rule and best level. Below them:
- **Runner colour:** once at least one extra colour is unlocked, a "SKEDADDLER: <colour>" button cycles through the unlocked colours (tap it, or press C). Before that, a hint says "Clear level 1 to unlock skedaddler colours".
- **Hints:** one line on the rules and one on the keys (arrows + Space, 1 / 2, P, F, M, C).

Colour unlocks (from the achievements added in PR #8): Violet for clearing level 1, Amber for clearing level 5, Mint for 100 hazards cleared. The level-complete screen announces a colour the moment it unlocks.

Fullscreen and sound icons sit in the bottom-right corner on every screen.

| Mode | On death |
|------|----------|
| Normal | Tap anywhere to retry the same level (the original behavior). A small **MENU** button returns to the title screen, for touch devices without an Esc key. |
| No Rez | The run ends. Two buttons: **RESTART** starts No Rez again from level 1. **PLAY NORMAL** switches to Normal and retries the level the run ended on. |

The HUD shows the mode under the level number (red for No Rez). Each mode keeps its own best level, shown on the title buttons and in the HUD. The No Rez best is a true record of one unbroken run.

### State machine

```
title --pick NORMAL / NO REZ--> play (level 1)

play --timer reaches 0--> complete --tap--> play (level+1)
  |
  +--hit barrier / fall into pit--> dead
        Normal: --tap--> play (same level)
                --MENU--> title
        No Rez: --RESTART--> play (level 1, No Rez)
                --PLAY NORMAL--> play (same level, Normal)
```

From `play`, `complete` and `dead`: `R` restarts from level 1 in the current mode, and `Esc` returns to the title screen.

Menu screens (title and No Rez death) only respond to their buttons, so a stray tap elsewhere does nothing. The highlighted button starts as Normal on first load. After death it is RESTART. When returning to the title it is the mode last played.

## 3. Level Progression

```
speed(n)    = 340 * (1 + 0.05 * (n - 1))   px/s
duration(n) = 20 + (n - 1)                 s
```

| Level | Duration | Speed | Approx. distance |
|-------|----------|-------|------------------|
| 1 | 20 s | 340 (100%) | 6,800 px |
| 2 | 21 s | 357 (105%) | 7,497 px |
| 5 | 24 s | 408 (120%) | 9,792 px |
| 10 | 29 s | 493 (145%) | 14,297 px |

Speed is constant within a level. Both formulas are single-line functions (`levelSpeed`, `levelDuration`), so the progression is easy to change.

Level timing:
- 0 to 1.4 s of travel: no obstacles spawn (grace period). A level banner shows for about 1.8 s.
- Spawning stops 2.5 s before the end so the finish is clear.
- At the end of the timer the state becomes `complete` and collisions are off.

## 4. Mechanics

### Player physics
- Fixed screen x (200 px), 26 x 26 px box. Only vertical position changes.
- The jump arc has the same shape on screen at every level: about 118 px high and 210 px long. Level 1 uses gravity 2600 px/s², a launch speed of 806 px/s and 0.62 s in the air.
- Faster levels get a snappier jump. Airtime is `0.62 s × 340 / speed` (0.42 s at level 10, 0.28 s at level 25), and gravity rises to match (`g = 8h / T²`). The launch speed is solved for the 60 Hz fixed step so the peak stays at 118 px.
- `ARC_EXP` in the code controls this. 1 (current) keeps the arc fixed in pixels. 0 is the old behaviour, where airtime stayed 0.62 s, so the arc grew to 461 px at level 25 and 619 px at level 40. 0.5 is a halfway option.
- Single jump only. No double jump and no variable-height jump.
- Input buffer (0.12 s): a tap shortly before landing still jumps.
- Coyote time (0.08 s): a tap shortly after leaving a ledge still jumps.

### Obstacles

| Type | Behavior | Size |
|------|----------|------|
| Barrier | Solid wall. Touching it kills. | 22-30 px wide, 34-58 px tall |
| Double barrier | Two 22 px barriers, 35 px apart, clearable in one jump | 79 px wide (was 58 px apart; narrowed after the first-time player test showed it caused most early deaths) |
| Pit | Gap in the floor. Dies if feet drop 28 px below the floor. | 116 px wide |
| Platform pit | Pit with a one-way platform in the middle, 62 px above floor. Players can land on top but pass through from the side or below. | 54 px gap, 88 px platform, 54 px gap |
| Spike strip (level 10+) | Row of red spikes on the floor. Touching it kills. Low but wide, so it needs a well-timed jump. | 64-96 px wide, 20 px tall (hitbox 12 px, 4 px inset per end) |
| Laser (level 20+) | Low red beam between two emitters, 40-46 px above the floor. Stay on the ground and run under it; any jump that is in the air while it passes hits it. | 221-289 px long (longer than the 190 px a jump spends above it, so it can't be jumped over) |
| Light cycle (level 25+) | Orange Tron bike with a light trail, racing toward you at 1.6x the scroll speed. Jump over it, earlier than its distance suggests. It spawns further out, so it reaches you when a normal obstacle spawned at the same moment would. | 60 x 18 px |
| Boost pad + wall (level 30+) | Purple pad on the floor, then a 150 px wall (a normal jump peaks at 118 px). Run onto the pad and it launches a 1.75x jump that peaks over the wall. Jumping on the approach skips the pad and hits the wall; a tap just before the pad is absorbed by the input buffer and still boosts. | Pad 44 px; wall 26 x 150 px, placed under the boosted apex |
| Trap floor (level 35+) | Looks like floor (only faint red seams below it) until 0.55 s before you reach it, then drops away into a pit. React and jump. | 116 px (same as a pit) |
| Chaser (level 40+) | Orange light cycle coming up from behind, closing in at the scroll speed. Blinking chevrons at the left edge warn while it is off screen. Jump as it reaches you. It arrives when a normal obstacle spawned at the same moment would. | 44 x 18 px |
| Moving block (level 15+) | Orange block that moves up and down on a dashed rail. Jump over it when it is down; stay on the ground and run under it when it is up. Jumping when it is up, or not jumping when it is down, kills. | 34 x 30 px, travels 0-90 px above floor, 1.3 s cycle |

A new obstacle type arrives every 5 levels to level 15 (platform pits 5, spike strips 10, moving blocks 15; originally 2, 10 and 25), and continuing every 5 levels: lasers 20, light cycles 25, boost pads 30, trap floors 35, chasers 40. Banners for these add a one-line tip ("Stay on the ground", "Faster than they look", "Run onto the pad, don't jump", "Watch the floor", "Coming from behind"). Nothing new appears after level 40. The level banner announces each new type on the level it first appears ("NEW: PLATFORMS", "NEW: SPIKES", "NEW: MOVING BLOCKS"). A pit's ground support is checked at the player's center x, so landing on an edge is forgiving. Barrier hitboxes are shrunk 3 px per side for the same reason.

### Fairness rule
The jump arc and every obstacle are fixed in pixels, so each obstacle needs the same jump at every level. The jump (210 px) always covers the widest single-jump pit (116 px) and double barrier (79 px). Difficulty rises only because the run gets faster. Timing slack shrinks roughly in proportion to speed, and every obstacle stays clearable.

Earlier versions sized pits and spikes by travel time but kept the airtime fixed, while barriers were fixed pixels. Barriers therefore passed under the runner faster than the jump shortened, and they got easier with level (see the table).

Timing slack in seconds for a single tap, measured by brute-force search over jump times with the real game code (6 generated patterns each):

| Obstacle | Old L1 | Old L10 | Old L25 | Old L40 | New L1 | New L10 | New L25 | New L40 |
|----------|-------|--------|--------|--------|-------|--------|--------|--------|
| Barrier | 0.36 | 0.41 | 0.44 | 0.45 | 0.36 | 0.25 | 0.16 | 0.12 |
| Double barrier | 0.14 | 0.17 | 0.25 | 0.29 | 0.14 | 0.08 | 0.07 | 0.05 |
| Pit | 0.33 | 0.33 | 0.33 | 0.33 | 0.33 | 0.25 | 0.18 | 0.12 |
| Spikes | - | 0.29 | 0.34 | 0.35 | - | 0.22 | 0.16 | 0.13 |

### Spawning
- A countdown `spawnIn` (in px of scroll) triggers the next spawn at the right edge.
- Patterns are picked from a weighted table. Types not yet unlocked have weight 0, so the others share the probability.

  | Pattern | Weight | Unlocks at |
  |---------|--------|-----------|
  | Single barrier | 40 | 1 |
  | Double barrier | 18 | 1 |
  | Pit | 20 | 1 |
  | Platform pit | 22 | 5 |
  | Spike strip | 16 | 10 |
  | Moving block | 16 | 15 |
  | Laser | 12 | 20 |
  | Light cycle | 12 | 25 |
  | Boost pad + wall | 10 | 30 |
  | Trap floor | 12 | 35 |
  | Chaser | 10 | 40 |

### Moving block timing
The player's x is fixed and the speed is constant, so the moment the player reaches a block is known when it spawns (`arrive = distance / speed`). The block's phase is set so that at that moment it is either fully down or fully up, chosen at random. Its height is `90 * (1 - cos(2π(age - arrive) / 1.3 + phase)) / 2`. The player crosses the block in under 0.1 s, during which it moves less than 2 px, so each block always has exactly one correct answer. When fully up, its underside is 90 px above the floor, above the 26 px player. Players have to read where the block is heading as it approaches.
- After each pattern, rest time = `max(0.62, 1.15 - 0.04 * level) + random(0, 0.4)` seconds. Obstacles get denser as levels rise, and the minimum is 0.62 s.

### Collision
- Barrier: AABB overlap between the shrunken player box and the barrier box.
- Landing: while falling, the player's feet crossing a platform top (with horizontal overlap) or the floor (with the center not over a pit) lands the player.
- Pit death: feet below floor + 28 px.

## 5. Input

| Input | Action |
|-------|--------|
| Tap, click (`pointerdown`) | Jump, advance a screen, or press a menu button |
| Space, Up, W | Jump, advance a screen, or press the highlighted menu button |
| Left / Right (or A / D) | Move the highlight on menu screens |
| Enter | Press the highlighted menu button |
| 1 / 2 | Press the left / right menu button |
| R | Restart from level 1 in the current mode |
| Esc | Back to the title screen |
| M, or tap the speaker icon (bottom right) | Mute or unmute all sound |

Menu transitions have short delays (0.5 s after death, 0.6 s after completion) to prevent an accidental double tap from skipping the screen. On the No Rez death screen, the buttons show dimmed until they are ready.

## 6. Architecture

One HTML file with an inline script in an IIFE. No dependencies.

| Section | Responsibility |
|---------|----------------|
| Config | Constants for size, physics, progression |
| State | Level, timer, obstacle list, player, trail, particles |
| Input | Keyboard and pointer handlers calling `press()` |
| Generation | `spawn()` creates obstacle patterns |
| Update | Fixed per-frame step: scroll, spawn, jump, physics, collision, level end |
| Drawing | Background, floor, obstacles, player, particles, HUD, overlays |
| Loop | `requestAnimationFrame`, delta time capped at 33 ms |

Data model:
- Obstacle: `{ type: 'bar' | 'gap' | 'plat', x, w, h? }`. `x` is the screen position and moves left each frame.
- Player: `{ feet, vy, grounded, coyote, buffer }`.

Design choices:
- World scrolls instead of the player moving. Objects are removed once they pass the left edge, so there is no world-coordinate growth.
- Delta-time based movement. The delta cap prevents tunneling after a tab switch.
- `window.__game` exposes state for headless testing.

## 7. Rendering and Display

- The canvas fills the whole window, width and height, in both orientations. The world is always 960 logical px wide, so the distance you can see ahead is the same on every device. The logical view height follows the screen's aspect ratio (`VH = 960 x height / width`, at least 400).
- The 540 px tall world band sits inside the view. With spare height (portrait, square windows) three quarters of the extra space goes above the world and a quarter below; the sky and floor grid extend to fill it. On short landscape screens the empty top of the sky is cropped instead (the jump apex and the HUD stay visible).
- In portrait (view height over 760) the world band is centred vertically and the UI, zoomed up to 1.9x so text stays readable, uses the whole screen:
  - Sky zone above the world: logo, HUD (at the top of the screen during play), level banner, and the DEREZZED / COMPLETE / PAUSED headings.
  - Floor zone below the world: "tap to continue" prompts, the MENU button, the No Rez RESTART / NORMAL buttons (side by side), the runner-colour button and hints.
  - Title mode buttons sit above the floor line: stacked when there is room (tall phones), side by side on shorter screens and tablets.
- Landscape uses the original layout, shrunk slightly on short screens. Portrait changes do not affect it (checked pixel-identical at 1280x720 and 844x390).
- Screens wider than 960:400 (rare) keep the minimum height and get thin side bars.
- Corner icons are scaled so they are at least about 40 CSS px on any screen.
- **Fullscreen:** the bracket icon (or F) toggles fullscreen through the Fullscreen API, with the webkit-prefixed fallback. The icon is hidden where the API is missing, which includes iPhone Safari; there, "Add to Home Screen" runs the game without browser bars (the page sets the standalone web-app meta tags).
- `touch-action: none` on the canvas prevents scrolling and zooming while tapping.
- Effects use canvas `shadowBlur` for glow. Particles are small squares on jump, landing, level completion and death. A short screen shake plays on death.

## 8. Visual Style

| Element | Look |
|---------|------|
| Background | Near-black `#02040a`, faint cyan grid and horizon glow, parallax vertical lines |
| Floor | Cyan glowing line with a grid below. Pits are dark with red edges. |
| Player | Cyan outlined cube with a white visor and a light-ribbon trail |
| Hazards | Orange outlined barriers and moving blocks (with a dashed rail showing their range), red spike strips. All deadly. |
| Platforms | Purple outlined ledges (safe to land on), purple landing sparks |
| Text | Monospace, glowing. "DEREZZED" on death. |
| Touch feedback | None. The whole UI is on the canvas, and the canvas has the browser tap highlight turned off, so tapping to jump never flashes. |
| HUD | Level (left), time remaining (right), speed % and best level (center), progress bar |

Palette: cyan `#00f0ff` (player, floor), orange `#ff8a1f` (barriers), purple `#c040ff` (platforms), red `#ff2a4d` (pit edges, death), white.

Color rule: orange and red mean danger, purple and cyan mean safe footing.

## 9. Audio

All audio is generated live with the Web Audio API. There are no audio files, samples or third-party tracks. The music and sound effects are original and written for this project in code, so there are no licenses to track.

### Music
Upbeat synthwave in the style of 80s electronic film scores. Every level has its own track. All tracks use the same instruments, so they sound like one soundtrack.

Instruments (shared by every track):

| Part | Sound |
|------|-------|
| Kick | Sine with a fast pitch drop (150 to 40 Hz) |
| Snare | High-passed noise plus a short 190 Hz tone, on beats 2 and 4 |
| Hi-hat | Short high-passed noise |
| Bass | Sawtooth through a resonant low-pass with a filter "pluck" |
| Arpeggio | Square wave with a 3/16 echo, 16th notes over the chord tones |
| Lead | Two detuned sawtooths, low-passed |

A track is 4 bars (64 sixteenth-note steps), looped. The first loop is groove only, then the lead melodies take turns.

**Level 1** is hand-written: 128 BPM, A minor, Am F C G. Bass plays 8th notes alternating root and octave, hats play every 16th, and one melody alternates with a groove-only loop.

**Levels 2 and up** are generated from the level number. The same level always gets the same track, so a retry sounds familiar, and the next level always sounds different.

| Element | How it varies |
|---------|---------------|
| Key | Rotates through 7 minor keys (A, C, G, B, F, Bb, E) in steps of 3, so neighboring levels never share a key |
| Chords | One of 8 minor-key progressions, e.g. i-VI-III-VII, i-iv-VI-v, VI-VII-i-i |
| Tempo | 128 BPM + 1.5 per level, capped at 150 (reached at level 16), tracking the rising game speed |
| Bass pattern | One of 5, e.g. root/octave 8ths, driving 16ths, gallop, syncopated |
| Kick and hats | One of 3 patterns each |
| Arpeggio order | One of 6 note orders over the chord |
| Melody | Generated (below) |

Melody generation (seeded random, deterministic per level):
- Each bar takes one of 6 rhythm templates.
- Notes on strong beats (steps 0 and 8, bar starts and the final note) are chord tones. The generator usually moves to the nearest chord tone that differs from the current note, and sometimes leaps further.
- Notes between strong beats move by 1 or 2 scale steps.
- Notes stay within the natural minor scale, in a range of about 1.5 octaves above the tonic.
- Melody B repeats the first two bars of melody A and answers with two new bars (call and response). The lead plays A, then B, alternating.

Checked over levels 2-60: all 59 tracks are distinct, all notes are in key, melodies don't overlap or run past the loop, and they span about an octave on average with under 3% repeated notes. Bass stays at MIDI 40 (82 Hz) or higher so it is audible on small speakers.

Behavior:
- Starts on the first tap (browsers block audio until a user gesture), fading in over 0.3 s.
- Each level starts its own track from the top. The previous track keeps playing through the level-complete screen, then switches when the next level starts.
- Stops with a 0.15 s fade on death, so the derez sound plays alone.
- The audio context suspends when the tab is hidden and resumes when it is visible again.

Scheduling uses a 25 ms timer that queues notes up to 120 ms ahead on the audio clock. Timing stays tight even when frames drop. If the timer stalls, the schedule jumps to the current time instead of playing a burst of late notes.

### Jump sound
A short rising blip, about 0.15 s, played on the frame the player leaves the ground:
- A square wave sliding up a fifth from the current track's tonic (A5 to E6 on level 1), in 60 ms. It follows the key of each level's track, so the blip stays in tune.
- A quieter triangle wave doing the same slide an octave higher, for sparkle.

It plays on actual jumps only, so taps in mid-air make no sound. A tap shortly before landing (input buffer) sounds once, when the jump happens. It is quieter than the derez sound and short enough to repeat often without tiring.

### Derez sound
About one second long, played on death:
- A square wave whose pitch falls in 20 jittery steps (1200 Hz down to about 40 Hz), giving a digital "breaking apart" glitch.
- Band-passed noise sweeping from 3000 Hz down to 150 Hz.
- A low sine drop from 220 Hz to 30 Hz for weight.

### Mixing and mute
- Music and effects go through separate gain buses into a master gain and a compressor, to prevent clipping.
- Mute (M key or speaker icon) sets the master gain to 0. A tap on the icon does not trigger a jump.

## 10. Persistence

`localStorage` holds three values: `neonRunnerBest` (highest Normal level; same key as before modes existed, so existing records carry over), `neonRunnerBestNoRez` (highest No Rez level) and `neonRunnerMuted` (sound preference). Nothing else is stored.

## 11. Testing

Done:
- Syntax check of the inline script with Node.
- Headless simulation: DOM and canvas stubbed, a bot reads obstacle positions and jumps. It completed 15 runs each of levels 1-4, 10-13 and 25-28, plus levels 40-41, covering every obstacle type. A bot that picks the wrong answer for moving blocks died in 5 of 5 runs, which confirms they are a real decision.

- Audio, headless with a mock Web Audio API that rejects invalid values (non-finite numbers, exponential ramps to 0). Checked that music starts on the first tap, the jump sound plays once per actual jump (including buffered jumps) and not for mid-air taps, stays about 0.1 s ahead of the audio clock, stops on death, restarts on retry, and that the derez sound fires on the death frame. Switching levels changes the track (for example, the arpeggio moves from A minor to B minor notes) without starting a second timer. Also checked the speaker icon and M key toggle mute, and the icon tap doesn't jump. No errors.

- Game modes, headless (23 checks): mode buttons by tap and keyboard, taps outside buttons ignored, the 0.5 s death delay, Normal retry, No Rez RESTART and PLAY NORMAL, separate best levels, R and Esc. MENU button (8 checks): returns to the title after the 0.5 s delay, ignored during play and on the No Rez screen, and taps elsewhere still retry.

- Title screen and jump flash, in headless Chromium: the title screen at 1280x760, 390x844, 844x390 and 320x568 shows no overflow, and every button and the records toggle is at least 44 px. In phone emulation, average play-area brightness stayed at 12/255 after a tap, where it previously jumped to 68 for about four frames. The browser smoke suite (3 tests) passed.

- PR #7 look restored (headless Chromium): canvas fills the window exactly at 1280x720, 844x390, 390x844 and 320x568; title, play, both death screens and pause checked by screenshot; colour picker cycles only unlocked colours; fullscreen enters and exits; corner icons are at least 40 CSS px. Browser suite 3/3, physics suite 11/11.

- Portrait layout: checked at 390x844, 375x667 and 768x1024 for title, play, both death screens; no overlaps, controls inside the screen and clear of the corner icons.

Not yet done:
- Visual check in a real browser and on a touch device.
- Listening test. The music and derez sound have not been heard, only checked for correct scheduling.
- Human playtesting of difficulty. The bot is more precise than a person.

## 12. First-time player test

Simulated players (real game code; jump at a tuned distance with gaussian timing error: first-timer ±70 ms, casual ±45 ms, practised ±25 ms; first-timers misread 20% of moving blocks). Before the fixes, the double barrier was 18% of obstacles but caused 82% of first-timer deaths in levels 1-3. Chance to clear a level on one attempt:

| | L1 | L5 | L10 | L15 | L20 |
|---|---|---|---|---|---|
| First-timer, before | 64% | 48% | 28% | 12% | 2% |
| First-timer, after | 90% | 64% | 48% | 14% | 8% |
| Casual, before | 84% | 90% | 62% | 56% | 14% |
| Casual, after | 98% | 82% | 92% | 74% | 44% |

Fixes from the test:
- Double-barrier gap 58 px to 35 px (timing slack for the tallest pair at level 1: 0.10 s to 0.17 s).
- Normal death screen: "TAP TO RETRY" is always shown (dim for the first 0.5 s, then pulsing); MENU is a quieter secondary button.
- Portrait title on touch devices: "ROTATE FOR A BIGGER VIEW" hint (the runner is about 11 px tall in portrait on a 390 px phone, 23 px in landscape).
- Portrait title says "TAP A MODE TO START" (only the buttons respond there).
- Title buttons and HUD show the best level cleared ("none yet" / "NONE" before the first clear), not the best level started.
- "NEW: PLATFORMS" banner on level 2.

### Levels 20-45 with the new obstacles (simulated)
Chance to clear on one attempt, 40 runs each; "before" is the same levels with nothing new after level 15.

| | L20 | L25 | L30 | L35 | L40 | L45 |
|---|---|---|---|---|---|---|
| Practised (±25 ms), before | 60% | 88% | 70% | 50% | 10% | 13% |
| Practised, after | 70% | 78% | 55% | 55% | 20% | 28% |
| Casual (±45 ms), before | 23% | 28% | 8% | 3% | 0% | 0% |
| Casual, after | 18% | 15% | 0% | 0% | 0% | 0% |

Levels 25-30 get harder. Levels 40+ get slightly easier because the new types replace some double barriers and pits, and chasers rarely kill. A brute-force check of jump timings finds a clearing tap for every obstacle on every level from 15 to 50. Lasers and the boost-pad wall caused about 20% of practised-player deaths from level 20, mostly from the assumed 3% of times they jump anyway; real misread rates need a playtest.

## 13. Open Questions and Risks

- Difficulty at higher levels is untuned. Speed rises linearly, but obstacle spacing floors at 0.62 s, so levels beyond about 13 stop getting denser and only get faster. Spikes (level 10) and moving blocks (level 15) add variety but no extra density.
- Moving blocks at level 15 instead of 25 make levels 15-24 harder. Simulated casual player (±45 ms timing, misreads 10% of moving blocks), chance to clear on one attempt: level 15 74% to 48%, level 18 68% to 42%, level 20 44% to 22%; level 25 unchanged at 24%. Levels 1-14 unchanged within noise. How much of this is real depends on how often people misread the blocks; a playtest would tell.
- No pause control. A background tab pauses via `requestAnimationFrame`, but there is no in-game pause.
- Normal's best level does not reflect a full run, since retries are unlimited. No Rez's best level does.

## 14. Possible Extensions (out of scope)

Landing sound effect, a pause button, a score or time-based leaderboard, variable-height jump, ceiling hazards, color themes per level.
