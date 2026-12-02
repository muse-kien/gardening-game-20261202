// Briarglass Terraces v2 — the game's rules and state, with no drawing and
// no browser in it. Every roll comes from the seeded PRNG, so two runs from
// the same seed play out identically. step() advances one real second of
// play; endDay() runs the dawn tick. Nothing here touches Date or
// Math.random.
//
// v2 adds: 24 plots on three tiers, deterministic weather (Rain / Drought /
// Frost with a 2-day forecast), the seasonal Pest-Invasion event with
// Ladybug / Neem / Salvia counterplay, the Market Stall economy (Scarce /
// Steady / Glut prices + anti-monoculture feedback + Seasonal Buyer Orders),
// Glass Cloches and Shade Nets, and the 0-100 Garden-Show Ribbon judged at
// the close of every season's Day 7.

import {
  CLEAR_TIERS, CISTERN_CAPACITY, CISTERN_CAPACITY_UPGRADED, DAYS_PER_SEASON,
  INVASION_DAY, PLOT_COUNT, SEASONS, START_COMPOST, START_GOLD,
  START_UNLOCKED, START_WATER, SUPPLIES, WATER_PER_CLICK,
} from './config.js';
import {
  CROP_BY_ID, CROPS, FERTILIZERS, RANKS, STAR_MULT, hybridFor, rankFor,
  tierUnlocked,
} from './crops.js';
import { chance, createRandom, pick } from './random.js';
import { RAIN_WATER, evapMultiplier, growthBlockedByFrost, rollWeather } from './weather.js';
import { consumeOrder, genOrders, orderProgress, rollPrices, unitPrice } from './market.js';
import { computeRibbon } from './ribbon.js';
import {
  hasAuraNeighbour, hasWardNeighbour, invasionCleared, invasionPestFor,
  neighboursOfIndex, spreadInvasion, startInvasion,
} from './invasion.js';

export const TOOL_TROWEL = 'trowel';
export const TOOL_CAN = 'can';
export const TOOL_SHEARS = 'shears';
export const TOOL_NET = 'net';
export const TOOL_SCOOP = 'scoop';
export const TOOL_PRESS = 'press';
export const TOOL_NEEM = 'neem';
export const TOOL_LADYBUG = 'ladybug';
export const TOOL_CLOCHE = 'cloche';

export const PEST_APHID = 'aphid';
export const PEST_SLUG = 'slug';
export const PEST_BLIGHT = 'blight';
export const PEST_BINDWEED = 'bindweed';

export function neighboursOf(index) {
  return neighboursOfIndex(index, PLOT_COUNT);
}

function newPlot(index, locked) {
  return {
    index, locked, cropId: null, growth: 0, moisture: 55, fertility: 60,
    pest: null, pestAge: 0, wiltDays: 0, wilted: false, boneMeal: false,
    kelp: false, mulchDays: 0, regrowsLeft: 0, precisionOk: true,
    hybridSeed: null, crow: null, giant: false,
    // v2 fields
    cloche: false, shadeNet: false, swarm: 0, neemDays: 0, frostbitten: false,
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
    supplies: { ladybug: 1, neem: 2, cloche: 1, shade: 0 },
    upgrades: { cistern: false, sprinklers: 0, scarecrow: false, rimtape: false, hive: false, vents: false, heater: false, press: false },
    herbarium: [],
    demand: [],
    weather: 'sun',
    weatherTomorrow: 'sun',
    market: { prices: {}, soldThisSeason: {}, orders: [] },
    invasion: { active: false, pest: null, season: null, warned: false, cleared: false, plots: [], startedDay: 0 },
    invasionWarn: null, // {pest, tier} shown the day before an invasion
    fx: [], // transient canvas effects: {type:'ladybug'|'neem', plot, age}
    events: [],
    popups: [],
    tool: TOOL_TROWEL,
    seedSel: 'radish',
    fertSel: 'compost',
    drawer: null, // null | 'shop' | 'market' | 'herbarium' | 'report'
    shopTab: 'seeds',
    shopScroll: 0,
    marketTab: 'crate',
    selectedPlot: -1,
    hoverPlot: -1,
    almanacSel: 'radish',
    victory: false,
    rank: 0,
    bestGold: 0,
    bestRibbon: 0,
    harvests: 0,
    started: false,
    showcase: false,
    // season bookkeeping for the Ribbon
    seasonWilts: 0,
    seasonEarned: 0,
    ordersDone: 0,
    pestFree: false,
    report: null, // the last judged season report
  };
  for (let i = 0; i < PLOT_COUNT; i += 1) state.plots.push(newPlot(i, i >= START_UNLOCKED));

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
  function ribbonNow() {
    return computeRibbon(state, {
      season: season(), seasonWilts: state.seasonWilts,
      pestFree: state.pestFree, invasionCleared: state.invasion.cleared,
    });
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
    // Briarflame Poppy aura: neighbours bloom 15% faster.
    if (hasAuraNeighbour(plot.index, state, 'bloom')) rate *= 1.15;
    if (season() === 'Spring' && (crop.shape === 'leafy' || crop.shape === 'root')) rate *= 1.15;
    return rate;
  }

  function dailyEvap(plot) {
    const crop = CROP_BY_ID[plot.cropId];
    let evap = crop ? crop.water : 15;
    evap *= evapMultiplier(state.weather);
    if (crop && crop.droughtTolerant && state.weather === 'drought') evap *= 0.5;
    if (season() === 'Summer') evap *= 1.5;
    if (season() === 'Summer' && state.upgrades.vents) evap *= 0.75;
    if (hasAuraNeighbour(plot.index, state, 'shade')) evap *= 0.85;
    if (plot.shadeNet) evap *= 0.5;
    if (plot.mulchDays > 0) evap *= 0.5;
    return evap;
  }

  function maybeSpawnPest(plot) {
    if (plot.pest || plot.wilted) return;
    if (!plot.cropId) {
      if (plot.fertility > 70 && chance(random, 0.08)) {
        plot.pest = PEST_BINDWEED;
        plot.pestAge = 0;
      }
      return;
    }
    const s = season();
    const crop = CROP_BY_ID[plot.cropId];
    if ((s === 'Spring' || s === 'Summer') && chance(random, hasAuraNeighbour(plot.index, state, 'repel') ? 0.07 : 0.12)) {
      plot.pest = PEST_APHID;
      plot.pestAge = 0;
      log(`Aphids found on the ${crop.name}!`);
      return;
    }
    if ((state.weather === 'rain' || s === 'Autumn') && (crop.id === 'strawberry' || crop.id === 'lettuce')) {
      if (state.upgrades.rimtape && chance(random, 0.9)) return;
      if (chance(random, 0.1)) {
        plot.pest = PEST_SLUG;
        plot.pestAge = 0;
        log(`A slug is creeping toward the ${crop.name}!`);
        return;
      }
    }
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
    for (let i = 0; i < PLOT_COUNT; i += 1) {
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
    for (let i = 0; i < PLOT_COUNT; i += 1) {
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
      for (const p of state.plots) {
        if (!p.locked && !p.cloche) p.moisture = Math.min(100, p.moisture + RAIN_WATER);
      }
      // Rain washes away one mild pest stack.
      const mild = state.plots.find((p) => p.pest === PEST_APHID && p.pestAge === 0);
      if (mild) {
        mild.pest = null;
        log('Rain washes the aphids off a bed.');
      }
      state.water = Math.min(waterCap(), state.water + (state.upgrades.cistern ? 8 : 4));
      log('Gentle rain waters every bed (+45% moisture).');
    } else if (state.weather === 'mist') {
      for (const p of state.plots) if (!p.locked) p.moisture = Math.min(100, p.moisture + 20);
      log('Morning mist settles over the terraces.');
    } else if (state.weather === 'sunburst') {
      log('A sunburst day! Fruit sells for +25% today.');
    } else if (state.weather === 'snow') {
      log('Snow drifts past the frosted glass.');
    } else if (state.weather === 'drought') {
      log('Drought! Evaporation doubles — water early or rig Shade Nets.');
    } else if (state.weather === 'frost') {
      log('Frost! Non-hardy beds pause unless cloches or the heater guard them.');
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
      if (herbariumCount() >= 24) {
        state.victory = true;
        log('The Royal Herbarium is complete! Glasshouse Ribbon Ceremony!');
      }
    }
  }

  /** Judge the season at the close of Day 7: ribbon, prize, report. */
  function judgeSeason(closedSeason) {
    const ribbon = ribbonNow();
    const prize = ribbon.tier.prize;
    state.gold += prize;
    state.lifetimeEarned += prize;
    if (ribbon.total > state.bestRibbon) state.bestRibbon = ribbon.total;
    state.report = {
      season: closedSeason,
      ribbon,
      revenue: state.seasonEarned,
      orders: state.ordersDone,
      prize,
      endingGold: state.gold,
    };
    log(`Season judged: ${ribbon.total}/100 — ${ribbon.tier.short}! Prize +${prize}g.`);
    state.drawer = 'report';
    // Reset the next season's bookkeeping.
    state.seasonWilts = 0;
    state.seasonEarned = 0;
    state.ordersDone = 0;
    state.pestFree = false;
    state.market.soldThisSeason = {};
  }

  /** The dawn tick: weather, invasion, growth, moisture, pests, market. */
  function endDay() {
    const closingSeason = season();
    const closingDay = dayOfSeason();
    state.totalDay += 1;
    state.dayProgress = 0;
    const s = season();
    state.weather = state.weatherTomorrow;
    state.weatherTomorrow = rollWeather(random, s);
    applyWeather();
    rollDemand();
    state.market.prices = rollPrices(random, s, state.market.soldThisSeason, state.market.prices);
    if (s !== closingSeason) {
      state.market.orders = genOrders(random, s);
      log(`New season: ${s}. Three buyer orders pinned at the Market Stall.`);
    }

    // Invasion schedule: warn on Day 3, land on Day 4, spread each dawn.
    if (dayOfSeason() === INVASION_DAY - 1 && !state.invasion.active && state.invasion.season !== s) {
      state.invasionWarn = { pest: invasionPestFor(s), tier: 1 };
      log(`Warning: a ${invasionPestFor(s) === 'aphid' ? 'Aphid Cloud' : invasionPestFor(s) === 'borer' ? 'Glasswing Borer Wave' : 'Conservatory Scale Swarm'} gathers — it lands tomorrow!`);
    }
    if (dayOfSeason() === INVASION_DAY && !state.invasion.active && state.invasion.season !== s) {
      const n = startInvasion(random, state, s);
      state.invasionWarn = null;
      log(`Swarm invasion! ${n} beds under attack — ladybugs, neem, or Salvia wards!`);
    } else if (state.invasion.active) {
      spreadInvasion(random, state, log);
      if (invasionCleared(state)) {
        state.invasion.active = false;
        state.invasion.cleared = true;
        state.invasion.season = s;
        const witheredMature = state.plots.some((p) => p.wilted && p.growth >= 1);
        if (!witheredMature && state.seasonWilts === 0) state.pestFree = true;
        log(state.pestFree
          ? 'Invasion cleared with zero withered blooms — Pest-Free Steward!'
          : 'Invasion cleared. The terraces breathe again.');
      }
    }

    for (const plot of state.plots) {
      if (plot.locked) continue;
      if (plot.neemDays > 0) plot.neemDays -= 1;
      const row = Math.floor(plot.index / 4);
      if (state.upgrades.sprinklers > row) plot.moisture = Math.min(100, plot.moisture + 25);
      if (plot.mulchDays > 0) plot.mulchDays -= 1;
      if (plot.cropId) {
        const crop = CROP_BY_ID[plot.cropId];
        plot.moisture = Math.max(0, plot.moisture - dailyEvap(plot));
        if (plot.moisture <= 0) {
          plot.wiltDays += 1;
          if (plot.wiltDays >= 1 && !plot.wilted) {
            plot.wilted = true;
            state.seasonWilts += 1;
            log(`The ${crop.name} wilted from thirst.`);
          }
        } else {
          plot.wiltDays = 0;
        }
        if (plot.cropId === 'orchid' && (plot.moisture < 40 || plot.moisture > 75)) plot.precisionOk = false;
        // Frost: non-hardy growth pauses and takes Frostbite unless guarded.
        const frostPaused = growthBlockedByFrost(state.weather, crop, plot.cloche, hasHeater());
        if (frostPaused) {
          if (!plot.frostbitten) {
            plot.frostbitten = true;
            log(`Frostbite nips the ${crop.name} — a Cloche would have saved it.`);
          }
        } else if (!plot.wilted) {
          plot.growth = Math.min(1, plot.growth + growthRate(plot));
        }
        if (plot.pest) {
          plot.pestAge += 1;
          if (plot.pest === PEST_SLUG && plot.growth > 0) {
            plot.growth = Math.max(0, plot.growth - 0.25);
            log('A slug ate a whole growth stage!');
            plot.pest = null;
          }
          if (plot.pest === PEST_APHID && plot.pestAge >= 1) {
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
    // Season close: Day 7 just ended.
    if (closingDay === DAYS_PER_SEASON) judgeSeason(closingSeason);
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
    state.seeds[state.seedSel] -= 1;
    plot.cropId = crop.id;
    plot.growth = 0;
    plot.pest = null;
    plot.pestAge = 0;
    plot.wiltDays = 0;
    plot.wilted = false;
    plot.frostbitten = false;
    plot.swarm = 0;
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
    const price = state.market.prices[crop.id];
    if (price) value *= price.mult;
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
    if (hasAuraNeighbour(plot.index, state, 'pollinate')) p3 += 0.15;
    if (crop.frostBloom && state.weather === 'frost') p3 += 0.3;
    if (crop.id === 'carrot' && plot.fertility > 70) p3 += 0.25;
    if (r < p3) stars = 3;
    else if (r < 0.45) stars = 2;
    if (plot.kelp && stars < 2) stars = 2;
    if (plot.pest === PEST_APHID) stars = Math.min(stars, 2);
    if (plot.frostbitten) stars = Math.min(stars, 2);
    // Fragile Moonribbon: unshielded in Drought/Frost, quality collapses.
    if (crop.fragile && (state.weather === 'drought' || state.weather === 'frost') && !plot.cloche) {
      stars = 1;
    }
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
      log(`New Herbarium specimen: ${crop.name}! (${state.herbarium.length}/24)`);
      checkRank();
    }
    popup(index, `+${value}g ${'\u2605'.repeat(stars)}`, '#D49A2A');
    if (plot.giant) log('A Giant Lantern Gourd! Worth 2.5x!');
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
      plot.frostbitten = false;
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
      plot.frostbitten = false;
      plot.pest = null;
      return { ok: true, msg: 'Wilted stalks cleared.' };
    }
    if (plot.pest === PEST_BINDWEED) return clearPest(index);
    if (plot.cropId) {
      plot.cropId = null;
      plot.growth = 0;
      plot.boneMeal = false;
      plot.kelp = false;
      plot.frostbitten = false;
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

  // ---- v2 counterplay tools ----

  function sprayNeem(index) {
    const plot = state.plots[index];
    if (plot.locked) return { ok: false, msg: 'Briars first — clear this bed.' };
    if ((state.supplies.neem || 0) <= 0) return { ok: false, msg: 'No neem spray left — buy a refill at the Market Stall.' };
    if (plot.swarm <= 0 && !plot.pest) return { ok: false, msg: 'Nothing to spray on this bed.' };
    state.supplies.neem -= 1;
    if (plot.swarm > 0) {
      plot.swarm = Math.max(0, plot.swarm - 2);
      plot.neemDays = 2;
      state.fx.push({ type: 'neem', plot: index, age: 0 });
      if (plot.swarm === 0 && invasionCleared(state) && state.invasion.active) {
        state.invasion.active = false;
        state.invasion.cleared = true;
        state.invasion.season = season();
        if (state.seasonWilts === 0) state.pestFree = true;
        log('Invasion cleared — the terraces breathe again.');
      }
      return { ok: true, msg: 'Neem mist knocks the swarm back — 2-day leaf shield.' };
    }
    plot.pest = null;
    plot.pestAge = 0;
    return { ok: true, msg: 'Neem spray clears the pest.' };
  }

  function releaseLadybugs(index) {
    const plot = state.plots[index];
    if (plot.locked) return { ok: false, msg: 'Briars first — clear this bed.' };
    if ((state.supplies.ladybug || 0) <= 0) return { ok: false, msg: 'No Ladybug Jars left — buy one at the Market Stall.' };
    if (plot.swarm <= 0) return { ok: false, msg: 'No swarm on this bed.' };
    state.supplies.ladybug -= 1;
    plot.swarm = 0;
    state.fx.push({ type: 'ladybug', plot: index, age: 0 });
    popup(index, 'Ladybugs to the rescue!', '#C43D3B');
    if (invasionCleared(state) && state.invasion.active) {
      state.invasion.active = false;
      state.invasion.cleared = true;
      state.invasion.season = season();
      if (state.seasonWilts === 0) state.pestFree = true;
      log(state.pestFree
        ? 'Invasion cleared with zero withered blooms — Pest-Free Steward!'
        : 'Invasion cleared. The terraces breathe again.');
    }
    return { ok: true, msg: 'Ladybugs arc across the bed and eat the swarm!' };
  }

  function placeCloche(index) {
    const plot = state.plots[index];
    if (plot.locked) return { ok: false, msg: 'Briars first — clear this bed.' };
    if (plot.cloche) {
      plot.cloche = false;
      state.supplies.cloche = (state.supplies.cloche || 0) + 1;
      return { ok: true, msg: 'Glass Cloche lifted and stored.' };
    }
    if ((state.supplies.cloche || 0) <= 0) return { ok: false, msg: 'No Glass Cloches left — buy one at the Market Stall (40g).' };
    state.supplies.cloche -= 1;
    plot.cloche = true;
    plot.frostbitten = false;
    return { ok: true, msg: 'Glass Cloche set — this bed is frost-proof.' };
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

  function buySupply(id, applyToSelected) {
    const def = SUPPLIES.find((s) => s.id === id);
    if (!def) return { ok: false, msg: 'Unknown supply.' };
    if (state.gold < def.cost) return { ok: false, msg: `Need ${def.cost}g for ${def.name}.` };
    // Cloches and Shade Nets go straight onto the selected bed when possible.
    if (applyToSelected && (id === 'cloche' || id === 'shade')) {
      const idx = state.selectedPlot;
      if (idx >= 0 && !state.plots[idx].locked) {
        const plot = state.plots[idx];
        if (id === 'cloche' && !plot.cloche) {
          state.gold -= def.cost;
          plot.cloche = true;
          plot.frostbitten = false;
          return { ok: true, msg: `Glass Cloche set on bed ${idx + 1} — frost-proof.` };
        }
        if (id === 'shade' && !plot.shadeNet) {
          state.gold -= def.cost;
          plot.shadeNet = true;
          return { ok: true, msg: `Shade Net rigged over bed ${idx + 1}.` };
        }
      }
    }
    state.gold -= def.cost;
    state.supplies[id] = (state.supplies[id] || 0) + 1;
    return { ok: true, msg: `Bought 1 ${def.name}.` };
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
      if (state.upgrades.sprinklers >= 6) return { ok: false, msg: 'All six sprinkler rows are installed.' };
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
    const price = state.market.prices[id];
    if (price) value *= price.mult;
    if (state.weather === 'sunburst' && (crop.shape === 'bush' || crop.shape === 'gourd' || crop.shape === 'tall')) value *= 1.25;
    if (season() === 'Winter' && (id === 'turnip' || id === 'saffron' || crop.tier === 4)) value *= 1.3;
    value = Math.round(value);
    entry[stars] -= 1;
    state.gold += value;
    state.lifetimeEarned += value;
    state.seasonEarned += value;
    state.market.soldThisSeason[id] = (state.market.soldThisSeason[id] || 0) + 1;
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

  function deliverOrder(index) {
    const order = state.market.orders[index];
    if (!order) return { ok: false, msg: 'No such order.' };
    if (order.done) return { ok: false, msg: 'That order is already delivered.' };
    const prog = orderProgress(order, state.crate);
    if (!prog.complete) return { ok: false, msg: `Order needs ${prog.need - prog.have} more bloom(s).` };
    consumeOrder(order, state.crate);
    order.done = true;
    state.gold += order.reward;
    state.lifetimeEarned += order.reward;
    state.seasonEarned += order.reward;
    state.ordersDone += 1;
    if (order.rewardItem) state.supplies[order.rewardItem] = (state.supplies[order.rewardItem] || 0) + 1;
    return { ok: true, msg: `Delivered to ${order.name}! +${order.reward}g${order.rewardItem ? ' + 1 supply' : ''}.` };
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

  /** One real second of play: advance the day clock, crow timers, popups, fx. */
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
    for (const f of state.fx) f.age += dt;
    state.fx = state.fx.filter((f) => f.age < 2.5);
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
    if (state.tool === TOOL_NEEM) return sprayNeem(index);
    if (state.tool === TOOL_LADYBUG) return releaseLadybugs(index);
    if (state.tool === TOOL_CLOCHE) return placeCloche(index);
    // Trowel: smart default — harvest ripe crops, else plant.
    if (plot.cropId && plot.growth >= 1 && !plot.wilted) return harvest(index, false);
    if (plot.wilted || (plot.cropId && plot.pest === PEST_BINDWEED)) return clearDead(index);
    return plant(index);
  }

  function serialize() {
    return JSON.stringify({
      seed: state.seed, totalDay: state.totalDay, gold: state.gold, water: state.water,
      compost: state.compost, lifetimeEarned: state.lifetimeEarned, plots: state.plots,
      seeds: state.seeds, crate: state.crate, fert: state.fert, supplies: state.supplies,
      upgrades: state.upgrades, herbarium: state.herbarium, demand: state.demand,
      weather: state.weather, weatherTomorrow: state.weatherTomorrow,
      market: state.market, invasion: state.invasion, rank: state.rank,
      bestGold: state.bestGold, bestRibbon: state.bestRibbon, harvests: state.harvests,
      victory: state.victory, seasonWilts: state.seasonWilts, seasonEarned: state.seasonEarned,
      ordersDone: state.ordersDone, pestFree: state.pestFree, report: state.report,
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
    state.supplies = s.supplies || { ladybug: 1, neem: 2, cloche: 1, shade: 0 };
    state.upgrades = s.upgrades;
    state.herbarium = s.herbarium;
    state.demand = s.demand;
    state.weather = s.weather;
    state.weatherTomorrow = s.weatherTomorrow;
    state.market = s.market || { prices: {}, soldThisSeason: {}, orders: [] };
    state.invasion = s.invasion || { active: false, pest: null, season: null, warned: false, cleared: false, plots: [], startedDay: 0 };
    state.rank = s.rank;
    state.bestGold = s.bestGold;
    state.bestRibbon = s.bestRibbon || 0;
    state.harvests = s.harvests;
    state.victory = s.victory;
    state.seasonWilts = s.seasonWilts || 0;
    state.seasonEarned = s.seasonEarned || 0;
    state.ordersDone = s.ordersDone || 0;
    state.pestFree = s.pestFree || false;
    state.report = s.report || null;
    state.started = true;
  }

  // First dawn: roll tomorrow's weather, today's demand, prices and orders.
  state.weatherTomorrow = rollWeather(random, season());
  rollDemand();
  state.market.prices = rollPrices(random, season(), state.market.soldThisSeason, null);
  state.market.orders = genOrders(random, season());

  return {
    state, season, dayOfSeason, year, waterCap, herbariumCount, hasHeater,
    log, popup, endDay, step, applyTool, plant, water, harvest, clearPest,
    clearDead, fertilize, extractSeeds, refillCan, buySeed, buyFertilizer,
    buySupply, buyUpgradeById, sellCrop, sellAll, deliverOrder, crateCount,
    seedCount, serialize, load, growthRate, seasonFactor, ribbonNow,
    sprayNeem, releaseLadybugs, placeCloche,
  };
}
