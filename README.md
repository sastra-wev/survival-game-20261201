# Emberfall Vale — Survive 7 Days

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sastra-wev/survival-game-20261201/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sastra-wev/survival-game-20261201/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete original 2D survival game for the [make.fun "Make the best survival game" bounty](https://make.fun/bounty/best-survival-game-20261130-2200). You are Sastra, a survivor washed up on Emberfall Vale — a wild island of pines, ponds and wolf dens. Gather wood, stone, fiber and berries, craft an axe, a spear and a campfire, build walls, a shelter and finally a Signal Fire, and live through 7 days and 7 wolf-haunted nights until dawn brings rescue.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) — the game runs fully offline in desktop Chrome, no network requests.

- **WASD / arrows** — move (hold **Shift** to sprint, costs stamina)
- **Click the ground** — walk there and auto-gather what you reach
- **Space** — chop / mine / gather / fight with your tool
- **E** — eat (cooked meat, then berries, then mushrooms)
- **1–9 or click the panel** — craft: Wood Axe, Stone Pick, Hunter Spear, Campfire, Wood Wall, Shelter, Signal Fire, Torch, Cook Meat
- **F** — sleep in a shelter at night (skips the night, heals)
- **P** — pause · **M** — mute

## The survival loop

- **Day/night**: 120-second days. Daylight is for gathering and building; at night wolves hunt, warmth drains, and only firelight keeps you safe.
- **Needs**: health, hunger, warmth and stamina. Starving or freezing drains health. Berries and mushrooms feed you; raw wolf meat must be cooked at a campfire.
- **Crafting that answers danger**: an axe fells trees faster, a pick breaks rock, a spear kills wolves in two hits, walls block them, a torch widens your light, a shelter lets you sleep the night away.
- **Weather**: rain rolls in, drains warmth faster, and darkens the vale.
- **Win**: build the Signal Fire (15 wood, 8 stone, 6 fiber) and survive until dawn — a boat comes for you. **Lose**: your health reaches zero.

## Tech

Plain HTML5 canvas + ES modules, zero libraries, zero network requests. All art is drawn in code and all sound is synthesized with WebAudio. Screenshots in `screenshots/` are real renders of the game's own code, staged by `game/src/shots.js`, which plays the real rules forward with an autopilot.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning constants
- `game/src/world.js` — seeded island generation, resources, wolves
- `game/src/game.js` — survival loop, day/night, needs, win/lose
- `game/src/crafting.js` — recipes and building
- `game/src/render.js` — canvas drawing, lighting, HUD, screens
- `game/src/audio.js` — synthesized WebAudio sound effects
- `game/src/input.js` — keyboard + mouse
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and frame loop
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)

## License

MIT — see `LICENSE`.
