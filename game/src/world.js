// Briarglass Terraces — the game's rules and state, with no drawing and no
// browser in it. Every roll comes from the seeded PRNG, so two runs from the
// same seed play out identically. step() advances one real second of play;
// endDay() runs the dawn tick. Nothing here touches Date or Math.random.

import {
  CLEAR_TIERS, CISTERN_CAPACITY, CISTERN_CAPACITY_UPGRADED, DAYS_PER_SEASON,
  SEASONS, START_COMPOST, START_GOLD, START_UNLOCKED, START_WATER,
  WATER_PER_CLICK,
} from './config.js';
import {
  CROP_BY_ID, CROPS, FERTILIZERS, RANKS, STAR_MULT, hybridFor, rankFor,
  tierUnlocked,
} from './crops.js';
import { chance, createRandom, pick } from './random.js';

export const TOOL_TROWEL = 'trowel';
export const TOOL_CAN = 'can';
export const TOOL_SHEARS = 'shears';
export const TOOL_NET = 'net';
export const TOOL_SCOOP = 'scoop';
export const TOOL_PRESS = 'press';

export const PEST_APHID = 'aphid';
export const PEST_SLUG = 'slug';
export const PEST_BLIGHT = 'blight';
export const PEST_BINDWEED = 'bindweed';

const NEIGHBOURS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function plotIndex(row, col) {
  return row * 4 + col;
}

export function neighboursOf(index) {
  const row = Math.floor(index / 4);
  const col = index % 4;
  const out = [];
  for (const [dr, dc] of NEIGHBOURS) {
    const r = row + dr;
    const c = col + dc;
    if (r >= 0 && r < 4 && c >= 0 && c < 4) out.push(plotIndex(r, c));
  }
  return out;
}

function newPlot(index, locked) {
  return {
    index, locked, cropId: null, growth: 0, moisture: 55, fertility: 60,
    pest: null, pestAge: 0, wiltDays: 0, wilted: false, boneMeal: false,
    kelp: false, mulchDays: 0, regrowsLeft: 0, precisionOk: true,
    hybridSeed: null, crow: null, giant: false,
  };
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    seed,
    totalDay: 1,
    dayProgress: 0, // 0..1 through the current day
    speed: 1, // 0 paused, 1, 2
    gold: START_GOLD,
    water: START_WATER,
    compost: START_COMPOST,
    lifetimeEarned: 0,
    plots: [],
    seeds: { radish: 5, lettuce: 3, pea: 3, daisy: 2 },
    crate: {}, // cropId -> {1: n, 2: n, 3: n}
    fert: { compost: 1, bonemeal: 0, kelp: 0, mulch: 0 },
    upgrades: { cistern: false, sprinklers: 0, scarecrow: false, rimtape: false, hive: false, vents: false, heater: false, press: false },
    herbarium: [],
    demand: [],
    weather: 'sun',
    weatherTomorrow: 'sun',
    events: [],
    popups: [],
    tool: TOOL_TROWEL,
    seedSel: 'radish',
    fertSel: 'compost',
    drawer: null, // null | 'shop' | 'market' | 'herbarium'
    shopTab: 'seeds',
    shopScroll: 0,
    marketTab: 'crate',
    selectedPlot: -1,
    hoverPlot: -1,
    victory: false,
    rank: 0,
    bestGold: 0,
    harvests: 0,
    started: false,
    showcase: false,
  };
  for (let i = 0; i < 16; i += 1) state.plots.push(newPlot(i, i >= START_UNLOCKED));

  function season() {
    return SEASONS[Math.floor((state.totalDay - 1) / DAYS_PER_SEASON) % 4];
  }
  function dayOfSeason() {
    return ((state.totalDay - 1) % DAYS_PER_SEASON) + 1;
  }
  function year() {
    return Math.floor((state.totalDay - 1) / (DAYS_PER_SEASON * 4)) + 1;
  }
  function waterCap() {
    return state.upgrades.cistern ? CISTERN_CAPACITY_UPGRADED : CISTERN_CAPACITY;
  }
  function log(message) {
    state.events.unshift(message);
    if (state.events.length > 4) state.events.length = 4;
  }
  function popup(plotIndexValue, text, color) {
    state.popups.push({ plot: plotIndexValue, text, color: color || '#D49A2A', age: 0 });
    if (state.popups.length > 12) state.popups.shift();
  }
  function herbariumCount() {
    return state.herbarium.length;
  }
  function hasHeater() {
    return state.upgrades.heater;
  }

  function rollWeather(forSeason) {
    const r = random();
    if (forSeason === 'Spring') return r < 0.45 ? 'rain' : 'sun';
    if (forSeason === 'Summer') return r < 0.35 ? 'sunburst' : 'sun';
    if (forSeason === 'Autumn') return r < 0.25 ? 'mist' : 'sun';
    return r < 0.2 ? 'snow' : 'sun';
  }

  function rollDemand() {
    const s = season();
    const pool = CROPS.filter((c) => !c.hybrid && (c.seasons.includes(s) || c.seasons.includes('All')));
    const first = pick(random, pool).id;
    let second = pick(random, pool).id;
    if (second === first && pool.length > 1) second = pool[(pool.indexOf(CROP_BY_ID[first]) + 1) % pool.length].id;
    state.demand = [first, second];
  }

  function seasonFactor(crop) {
    const s = season();
    if (crop.seasons.includes('All')) return 1;
    if (crop.seasons.includes(s)) return 1;
    if (s === 'Winter') {
      if (crop.hardy) return 1;
      return state.upgrades.heater ? 0.6 : 0.35;
    }
    return 0.25;
  }

  function moistureFactor(plot) {
    if (plot.moisture <= 0) return 0;
    if (plot.moisture < 35) return 0.45;
    if (plot.moisture <= 85) return 1;
    if (plot.moisture <= 90) return 0.9;
    return 0.5; // waterlogged
  }

  function fertilityFactor(plot) {
    if (plot.fertility > 70) return 1.25;
    if (plot.fertility < 30) return 0.75;
    return 1;
  }

  function growthRate(plot) {
    const crop = CROP_BY_ID[plot.cropId];
    let rate = (1 / crop.grow) * seasonFactor(crop) * moistureFactor(plot) * fertilityFactor(plot);
    if (plot.boneMeal) rate *= 1.35;
    if (season() === 'Spring' && (crop.shape === 'leafy' || crop.shape === 'root')) rate *= 1.15;
    return rate;
  }

  function hasNeighbourAura(index, aura) {
    return neighboursOf(index).some((n) => {
      const p = state.plots[n];
      return p.cropId && CROP_BY_ID[p.cropId].aura === aura && p.growth >= 0.35;
    });
  }

  function dailyEvap(plot) {
    const crop = CROP_BY_ID[plot.cropId];
    let evap = crop ? crop.water : 15;
    if (season() === 'Summer') evap *= 1.5;
    if (season() === 'Summer' && state.upgrades.vents) evap *= 0.75;
    if (hasNeighbourAura(plot.index, 'shade')) evap *= 0.85;
    if (plot.mulchDays > 0) evap *= 0.5;
    return evap;
  }

  function maybeSpawnPest(plot) {
    if (plot.pest || plot.wilted) return;
    // Bindweed on idle fertile beds.
    if (!plot.cropId) {
      if (plot.fertility > 70 && chance(random, 0.08)) {
        plot.pest = PEST_BINDWEED;
        plot.pestAge = 0;
      }
      return;
    }
    const s = season();
    const crop = CROP_BY_ID[plot.cropId];
    // Aphids in Spring/Summer.
    if ((s === 'Spring' || s === 'Summer') && chance(random, hasNeighbourAura(plot.index, 'repel') ? 0.07 : 0.12)) {
      plot.pest = PEST_APHID;
      plot.pestAge = 0;
      log(`Aphids found on the ${crop.name}!`);
      return;
    }
    // Slugs on rainy days and in Autumn, hungry for strawberries and lettuce.
    if ((state.weather === 'rain' || s === 'Autumn') && (crop.id === 'strawberry' || crop.id === 'lettuce')) {
      if (state.upgrades.rimtape && chance(random, 0.9)) return; // tape blocks 90%
      if (chance(random, 0.1)) {
        plot.pest = PEST_SLUG;
        plot.pestAge = 0;
        log(`A slug is creeping toward the ${crop.name}!`);
        return;
      }
    }
    // Powdery blight on overwatered delicate crops.
    if (plot.moisture > 90 && (crop.id === 'saffron' || crop.id === 'pumpkin' || crop.id === 'strawberry')) {
      if (chance(random, 0.25)) {
        plot.pest = PEST_BLIGHT;
        plot.pestAge = 0;
        log(`Powdery blight dusts the ${crop.name}.`);
        return;
      }
    }
  }

  function maybeCrow() {
    const s = season();
    if (s !== 'Summer' && s !== 'Autumn') return;
    if (state.upgrades.scarecrow) return;
    const ripe = state.plots.filter((p) => p.cropId && p.growth >= 1 && !p.crow
      && (p.cropId === 'corn' || p.cropId === 'tomato'));
    if (ripe.length === 0) return;
    if (!chance(random, 0.18)) return;
    const target = pick(random, ripe);
    target.crow = { timer: 6 };
    log('A rook is swooping toward the sweetcorn — click it!');
  }

  function maybeHybrid() {
    for (let i = 0; i < 16; i += 1) {
      const a = state.plots[i];
      if (!a.cropId || a.growth < 0.6 || a.hybridSeed) continue;
      for (const n of neighboursOf(i)) {
        const b = state.plots[n];
        if (!b.cropId || b.growth < 0.6) continue;
        const hybridId = hybridFor(a.cropId, b.cropId);
        if (!hybridId) continue;
        if (a.fertility <= 50 || b.fertility <= 50) continue;
        let p = 0.35;
        if (state.upgrades.hive) p += 0.3;
        if (a.kelp || b.kelp) p += 0.25;
        if (chance(random, p)) {
          a.hybridSeed = hybridId;
          log(`Cross-pollination! A ${CROP_BY_ID[hybridId].name} seed glows on bed ${i + 1}.`);
          return;
        }
      }
    }
  }

  function spreadBlight() {
    for (let i = 0; i < 16; i += 1) {
      const p = state.plots[i];
      if (p.pest === PEST_BLIGHT && p.pestAge >= 1 && !state.upgrades.vents) {
        for (const n of neighboursOf(i)) {
          const q = state.plots[n];
          if (q.cropId && !q.pest && chance(random, 0.5)) {
            q.pest = PEST_BLIGHT;
            q.pestAge = 0;
            log('Blight spreads to a neighbouring bed!');
          }
        }
      }
    }
  }

  function applyWeather() {
    if (state.weather === 'rain') {
      for (const p of state.plots) if (!p.locked) p.moisture = Math.min(100, p.moisture + 35);
      state.water = Math.min(waterCap(), state.water + (state.upgrades.cistern ? 8 : 4));
      log('Gentle rain waters every bed (+35% moisture).');
    } else if (state.weather === 'mist') {
      for (const p of state.plots) if (!p.locked) p.moisture = Math.min(100, p.moisture + 20);
      log('Morning mist settles over the terraces.');
    } else if (state.weather === 'sunburst') {
      log('A sunburst day! Fruit sells for +25% today.');
    } else if (state.weather === 'snow') {
      log('Snow drifts past the frosted glass.');
    }
  }

  function checkRank() {
    const rank = rankFor(herbariumCount());
    if (rank > (state.rank ?? 0)) {
      state.rank = rank;
      const grant = RANKS[rank].grant;
      if (grant > 0) {
        state.gold += grant;
        log(`Rank up: ${RANKS[rank].name}! The estate grants +${grant}g.`);
      } else {
        log(`Rank up: ${RANKS[rank].name}!`);
      }
      if (herbariumCount() >= 18) {
        state.victory = true;
        log('The Royal Herbarium is complete! Glasshouse Ribbon Ceremony!');
      }
    }
  }

  /** The dawn tick: weather, growth, moisture, pests, hybrids, demand. */
  function endDay() {
    state.totalDay += 1;
    state.dayProgress = 0;
    const s = season();
    state.weather = state.weatherTomorrow;
    state.weatherTomorrow = rollWeather(s);
    applyWeather();
    rollDemand();

    for (const plot of state.plots) {
      if (plot.locked) continue;
      // Sprinklers water their row at dawn.
      const row = Math.floor(plot.index / 4);
      if (state.upgrades.sprinklers > row) plot.moisture = Math.min(100, plot.moisture + 25);
      if (plot.mulchDays > 0) plot.mulchDays -= 1;
      if (plot.cropId) {
        // Moisture drain, then growth.
        plot.moisture = Math.max(0, plot.moisture - dailyEvap(plot));
        if (plot.moisture <= 0) {
          plot.wiltDays += 1;
          if (plot.wiltDays >= 1) {
            plot.wilted = true;
            log(`The ${CROP_BY_ID[plot.cropId].name} wilted from thirst.`);
          }
        } else {
          plot.wiltDays = 0;
        }
        if (plot.cropId === 'orchid' && (plot.moisture < 40 || plot.moisture > 75)) plot.precisionOk = false;
        if (!plot.wilted) plot.growth = Math.min(1, plot.growth + growthRate(plot));
        if (plot.pest) {
          plot.pestAge += 1;
          if (plot.pest === PEST_SLUG && plot.growth > 0) {
            plot.growth = Math.max(0, plot.growth - 0.25);
            log('A slug ate a whole growth stage!');
            plot.pest = null;
          }
          if (plot.pest === PEST_APHID && plot.pestAge >= 1) {
            // Aphids downgrade quality: mark by clearing kelp bonus.
            plot.kelp = false;
          }
        }
      }
      maybeSpawnPest(plot);
    }
    maybeCrow();
    maybeHybrid();
    spreadBlight();
    checkRank();
  }

  // ---- player actions (all return {ok, msg}) ----

  function plant(index) {
    const plot = state.plots[index];
    if (plot.locked) return buyClearing();
    if (plot.wilted) return { ok: false, msg: 'Clear the wilted stalks with the trowel first.' };
    if (plot.hybridSeed) {
      const id = plot.hybridSeed;
      plot.hybridSeed = null;
      state.seeds[id] = (state.seeds[id] || 0) + 1;
      return { ok: true, msg: `Collected a ${CROP_BY_ID[id].name} seed!` };
    }
    if (plot.cropId) return { ok: false, msg: 'This bed is already planted.' };
    const crop = CROP_BY_ID[state.seedSel];
    if (!crop) return { ok: false, msg: 'Select a seed packet first.' };
    if (!tierUnlocked(crop.tier, herbariumCount(), hasHeater())) {
      return { ok: false, msg: `${crop.name} is still locked — check the Apothecary.` };
    }
    if ((state.seeds[state.seedSel] || 0) <= 0) return { ok: false, msg: `No ${crop.name} seeds left — buy more in the Apothecary.` };
    if (!crop.seasons.includes('All') && !crop.seasons.includes(season()) && season() !== 'Winter') {
      // Out-of-season planting is allowed but slow; warn once via message.
    }
    state.seeds[state.seedSel] -= 1;
    plot.cropId = crop.id;
    plot.growth = 0;
    plot.pest = null;
    plot.pestAge = 0;
    plot.wiltDays = 0;
    plot.wilted = false;
    plot.boneMeal = false;
    plot.kelp = false;
    plot.mulchDays = 0;
    plot.regrowsLeft = crop.regrow ? crop.regrow.times : 0;
    plot.precisionOk = true;
    plot.giant = crop.giant ? chance(random, crop.giant) : false;
    return { ok: true, msg: `Planted ${crop.name}.` };
  }

  function buyClearing() {
    const tier = CLEAR_TIERS.find((t) => t.plots.some((i) => state.plots[i].locked));
    if (!tier) return { ok: false, msg: 'Every terrace is already cleared.' };
    if (state.gold < tier.cost) return { ok: false, msg: `Clearing the briars costs ${tier.cost}g.` };
    state.gold -= tier.cost;
    for (const i of tier.plots) state.plots[i].locked = false;
    return { ok: true, msg: `Briars cleared — ${tier.plots.length} new beds!` };
  }

  function water(index) {
    const plot = state.plots[index];
    if (plot.locked) return { ok: false, msg: 'Briars first — clear this bed.' };
    if (state.water <= 0) return { ok: false, msg: 'The can is empty — click the rain barrel to refill.' };
    if (plot.moisture >= 100) return { ok: false, msg: 'This bed is already soaked.' };
    state.water -= 1;
    plot.moisture = Math.min(100, plot.moisture + WATER_PER_CLICK);
    plot.wiltDays = 0;
    return { ok: true, msg: '' };
  }

  function harvestValue(crop, stars, plot) {
    let value = crop.sell * STAR_MULT[stars];
    if (plot.giant) value *= 2.5;
    if (crop.precision && plot.precisionOk) value *= 1.5;
    if (state.demand.includes(crop.id)) value *= 1.4;
    if (state.weather === 'sunburst' && (crop.shape === 'bush' || crop.shape === 'gourd' || crop.shape === 'tall')) value *= 1.25;
    if (season() === 'Winter' && (crop.id === 'turnip' || crop.id === 'saffron' || crop.tier === 4)) value *= 1.3;
    if (state.upgrades.hive && crop.shape === 'flower') value *= 1.15;
    return Math.round(value);
  }

  function rollStars(plot, shearsBonus) {
    const crop = CROP_BY_ID[plot.cropId];
    let r = random();
    let stars = 1;
    let p3 = 0.12 + (plot.fertility > 70 ? 0.13 : 0) + (shearsBonus ? 0.1 : 0);
    if (hasNeighbourAura(plot.index, 'pollinate')) p3 += 0.15;
    if (crop.id === 'carrot' && plot.fertility > 70) p3 += 0.25;
    if (r < p3) stars = 3;
    else if (r < 0.45) stars = 2;
    if (plot.kelp && stars < 2) stars = 2;
    if (plot.pest === PEST_APHID) stars = Math.min(stars, 2);
    return stars;
  }

  function harvest(index, shearsBonus) {
    const plot = state.plots[index];
    if (!plot.cropId) return { ok: false, msg: 'Nothing to harvest here.' };
    if (plot.growth < 1) return { ok: false, msg: 'Not ripe yet — wait for the shimmer.' };
    if (plot.wilted) return { ok: false, msg: 'Wilted — clear it with the trowel.' };
    const crop = CROP_BY_ID[plot.cropId];
    const stars = rollStars(plot, shearsBonus);
    const value = harvestValue(crop, stars, plot);
    const entry = state.crate[crop.id] || (state.crate[crop.id] = { 1: 0, 2: 0, 3: 0 });
    entry[stars] += 1;
    state.harvests += 1;
    const firstTime = !state.herbarium.includes(crop.id);
    if (firstTime) {
      state.herbarium.push(crop.id);
      log(`New Herbarium specimen: ${crop.name}! (${state.herbarium.length}/18)`);
      checkRank();
    }
    popup(index, `+${value}g ${'\u2605'.repeat(stars)}`, '#D49A2A');
    if (plot.giant) log('A Giant Lantern Gourd! Worth 2.5x!');
    // Regrowing crops stay in the bed; the rest are cleared.
    if (crop.regrow && plot.regrowsLeft > 0) {
      plot.regrowsLeft -= 1;
      plot.growth = 0.5;
      if (crop.id === 'pea' && plot.regrowsLeft === 0) {
        plot.fertility = Math.min(100, plot.fertility + 30);
        log('The pea vines restore +30% fertility.');
      }
    } else {
      plot.cropId = null;
      plot.growth = 0;
      plot.fertility = Math.max(0, plot.fertility - 25);
      plot.boneMeal = false;
      plot.kelp = false;
    }
    return { ok: true, msg: `Harvested ${crop.name} \u2605${stars} — worth ${value}g at market.`, value, stars, cropId: crop.id };
  }

  function clearPest(index) {
    const plot = state.plots[index];
    if (plot.crow) {
      plot.crow = null;
      state.gold += 5;
      popup(index, '+5g bounty', '#D49A2A');
      return { ok: true, msg: 'Rook shooed away! +5g bounty.' };
    }
    if (!plot.pest) return { ok: false, msg: 'No pest on this bed.' };
    const pest = plot.pest;
    plot.pest = null;
    plot.pestAge = 0;
    if (pest === PEST_BINDWEED) {
      state.compost += 1;
      return { ok: true, msg: 'Bindweed snipped — +1 compost.' };
    }
    state.gold += 5;
    popup(index, '+5g bounty', '#D49A2A');
    return { ok: true, msg: `Cleared the ${pest}. +5g conservation bounty.` };
  }

  function clearDead(index) {
    const plot = state.plots[index];
    if (plot.wilted) {
      plot.cropId = null;
      plot.growth = 0;
      plot.wilted = false;
      plot.pest = null;
      return { ok: true, msg: 'Wilted stalks cleared.' };
    }
    if (plot.pest === PEST_BINDWEED) return clearPest(index);
    if (plot.cropId) {
      plot.cropId = null;
      plot.growth = 0;
      plot.boneMeal = false;
      plot.kelp = false;
      return { ok: true, msg: 'Crop dug up.' };
    }
    return { ok: false, msg: 'Nothing to dig up here.' };
  }

  function fertilize(index) {
    const plot = state.plots[index];
    if (plot.locked) return { ok: false, msg: 'Clear the briars first.' };
    const fert = FERTILIZERS.find((f) => f.id === state.fertSel);
    if (!fert) return { ok: false, msg: 'Select a fertilizer first.' };
    if ((state.fert[state.fertSel] || 0) <= 0 && state.fertSel !== 'compost') {
      return { ok: false, msg: `No ${fert.name} left — buy more in the Apothecary.` };
    }
    if (state.fertSel === 'compost') {
      if (state.compost <= 0) return { ok: false, msg: 'No compost in the tumbler.' };
      state.compost -= 1;
      plot.fertility = Math.min(100, plot.fertility + 40);
      return { ok: true, msg: 'Compost worked in — +40% fertility.' };
    }
    state.fert[state.fertSel] -= 1;
    if (fert.effect === 'growth') {
      if (!plot.cropId) return { ok: false, msg: 'Bone meal needs a planted crop.' };
      plot.boneMeal = true;
      return { ok: true, msg: 'Bone meal — +35% growth speed.' };
    }
    if (fert.effect === 'kelp') {
      if (!plot.cropId) return { ok: false, msg: 'Kelp tonic needs a planted crop.' };
      plot.kelp = true;
      return { ok: true, msg: 'Kelp tonic — minimum \u2605\u2605 harvest.' };
    }
    plot.mulchDays = 5;
    return { ok: true, msg: 'Peat mulch — evaporation halved for 5 days.' };
  }

  function extractSeeds(index) {
    const plot = state.plots[index];
    if (!state.upgrades.press) return { ok: false, msg: 'Buy the Heirloom Seed Press first.' };
    if (!plot.cropId || plot.growth < 1) return { ok: false, msg: 'Needs a ripe crop.' };
    state.seeds[plot.cropId] = (state.seeds[plot.cropId] || 0) + 2;
    return { ok: true, msg: `Pressed 2 ${CROP_BY_ID[plot.cropId].name} seeds from the prize crop.` };
  }

  function refillCan() {
    if (state.water >= waterCap()) return { ok: false, msg: 'The can is already full.' };
    state.water = waterCap();
    return { ok: true, msg: `Can refilled — ${waterCap()} charges of rainwater.` };
  }

  function buySeed(id) {
    const crop = CROP_BY_ID[id];
    if (!crop || crop.hybrid) return { ok: false, msg: 'That seed cannot be bought.' };
    if (!tierUnlocked(crop.tier, herbariumCount(), hasHeater())) {
      return { ok: false, msg: `${crop.name} is locked.` };
    }
    if (state.gold < crop.seed) return { ok: false, msg: `Need ${crop.seed}g for ${crop.name} seeds.` };
    state.gold -= crop.seed;
    state.seeds[id] = (state.seeds[id] || 0) + 1;
    return { ok: true, msg: `Bought 1 ${crop.name} seed.` };
  }

  function buyFertilizer(id) {
    const fert = FERTILIZERS.find((f) => f.id === id);
    if (!fert) return { ok: false, msg: 'Unknown amendment.' };
    if (id === 'compost') {
      if (state.gold < 15) return { ok: false, msg: 'Need 15g for compost.' };
      state.gold -= 15;
      state.compost += 1;
      return { ok: true, msg: 'Bought 1 compost.' };
    }
    if (state.gold < fert.cost) return { ok: false, msg: `Need ${fert.cost}g for ${fert.name}.` };
    state.gold -= fert.cost;
    state.fert[id] = (state.fert[id] || 0) + 1;
    return { ok: true, msg: `Bought 1 ${fert.name}.` };
  }

  function buyUpgradeById(id) {
    const defs = {
      cistern: { cost: 85 }, sprinklers: { cost: 140 }, scarecrow: { cost: 120 },
      rimtape: { cost: 110 }, hive: { cost: 180 }, vents: { cost: 195 },
      heater: { cost: 260 }, press: { cost: 75 },
    };
    const def = defs[id];
    if (!def) return { ok: false, msg: 'Unknown upgrade.' };
    if (id === 'sprinklers') {
      if (state.upgrades.sprinklers >= 4) return { ok: false, msg: 'All four sprinkler rows are installed.' };
      if (state.gold < def.cost) return { ok: false, msg: `Need ${def.cost}g for sprinklers.` };
      state.gold -= def.cost;
      state.upgrades.sprinklers += 1;
      return { ok: true, msg: `Brass sprinklers installed on row ${state.upgrades.sprinklers}.` };
    }
    if (state.upgrades[id]) return { ok: false, msg: 'Already installed.' };
    if (id === 'press' && (state.rank ?? 0) < 1) return { ok: false, msg: 'The Seed Press needs Rank 2 (Terrace Gardener).' };
    if (state.gold < def.cost) return { ok: false, msg: `Need ${def.cost}g.` };
    state.gold -= def.cost;
    state.upgrades[id] = true;
    return { ok: true, msg: 'Upgrade installed — watch the garden change!' };
  }

  function sellCrop(id, stars) {
    const entry = state.crate[id];
    if (!entry || (entry[stars] || 0) <= 0) return { ok: false, msg: 'None of that quality in the crate.' };
    const crop = CROP_BY_ID[id];
    let value = crop.sell * STAR_MULT[stars];
    if (state.demand.includes(id)) value *= 1.4;
    if (state.weather === 'sunburst' && (crop.shape === 'bush' || crop.shape === 'gourd' || crop.shape === 'tall')) value *= 1.25;
    if (season() === 'Winter' && (id === 'turnip' || id === 'saffron' || crop.tier === 4)) value *= 1.3;
    value = Math.round(value);
    entry[stars] -= 1;
    state.gold += value;
    state.lifetimeEarned += value;
    return { ok: true, msg: `Sold ${crop.name} \u2605${stars} for ${value}g.`, value };
  }

  function sellAll() {
    let total = 0;
    let count = 0;
    for (const id of Object.keys(state.crate)) {
      for (let s = 1; s <= 3; s += 1) {
        while ((state.crate[id][s] || 0) > 0) {
          const r = sellCrop(id, s);
          if (r.ok) { total += r.value; count += 1; }
        }
      }
    }
    if (count === 0) return { ok: false, msg: 'The harvest crate is empty.' };
    return { ok: true, msg: `Sold ${count} crops for ${total}g!`, value: total };
  }

  function crateCount() {
    let n = 0;
    for (const id of Object.keys(state.crate)) for (let s = 1; s <= 3; s += 1) n += state.crate[id][s] || 0;
    return n;
  }

  function seedCount() {
    let n = 0;
    for (const id of Object.keys(state.seeds)) n += state.seeds[id] || 0;
    return n;
  }

  /** One real second of play: advance the day clock, crow timers, popups. */
  function step(dt) {
    if (state.speed === 0 || !state.started) return;
    const daySeconds = 30 / state.speed;
    state.dayProgress += dt / daySeconds;
    if (state.dayProgress >= 1) endDay();
    for (const plot of state.plots) {
      if (plot.crow) {
        plot.crow.timer -= dt * state.speed;
        if (plot.crow.timer <= 0) {
          const eaten = plot.cropId;
          plot.crow = null;
          if (eaten) {
            plot.cropId = null;
            plot.growth = 0;
            log(`A rook stole the ripe ${CROP_BY_ID[eaten].name}!`);
          }
        }
      }
    }
    for (const p of state.popups) p.age += dt;
    state.popups = state.popups.filter((p) => p.age < 2.2);
    if (state.gold > state.bestGold) state.bestGold = state.gold;
  }

  /** Apply a tool to a plot (or a prop). Returns {ok, msg}. */
  function applyTool(index) {
    const plot = state.plots[index];
    if (plot.crow) return clearPest(index);
    if (state.tool === TOOL_CAN) return water(index);
    if (state.tool === TOOL_SHEARS) {
      if (plot.cropId && plot.growth >= 1 && !plot.wilted) return harvest(index, true);
      return clearDead(index);
    }
    if (state.tool === TOOL_NET) return clearPest(index);
    if (state.tool === TOOL_SCOOP) return fertilize(index);
    if (state.tool === TOOL_PRESS) return extractSeeds(index);
    // Trowel: smart default — harvest ripe crops, else plant.
    if (plot.cropId && plot.growth >= 1 && !plot.wilted) return harvest(index, false);
    if (plot.wilted || (plot.cropId && plot.pest === PEST_BINDWEED)) return clearDead(index);
    return plant(index);
  }

  function serialize() {
    return JSON.stringify({
      seed: state.seed, totalDay: state.totalDay, gold: state.gold, water: state.water,
      compost: state.compost, lifetimeEarned: state.lifetimeEarned, plots: state.plots,
      seeds: state.seeds, crate: state.crate, fert: state.fert, upgrades: state.upgrades,
      herbarium: state.herbarium, demand: state.demand, weather: state.weather,
      weatherTomorrow: state.weatherTomorrow, rank: state.rank, bestGold: state.bestGold,
      harvests: state.harvests, victory: state.victory,
    });
  }

  function load(data) {
    const s = JSON.parse(data);
    state.seed = s.seed;
    state.totalDay = s.totalDay;
    state.gold = s.gold;
    state.water = s.water;
    state.compost = s.compost;
    state.lifetimeEarned = s.lifetimeEarned;
    state.plots = s.plots;
    state.seeds = s.seeds;
    state.crate = s.crate;
    state.fert = s.fert;
    state.upgrades = s.upgrades;
    state.herbarium = s.herbarium;
    state.demand = s.demand;
    state.weather = s.weather;
    state.weatherTomorrow = s.weatherTomorrow;
    state.rank = s.rank;
    state.bestGold = s.bestGold;
    state.harvests = s.harvests;
    state.victory = s.victory;
    state.started = true;
  }

  // First dawn: roll tomorrow's weather and today's demand.
  state.weatherTomorrow = rollWeather(season());
  rollDemand();

  return {
    state, season, dayOfSeason, year, waterCap, herbariumCount, hasHeater,
    log, popup, endDay, step, applyTool, plant, water, harvest, clearPest,
    clearDead, fertilize, extractSeeds, refillCan, buySeed, buyFertilizer,
    buyUpgradeById, sellCrop, sellAll, crateCount, seedCount, serialize, load,
    growthRate, seasonFactor,
  };
}
