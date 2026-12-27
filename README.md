# emberdeep-delve

[![make.fun competition](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200)
[![rank](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200/caixuangg-svg/emberdeep-delve/rank.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200/leaderboard)
[![reward](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200/caixuangg-svg/emberdeep-delve/reward.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200)

Emberdeep Delve (烬渊探险) is a 2D top-down dungeon crawler that runs in the browser on a 1280×720 canvas. You fight your way down three randomly generated floors, facing five kinds of monsters, opening chests, dodging traps, buying gear in the shop, recovering at the healing spring, and upgrading three weapons as you go. At the bottom waits the Boss, the Molten Colossus (熔核巨像). A HUD keeps track of your health, gold and progress, and WebAudio provides the sound effects and music. There are no dependencies to install: the game is plain static files, and every run lays out a fresh dungeon.

## Controls

- Move: WASD or arrow keys (hold Shift to sprint)
- Attack: mouse click or Space
- Interact: E — Use item: Q or right-click
- Switch weapon: 1 / 2 / 3 or mouse wheel
- Map: M — Pause: Esc or P — Restart: R

## Run it

Requires Node.js 22. From this directory, start the included static server:

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser and click to start. To build the submission dossier locally instead, run:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That writes `out/dossier.json` along with copies of `game/` and `screenshots/`.

## Competition

Entered in the make.fun dungeon-crawler bounty: https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200
