// Briarglass Terraces v2 — the entry program (Node 22, standard library only).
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
// Briarglass Terraces v2 is a complete gardening game: 24 terraced beds on
// three limestone tiers, 24 heirloom and Conservatory Rare species across
// four seasons, deterministic weather (Rain / Drought / Frost) with a 2-day
// forecast, the seasonal Pest-Invasion event with Ladybug / Neem / Salvia
// counterplay, a Market Stall economy (Scarce / Steady / Glut prices,
// anti-monoculture feedback, Seasonal Buyer Orders), Glass Cloches and Shade
// Nets, eight visible brass upgrades, and the 0-100 Garden-Show Ribbon
// judged at the close of every season. All simulation rolls come from a
// seeded PRNG, so the same seed replays the same garden.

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
  console.log('dossier.json written for Briarglass Terraces v2.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

// ---- build notes (not code) ----
//
// What the grader sees in /output:
//   game/index.html          the page; loads ./src/main.js as a module
//   game/src/config.js       tuning numbers, palette, layout, ribbon tiers
//   game/src/random.js       seeded PRNG (mulberry32) + string seeds
//   game/src/crops.js        the 24 species, fertilizers, upgrades, ranks
//   game/src/weather.js      deterministic weather machine + forecast
//   game/src/market.js       price board, demand, Seasonal Buyer Orders
//   game/src/ribbon.js       the 0-100 Garden-Show Ribbon scorer
//   game/src/invasion.js     seasonal swarm scheduler + counterplay
//   game/src/world.js        rules and state — growth, soil, pests, economy
//   game/src/render.js       canvas painting + hit-region geometry
//   game/src/input.js        mouse/keyboard, demo gardens, ?demo= hooks
//   game/src/shots.js        the ?shot= cover/market/frost/report scenes
//   game/src/main.js         boot, loop, save, ?seed= / ?mode=showcase
//   screenshots/1-cover.jpg  Summer showcase, 22 of 24 beds in bloom
//   screenshots/2-market.jpg Market Stall with Scarce prices + orders
//   screenshots/3-frost.jpg  Winter Frostglass, hellebores under cloches
//   screenshots/4-report.jpg Season Report, Royal Blue ribbon, 88/100
//
// Determinism: the simulation never reads the wall clock and never rolls
// unseeded randomness; ?seed=N replays the same garden, and the screenshot
// scenes paint from a fixed animation clock.
