// Boot and the one loop: input is read by pointer and keyboard events, the
// world advances in real seconds (one game-day is 30s at 1x), and the renderer
// paints what is there. The game moves between two screens: title and play.
// ?seed=N fixes the daily rolls. ?shot=cover|herbarium|winter|market|report|
// start (with &seed=N) stages that scene instead of running the loop, paints
// it twice and sets window.__shotReady for a screenshot.
// ?mode=showcase opens the demo garden straight away. ?demo=showcase|frost|
// market|report loads a deterministic demo state and plays it live.
import { BEST_KEY, RIBBON_KEY, SAVE_KEY } from './config.js';
import { createWorld } from './world.js';
import { createRenderer, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createInput, loadFrost, loadMarket, loadReport, loadShowcase } from './input.js';
import { stageShot } from './shots.js';
import { seedFromString } from './random.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const mode = params.get('mode');
const demo = params.get('demo');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261202;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
// Exposed for automated play-testing (screenshots, CDP clicks); the game
// itself never reads it.
window.__briarglass = world;

function readSave() {
  try {
    return window.localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

function saveGame() {
  try {
    window.localStorage.setItem(SAVE_KEY, world.serialize());
  } catch {
    // Storage can be off (private windows): the estate then lasts this visit only.
  }
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Ignore: best gold is a nicety, not the game.
  }
}

function readBestRibbon() {
  try {
    return Number.parseInt(window.localStorage.getItem(RIBBON_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestRibbon(value) {
  try {
    window.localStorage.setItem(RIBBON_KEY, String(value));
  } catch {
    // Ignore.
  }
}

world.state.hasSave = readSave() !== null;
world.state.bestGold = readBest();
world.state.bestRibbon = readBestRibbon();

let screen = SCREEN_TITLE;

const hooks = {
  screen: () => screen,
  begin() {
    world.state.started = true;
    world.state.speed = 1;
    screen = SCREEN_PLAY;
    status.textContent = 'Playing Briarglass Terraces. Plant seeds with the trowel.';
  },
  showcase() {
    loadShowcase(world);
    screen = SCREEN_PLAY;
    status.textContent = 'Showcase Demo Garden. Every system is live.';
  },
  challenge() {
    // A fresh page load with the fixed challenge seed replays the same garden.
    window.location.search = `?seed=${seedFromString('BT-2026-SPR')}`;
  },
  demo(name) {
    if (name === 'frost') loadFrost(world);
    else if (name === 'market') loadMarket(world);
    else if (name === 'report') loadReport(world);
    else loadShowcase(world);
    screen = SCREEN_PLAY;
    status.textContent = `Demo: ${name}. Every system is live.`;
  },
  continueGame() {
    const data = readSave();
    if (!data) return;
    world.load(data);
    screen = SCREEN_PLAY;
    status.textContent = 'Welcome back to Briarglass Terraces.';
  },
};
createInput(canvas, world, hooks);

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  let painted = 0;
  let t = 1.5; // fixed animation clock: the same seed always paints the same frame
  function paint() {
    renderer.draw(world, screen, t);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let last = performance.now();
  let t = 0;
  let saveTimer = 0;
  let best = world.state.bestGold;
  let bestRibbon = world.state.bestRibbon;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    t += dt;
    if (screen === SCREEN_PLAY) {
      world.step(dt);
      if (world.state.toast) {
        world.state.toastAge = (world.state.toastAge || 0) + dt;
        if (world.state.toastAge > 3) world.state.toast = null;
      }
      saveTimer += dt;
      if (saveTimer > 15 && world.state.started && !world.state.showcase) {
        saveTimer = 0;
        saveGame();
      }
      if (world.state.gold > best) {
        best = world.state.gold;
        world.state.bestGold = best;
        saveBest(best);
      }
      const ribbon = world.ribbonNow();
      if (ribbon.total > bestRibbon) {
        bestRibbon = ribbon.total;
        world.state.bestRibbon = bestRibbon;
        saveBestRibbon(bestRibbon);
      }
    }
    renderer.draw(world, screen, t);
  }

  // Leaving the tab pauses a running game rather than letting a day pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY && world.state.speed !== 0) {
      world.state.speed = 0;
      status.textContent = 'Paused.';
    }
  });

  status.textContent = 'Briarglass Terraces. Press Enter or click Begin Restoration to start.';
  if (mode === 'showcase') hooks.showcase();
  else if (demo) hooks.demo(demo);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
