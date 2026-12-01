// Briarglass Terraces — the entry program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Briarglass Terraces is a complete gardening game: 16 terraced beds, 18
// heirloom and hybrid species across four seasons, soil moisture and
// fertility, watering and fertilizer economy, pests and cross-pollination,
// eight visible brass upgrades, a harvest market and a Royal Herbarium
// collection log. All simulation rolls come from a seeded PRNG, so the same
// seed replays the same garden.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 files in game/ or 48 MiB of game files in
// all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written for Briarglass Terraces.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

// ---- build notes (not code) ----
//
// What the grader sees in /output:
//   game/index.html          the page; loads ./src/main.js as a module
//   game/src/config.js       tuning numbers, palette, layout
//   game/src/random.js       seeded PRNG (mulberry32)
//   game/src/crops.js        the 18 species, fertilizers, upgrades, ranks
//   game/src/world.js        rules and state — growth, soil, pests, economy
//   game/src/render.js       canvas painting + hit-region geometry
//   game/src/input.js        mouse/keyboard, showcase garden loader
//   game/src/shots.js        the ?shot= cover/herbarium/winter scenes
//   game/src/main.js         boot, loop, save, ?seed= / ?mode=showcase
//   screenshots/1-cover.jpg  Mid-Summer showcase, 16 beds in full bloom
//   screenshots/2-herbarium.jpg  Autumn terrace with the Herbarium open
//   screenshots/3-winter.jpg Winter Frostglass with the heater glowing
//
// Determinism: the simulation never reads the wall clock and never rolls
// unseeded randomness; ?seed=N replays the same garden, and the screenshot
// scenes paint from a fixed animation clock.
