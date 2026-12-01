# mothlight-arcade-01

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/saifulsidik801-ship-it/mothlight-arcade-01/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/saifulsidik801-ship-it/mothlight-arcade-01/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

MOTHLIGHT — Keeper of the Last Lantern. An original arcade game: fly the ember moth through a bioluminescent grove, gather moonpetals, blast thornwasps and sporebats, graze them CLOSE for bonus points, and survive the waves until the Gloomshroom wakes. Score at the top, lives as little moths in the corner, wave number, and a game over that shows the final score. All art is original generated illustration; all sound is synthesised in the browser. No network requests, no libraries — plain static files that play offline in desktop Chrome.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. Move with WASD / arrows or the mouse, fire with SPACE or click, dash with SHIFT, pause with P, mute with M.

## Screenshots

The four screenshots under screenshots/ are real renders of the game's own code, staged by the autopilot in game/src/shots.js (see shots.json): the wave-3 frenzy with the Gloomshroom boss, wave-2 play, the title screen, and the game-over screen with its final score.

## Structure

- `main.ts` — the hand-in program: copies game/ and screenshots/ to /output and writes dossier.json
- `game/index.html` — the page; `game/src/` is the game, one job per file:
  - `config.js` — every tuning number and colour
  - `random.js` — the seeded random source (deterministic screenshots)
  - `input.js` — keyboard and mouse
  - `audio.js` — synthesised sound effects and generative music
  - `world.js` — the rules: moth, wasps, bats, boss, bolts, petals, waves, combo
  - `render.js` — drawing: additive illustrated sprites, HUD, panels
  - `shots.js` — the deterministic screenshot scenes and their autopilot
  - `main.js` — boot, the fixed-step loop, screens
- `game/assets/` — original generated illustration art (background, moth, wasp, bat, boss, orb, lantern)
- `vendor/makefun-game.ts` — the kit's copy, unchanged
- `shots.json` — which scene each screenshot is

---

<sub>Entered on [make.fun](https://make.fun/?ref=saifulsidik801-ship-it&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
