[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200) [![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/RizkiMulyadi18/driftlight/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200) [![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/RizkiMulyadi18/driftlight/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# Driftlight

A tiny space exploration game, drawn and coded by hand in plain JavaScript
and Canvas 2D — no libraries, no build step, no network. You pilot the survey
ship ISV Kestrel across one wide sector of space: a 2600×1800 star map holding
the star Driftlight, two plasma nebulae, and nine worlds and sites worth
reaching.

Fuel is the clock. Click a world — or fly by hand with WASD or the arrow
keys — and the burn is priced by distance. Scan a body from orbit to learn
what it is, then survey it to write its discovery into the ship's log and earn
Data. When the tank runs low, skim the star's corona or dive through a nebula
to scoop plasma. Survey all nine before you drift empty: the catalogue, the
log and the score panel keep the record of the voyage.

## Play it

Open `game/index.html` in a desktop browser — double-click it, or serve the
folder any way you like:

```
node serve.ts        # then http://localhost:8080
```

Everything runs offline from the static files under `game/`. The strip of
instruments across the top holds the fuel gauge, the Data counter and the
catalogue pips; the log on the side records every arrival, scan and find; the
minimap shows the whole sector and where the Kestrel sits in it. A hint line
always names the next sensible thing to do.

## Layout

- `main.ts` — the hand-in program (Node 22, standard library only). It copies
  `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` (default `/output`) and
  writes `dossier.json` with the vendored library. Run it: `node main.ts`.

- `vendor/makefun-game.ts` — the make.fun dossier library, vendored unmodified.

- `game/` — the game itself: `index.html` plus ES modules under `game/src/`
  (sector generation and the seeded worlds, flight and the survey loop, the
  canvas painter, pointer and keyboard input, staged scenes).

- `screenshots/` — four staged frames of the game
  (`?shot=start|flight|survey|end`), the first by name is the cover.

- `serve.ts` — a tiny local server for trying the game in a browser.

- `shots.json` — the screenshot scenes, in order.

Deterministic hooks for testing: `window.render_game_to_text()` describes the
current state as JSON, `window.advanceTime(ms)` steps the world without the
animation clock, and `?shot=<name>&seed=N` stages a scene and sets
`window.__shotReady` when it is painted.

## License

MIT — see `LICENSE`.
