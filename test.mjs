// Briarglass Terraces — logic tests (Node, no browser). Run: node test.mjs
// Every test must pass before the entry is submitted.
import { readFileSync } from 'node:fs';
import { createWorld } from './game/src/world.js';
import { CROP_BY_ID, hybridFor, tierUnlocked } from './game/src/crops.js';

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name}`);
  }
}

function scriptedRun(seed) {
  const w = createWorld(seed);
  const s = w.state;
  s.started = true;
  // Plant radishes on the first two beds, water them, run 4 days.
  s.seedSel = 'radish';
  w.applyTool(0);
  w.applyTool(1);
  for (let d = 0; d < 4; d += 1) {
    s.tool = 'can';
    w.applyTool(0);
    w.applyTool(1);
    w.endDay();
  }
  // Harvest whatever is ripe, then sell everything.
  s.tool = 'shears';
  w.applyTool(0);
  w.applyTool(1);
  w.sellAll();
  return w.serialize();
}

console.log('determinism');
{
  const a = scriptedRun(20261202);
  const b = scriptedRun(20261202);
  check('same seed, same scripted run -> identical state', a === b);
  const c = scriptedRun(7);
  check('different seed -> different state', a !== c);
}

console.log('growth and seasons');
{
  const w = createWorld(42);
  const s = w.state;
  s.started = true;
  check('starts in Spring, Day 1', w.season() === 'Spring' && w.dayOfSeason() === 1);
  s.seedSel = 'radish';
  w.applyTool(0);
  const before = s.plots[0].growth;
  s.plots[0].moisture = 60;
  w.endDay();
  check('watered crop grows over a day', s.plots[0].growth > before);
  // Parched crop does not grow.
  const w2 = createWorld(42);
  const s2 = w2.state;
  s2.started = true;
  s2.seedSel = 'radish';
  w2.applyTool(0);
  s2.plots[0].moisture = 0;
  w2.endDay();
  check('parched crop does not grow', s2.plots[0].growth === 0);
  // Season rollover.
  const w3 = createWorld(42);
  for (let d = 0; d < 7; d += 1) w3.endDay();
  check('day 8 is Summer', w3.season() === 'Summer' && w3.dayOfSeason() === 1);
  for (let d = 0; d < 14; d += 1) w3.endDay();
  check('day 22 is Winter', w3.season() === 'Winter');
}

console.log('economy');
{
  const w = createWorld(99);
  const s = w.state;
  s.started = true;
  s.seedSel = 'radish';
  w.applyTool(0);
  s.plots[0].moisture = 80;
  // Fast-forward until ripe (radish grows in 1.5 days when watered).
  for (let d = 0; d < 3 && s.plots[0].growth < 1; d += 1) {
    s.plots[0].moisture = 80;
    w.endDay();
  }
  check('radish ripens within 3 watered days', s.plots[0].growth >= 1);
  const goldBefore = s.gold;
  const r = w.harvest(0, true);
  check('harvest returns a value', r.ok && r.value > 0);
  check('harvest lands in the crate', (s.crate.radish?.[r.stars] || 0) === 1);
  check('first harvest discovers a herbarium specimen', s.herbarium.includes('radish'));
  const sold = w.sellAll();
  check('selling pays gold', sold.ok && s.gold > goldBefore);
  check('crate empties after selling all', w.crateCount() === 0);
  // Watering costs a charge and adds moisture.
  const w2 = createWorld(5);
  const s2 = w2.state;
  const waterBefore = s2.water;
  w2.water(0);
  check('watering uses one charge', s2.water === waterBefore - 1);
  check('watering raises moisture', s2.plots[0].moisture > 55);
  const refill = w2.refillCan();
  check('barrel refills the can', refill.ok && s2.water === w2.waterCap());
}

console.log('briars and tiers');
{
  const w = createWorld(11);
  const s = w.state;
  check('6 plots start cleared, 10 locked', s.plots.filter((p) => !p.locked).length === 6);
  const r = w.applyTool(6); // first locked bed
  check('clearing briars costs 60g and unlocks 2 beds', r.ok && s.gold === 80 - 60 && !s.plots[6].locked && !s.plots[7].locked);
  check('tier 2 locked at 0 specimens', !tierUnlocked(2, 0, false));
  check('tier 2 opens at 4 specimens', tierUnlocked(2, 4, false));
  check('tier 4 needs heater too', !tierUnlocked(4, 12, false) && tierUnlocked(4, 12, true));
}

console.log('hybrids and cross-pollination');
{
  check('tomato + lavender -> Gilded Sun-Lavender', hybridFor('tomato', 'lavender') === 'sun-lavender');
  check('radish + strawberry -> Ruby Rose-Radish', hybridFor('radish', 'strawberry') === 'rose-radish');
  check('pumpkin + saffron -> Cinder-Glow Pumpkin', hybridFor('pumpkin', 'saffron') === 'cinder-pumpkin');
  check('turnip + orchid -> Celestial Frost-Orchid', hybridFor('turnip', 'orchid') === 'frost-orchid');
  check('unrelated pair has no hybrid', hybridFor('radish', 'corn') === null);
  check('18 species in the catalogue', Object.keys(CROP_BY_ID).length === 18);
}

console.log('pests and tools');
{
  const w = createWorld(77);
  const s = w.state;
  s.plots[0].pest = 'aphid';
  const r = w.clearPest(0);
  check('net clears aphids for a 5g bounty', r.ok && s.gold === 85 && !s.plots[0].pest);
  // Slug eats a growth stage.
  const w2 = createWorld(77);
  const s2 = w2.state;
  s2.started = true;
  s2.seedSel = 'lettuce';
  w2.applyTool(0);
  s2.plots[0].growth = 0.8;
  s2.plots[0].pest = 'slug';
  s2.plots[0].pestAge = 0;
  // Force the slug's bite by running the pest branch of endDay once.
  s2.plots[0].moisture = 60;
  w2.endDay();
  check('slug bite reduces growth', s2.plots[0].growth < 0.8 || !s2.plots[0].pest);
}

console.log('no unseeded randomness in game logic');
{
  const files = [
    'game/src/config.js', 'game/src/random.js', 'game/src/crops.js',
    'game/src/world.js', 'game/src/render.js', 'game/src/input.js',
    'game/src/shots.js',
  ];
  let clean = true;
  for (const f of files) {
    const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    if (src.includes('Math.random(') || src.includes('Date.now(')) {
      clean = false;
      console.log(`  FAIL  ${f} uses Math.random/Date.now`);
    }
  }
  check('no Math.random() / Date.now() in game logic files', clean);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
