// Briarglass Terraces v2 — logic tests (Node, no browser). Run: node test.mjs
// Every test must pass before the entry is submitted.
import { readFileSync } from 'node:fs';
import { createRandom } from './game/src/random.js';
import { createWorld } from './game/src/world.js';
import { CROPS, CROP_BY_ID, hybridFor, rankFor, tierUnlocked } from './game/src/crops.js';
import { rollWeather } from './game/src/weather.js';
import { genOrders, rollPrices } from './game/src/market.js';
import { computeRibbon, ribbonTierFor } from './game/src/ribbon.js';
import { hasWardNeighbour } from './game/src/invasion.js';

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
  check('8 plots start cleared, 16 locked', s.plots.filter((p) => !p.locked).length === 8);
  const r = w.applyTool(8); // first locked bed
  check('clearing briars costs 60g and unlocks 4 beds', r.ok && s.gold === 80 - 60 && !s.plots[8].locked && !s.plots[11].locked);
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
  check('24 species in the catalogue', Object.keys(CROP_BY_ID).length === 24);
  check('6 Conservatory Rares', CROPS.filter((c) => ['delphinium', 'dahlia', 'hellebore', 'moonribbon', 'poppy', 'salvia'].includes(c.id)).length === 6);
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
  s2.plots[0].moisture = 60;
  w2.endDay();
  check('slug bite reduces growth', s2.plots[0].growth < 0.8 || !s2.plots[0].pest);
}

console.log('weather (v2)');
{
  // Deterministic forecast rolls.
  const seqA = [0, 1, 2, 3, 4, 5, 6].map(() => rollWeather(createRandom(5), 'Spring'));
  const seqB = [0, 1, 2, 3, 4, 5, 6].map(() => rollWeather(createRandom(5), 'Spring'));
  check('same seed -> same weather sequence', JSON.stringify(seqA) === JSON.stringify(seqB));
  // Rain waters the beds (+45% before the morning drain).
  const wRain = createWorld(42);
  const sRain = wRain.state;
  sRain.started = true;
  sRain.seedSel = 'radish';
  wRain.applyTool(0);
  sRain.plots[0].moisture = 20;
  sRain.weatherTomorrow = 'rain';
  wRain.endDay();
  check('rain day waters the beds', sRain.weather === 'rain' && sRain.plots[0].moisture >= 50);
  // Drought doubles evaporation.
  const wDry = createWorld(42);
  const sDry = wDry.state;
  sDry.started = true;
  sDry.seedSel = 'radish';
  wDry.applyTool(0);
  sDry.plots[0].moisture = 60;
  sDry.weatherTomorrow = 'drought';
  wDry.endDay();
  const wSun = createWorld(42);
  const sSun = wSun.state;
  sSun.started = true;
  sSun.seedSel = 'radish';
  wSun.applyTool(0);
  sSun.plots[0].moisture = 60;
  sSun.weatherTomorrow = 'sun';
  wSun.endDay();
  check('drought evaporates more than sun', sDry.plots[0].moisture < sSun.plots[0].moisture);
  // Frost pauses a non-hardy crop and marks frostbite.
  const wFrost = createWorld(42);
  const sFrost = wFrost.state;
  sFrost.started = true;
  sFrost.totalDay = 22; // Winter, Day 1
  sFrost.seedSel = 'radish';
  wFrost.applyTool(0);
  sFrost.plots[0].growth = 0.5;
  sFrost.plots[0].moisture = 60;
  sFrost.weatherTomorrow = 'frost';
  wFrost.endDay();
  check('frost pauses non-hardy growth + frostbite', sFrost.weather === 'frost' && sFrost.plots[0].growth === 0.5 && sFrost.plots[0].frostbitten);
  // A Glass Cloche guards the same bed.
  const wCloche = createWorld(42);
  const sCloche = wCloche.state;
  sCloche.started = true;
  sCloche.totalDay = 22;
  sCloche.seedSel = 'radish';
  wCloche.applyTool(0);
  sCloche.plots[0].growth = 0.5;
  sCloche.plots[0].moisture = 60;
  sCloche.plots[0].cloche = true;
  sCloche.weatherTomorrow = 'frost';
  wCloche.endDay();
  check('cloche keeps a bed growing in frost', sCloche.plots[0].growth > 0.5 && !sCloche.plots[0].frostbitten);
  // Rare flags.
  check('hellebore blooms in frost, moonribbon is fragile', CROP_BY_ID.hellebore.frostBloom === true && CROP_BY_ID.moonribbon.fragile === true);
  check('dahlia is drought-tolerant', CROP_BY_ID.dahlia.droughtTolerant === true);
}

console.log('pest invasion (v2)');
{
  // The swarm lands on Day 4.
  const w = createWorld(42);
  const s = w.state;
  s.started = true;
  s.totalDay = 3;
  w.endDay();
  const swarmed = s.plots.filter((p) => p.swarm > 0);
  check('swarm lands on Day 4 on 3-5 beds', s.invasion.active && swarmed.length >= 3 && swarmed.length <= 5 && swarmed.every((p) => p.swarm === 3));
  // Neem knocks off 2 pips and shields for 2 days.
  const w2 = createWorld(1);
  const s2 = w2.state;
  s2.plots[0].swarm = 3;
  s2.supplies.neem = 2;
  const rn = w2.sprayNeem(0);
  check('neem spray knocks off 2 pips', rn.ok && s2.plots[0].swarm === 1 && s2.plots[0].neemDays === 2 && s2.supplies.neem === 1);
  // Ladybugs clear a bed outright.
  const w3 = createWorld(1);
  const s3 = w3.state;
  s3.plots[0].swarm = 3;
  s3.supplies.ladybug = 1;
  const rl = w3.releaseLadybugs(0);
  check('ladybug jar clears a swarm', rl.ok && s3.plots[0].swarm === 0 && s3.supplies.ladybug === 0);
  // Salvia ward: a grown Night-Salvia guards orthogonal neighbours.
  const w4 = createWorld(1);
  const s4 = w4.state;
  s4.plots[0].cropId = 'salvia';
  s4.plots[0].growth = 0.5;
  check('salvia wards adjacent beds', hasWardNeighbour(1, s4) && !hasWardNeighbour(5, s4));
}

console.log('market and orders (v2)');
{
  const a = rollPrices(createRandom(5), 'Spring', {}, null);
  const b = rollPrices(createRandom(5), 'Spring', {}, null);
  check('same seed -> same price board', JSON.stringify(a) === JSON.stringify(b));
  const glut = rollPrices(createRandom(5), 'Spring', { radish: 4 }, null);
  check('selling >3 of one species forces Glut', glut.radish.demand === 'Glut');
  const orders = genOrders(createRandom(7), 'Summer');
  check('3 unique Summer orders per season', orders.length === 3 && orders.every((o) => o.season === 'Summer') && new Set(orders.map((o) => o.name)).size === 3);
  // Delivering an order pays the reward and consumes the crate.
  const w = createWorld(3);
  const s = w.state;
  s.market.orders = [{ season: 'Summer', name: 'Test Order', items: [{ crop: 'radish', n: 2 }], reward: 100, rewardItem: null, done: false }];
  s.crate = { radish: { 1: 2, 2: 0, 3: 0 } };
  const goldBefore = s.gold;
  const r = w.deliverOrder(0);
  check('order delivery pays +100g and empties the crate', r.ok && s.gold === goldBefore + 100 && s.market.orders[0].done && (s.crate.radish[1] || 0) === 0);
  // Scarce prices multiply the sale value.
  const w2 = createWorld(3);
  const s2 = w2.state;
  s2.demand = [];
  s2.market.prices = { radish: { demand: 'Scarce', mult: 1.4, trend: 'up' } };
  s2.crate = { radish: { 1: 1, 2: 0, 3: 0 } };
  const sold = w2.sellCrop('radish', 1);
  check('Scarce sale pays 18g x 1.4 = 25g', sold.ok && sold.value === 25);
}

console.log('ribbon scoring (v2)');
{
  const w = createWorld(8);
  const empty = computeRibbon(w.state, { season: 'Spring', seasonWilts: 0, pestFree: false, invasionCleared: false });
  check('empty garden scores 15 (stewardship only)', empty.total === 15 && empty.tier.short === 'Unranked');
  // A full terrace of 24 distinct blooming species, pest-free.
  const w2 = createWorld(8);
  const s2 = w2.state;
  CROPS.forEach((crop, i) => {
    s2.plots[i].locked = false;
    s2.plots[i].cropId = crop.id;
    s2.plots[i].growth = 1;
  });
  const full = computeRibbon(s2, { season: 'Summer', seasonWilts: 0, pestFree: true, invasionCleared: true });
  check('full blooming terrace scores Grand Champion', full.total >= 95 && full.tier.short === 'Grand Champion');
  check('88/100 is Royal Blue, 30/100 is Unranked', ribbonTierFor(88).short === 'Royal Blue' && ribbonTierFor(30).short === 'Unranked');
}

console.log('supplies and upgrades (v2)');
{
  const w = createWorld(2);
  const s = w.state;
  s.supplies.cloche = 1;
  const r1 = w.placeCloche(0);
  check('cloche places on a bed', r1.ok && s.plots[0].cloche && s.supplies.cloche === 0);
  const r2 = w.placeCloche(0);
  check('cloche lifts back into supplies', r2.ok && !s.plots[0].cloche && s.supplies.cloche === 1);
  const w2 = createWorld(2);
  w2.state.gold = 1000;
  let okCount = 0;
  for (let i = 0; i < 7; i += 1) if (w2.buyUpgradeById('sprinklers').ok) okCount += 1;
  check('sprinklers cap at 6 rows', okCount === 6 && w2.state.upgrades.sprinklers === 6);
  check('rank 5 at 24 specimens', rankFor(24) === 5);
}

console.log('no unseeded randomness in game logic');
{
  const files = [
    'game/src/config.js', 'game/src/random.js', 'game/src/crops.js',
    'game/src/weather.js', 'game/src/market.js', 'game/src/ribbon.js',
    'game/src/invasion.js', 'game/src/world.js', 'game/src/render.js',
    'game/src/input.js', 'game/src/shots.js',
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
