// Mouse and keyboard input for Briarglass Terraces v2. Clicks and drags paint
// tools across beds; number keys pick tools (1-9); B/M/H/R open the drawers.
// Every click resolves against the renderer's hit regions, so the input and
// the picture can never disagree about what was clicked.
// Shift+1 / Shift+2 / Shift+3 load the deterministic demo states (showcase /
// frost / market); the Market Stall awning and the Ribbon Meter are clickable.
import { FIELD } from './config.js';
import { CROP_BY_ID, FERTILIZERS } from './crops.js';
import { seedFromString } from './random.js';
import { hitRegions } from './render.js';

const TOOL_KEYS = {
  Digit1: 'trowel', Digit2: 'can', Digit3: 'shears', Digit4: 'net',
  Digit5: 'scoop', Digit6: 'press', Digit7: 'neem', Digit8: 'ladybug',
  Digit9: 'cloche',
};

export function createInput(canvas, world, hooks) {
  const s = world.state;
  let lastPainted = -1;
  let painting = false;

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  function regionAt(x, y) {
    const regions = hitRegions(world);
    for (let i = regions.length - 1; i >= 0; i -= 1) {
      const r = regions[i];
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r.id;
    }
    return null;
  }

  function toast(message) {
    s.toast = message;
    s.toastAge = 0;
  }

  function applyToPlot(index, silent) {
    const result = world.applyTool(index);
    if (result.msg && !silent) toast(result.msg);
    return result;
  }

  function click(id, x, y) {
    if (!id) {
      s.selectedPlot = -1;
      return;
    }
    if (id.startsWith('plot:')) {
      const index = Number(id.slice(5));
      s.selectedPlot = index;
      if (s.drawer) return; // drawer open: plots are for looking only
      applyToPlot(index, false);
      lastPainted = index;
      return;
    }
    if (id === 'barrel') {
      toast(world.refillCan().msg);
      return;
    }
    if (id === 'stall') {
      s.drawer = s.drawer === 'market' ? null : 'market';
      s.marketTab = 'orders';
      return;
    }
    if (id === 'ribbon') {
      s.drawer = s.drawer === 'report' ? null : 'report';
      return;
    }
    if (id.startsWith('speed:')) {
      s.speed = Number(id.slice(6));
      return;
    }
    if (id === 'endday') {
      world.endDay();
      toast(`Dawn of ${world.season()} Day ${world.dayOfSeason()}.`);
      return;
    }
    if (id.startsWith('tool:')) {
      s.tool = id.slice(5);
      return;
    }
    if (id.startsWith('seed:')) {
      s.seedSel = id.slice(5);
      return;
    }
    if (id === 'fertcycle') {
      const i = FERTILIZERS.findIndex((f) => f.id === s.fertSel);
      s.fertSel = FERTILIZERS[(i + 1) % FERTILIZERS.length].id;
      return;
    }
    if (id === 'insp:harvest') {
      if (s.selectedPlot >= 0) toast(world.harvest(s.selectedPlot, true).msg);
      else if (s.hoverPlot >= 0) toast(world.harvest(s.hoverPlot, true).msg);
      return;
    }
    if (id === 'insp:cloche') {
      const idx = s.selectedPlot >= 0 ? s.selectedPlot : s.hoverPlot;
      if (idx >= 0) toast(world.placeCloche(idx).msg);
      return;
    }
    if (id === 'insp:uproot') {
      const idx = s.selectedPlot >= 0 ? s.selectedPlot : s.hoverPlot;
      if (idx >= 0) toast(world.clearDead(idx).msg);
      return;
    }
    if (id.startsWith('drawer:')) {
      const which = id.slice(7);
      if (which === 'close') {
        s.drawer = null;
        return;
      }
      s.drawer = s.drawer === which ? null : which;
      return;
    }
    if (id.startsWith('shoptab:')) {
      s.shopTab = id.slice(8);
      s.shopScroll = 0;
      return;
    }
    if (id.startsWith('markettab:')) {
      s.marketTab = id.slice(10);
      return;
    }
    if (id === 'shopscroll:up') {
      s.shopScroll = Math.max(0, (s.shopScroll || 0) - 1);
      return;
    }
    if (id === 'shopscroll:down') {
      s.shopScroll = Math.min(16, (s.shopScroll || 0) + 1);
      return;
    }
    if (id.startsWith('buyseed:')) {
      toast(world.buySeed(id.slice(8)).msg);
      return;
    }
    if (id.startsWith('buyfert:')) {
      toast(world.buyFertilizer(id.slice(8)).msg);
      return;
    }
    if (id.startsWith('buysupply:')) {
      toast(world.buySupply(id.slice(10), true).msg);
      return;
    }
    if (id.startsWith('buyup:')) {
      toast(world.buyUpgradeById(id.slice(6)).msg);
      return;
    }
    if (id.startsWith('sell:')) {
      const [, cropId, stars] = id.split(':');
      toast(world.sellCrop(cropId, Number(stars)).msg);
      return;
    }
    if (id === 'sellall') {
      toast(world.sellAll().msg);
      return;
    }
    if (id.startsWith('deliver:')) {
      toast(world.deliverOrder(Number(id.slice(8))).msg);
      return;
    }
    if (id.startsWith('almanac:')) {
      s.almanacSel = id.slice(8);
      return;
    }
    if (id === 'report:next') {
      s.drawer = null;
      toast('On to the next season — coins, upgrades and cloches carry over.');
      return;
    }
    if (id === 'report:postcard') {
      try {
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = 'briarglass-terraces-postcard.png';
        a.click();
        toast('Terrace postcard saved as a PNG.');
      } catch {
        toast('Postcard download is not available in this browser.');
      }
      return;
    }
    if (id === 'title:begin') {
      hooks.begin();
      return;
    }
    if (id === 'title:showcase') {
      hooks.showcase();
      return;
    }
    if (id === 'title:challenge') {
      hooks.challenge();
      return;
    }
    if (id === 'title:continue') {
      hooks.continueGame();
      return;
    }
    if (id === 'victory:ok') {
      s.victory = false;
      return;
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(event);
    const id = regionAt(p.x, p.y);
    painting = true;
    click(id, p.x, p.y);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event);
    const id = regionAt(p.x, p.y);
    s.hoverPlot = id && id.startsWith('plot:') ? Number(id.slice(5)) : -1;
    if (painting && id && id.startsWith('plot:')) {
      const index = Number(id.slice(5));
      if (index !== lastPainted && (s.tool === 'can' || s.tool === 'scoop' || s.tool === 'shears' || s.tool === 'net' || s.tool === 'neem')) {
        lastPainted = index;
        applyToPlot(index, true);
      }
    }
  });
  window.addEventListener('pointerup', () => {
    painting = false;
    lastPainted = -1;
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    s.tool = 'trowel';
    s.drawer = null;
    s.selectedPlot = -1;
  });

  window.addEventListener('keydown', (event) => {
    if (event.shiftKey && event.code === 'Digit1') { hooks.demo('showcase'); return; }
    if (event.shiftKey && event.code === 'Digit2') { hooks.demo('frost'); return; }
    if (event.shiftKey && event.code === 'Digit3') { hooks.demo('market'); return; }
    if (TOOL_KEYS[event.code]) {
      s.tool = TOOL_KEYS[event.code];
      return;
    }
    if (event.code === 'KeyB') s.drawer = s.drawer === 'shop' ? null : 'shop';
    else if (event.code === 'KeyM') s.drawer = s.drawer === 'market' ? null : 'market';
    else if (event.code === 'KeyH') s.drawer = s.drawer === 'herbarium' ? null : 'herbarium';
    else if (event.code === 'KeyR') s.drawer = s.drawer === 'report' ? null : 'report';
    else if (event.code === 'KeyP') s.hideHud = !s.hideHud;
    else if (event.code === 'Space') {
      s.speed = s.speed === 0 ? 1 : 0;
      event.preventDefault();
    } else if (event.code === 'Escape') {
      s.drawer = null;
      s.selectedPlot = -1;
    } else if (event.code === 'Enter' && hooks.screen() === 'title') {
      hooks.begin();
    }
  });

  return { toast };
}

// ---- shared planting helper for the staged demo gardens ----
function stagePlant(world, index, cropId, growth, moisture, fertility, extra) {
  const s = world.state;
  const p = s.plots[index];
  p.locked = false;
  p.cropId = cropId;
  p.growth = growth;
  p.moisture = moisture;
  p.fertility = fertility;
  const crop = CROP_BY_ID[cropId];
  p.regrowsLeft = crop.regrow ? crop.regrow.times : 0;
  p.giant = cropId === 'pumpkin';
  if (extra) Object.assign(p, extra);
}

// ---- the v2 Showcase Demo Garden: a lush near-full terrace, Day 6 ----
export function loadShowcase(world) {
  const s = world.state;
  for (const p of s.plots) p.locked = false;
  s.totalDay = 13; // Summer, Day 6 of 7
  s.dayProgress = 0.4;
  s.gold = 412;
  s.water = 21;
  s.compost = 6;
  s.seeds = { radish: 4, lettuce: 3, pea: 2, daisy: 3, carrot: 2, tomato: 3, lavender: 2, corn: 2, strawberry: 2, pumpkin: 1, turnip: 1, saffron: 1, delphinium: 2, dahlia: 2, hellebore: 1, moonribbon: 1, poppy: 2, salvia: 2, 'rose-radish': 1 };
  s.supplies = { ladybug: 2, neem: 2, cloche: 2, shade: 1 };
  s.upgrades = { cistern: true, sprinklers: 2, scarecrow: true, rimtape: true, hive: true, vents: false, heater: false, press: true };
  s.weather = 'rain';
  s.weatherTomorrow = 'sun';
  s.demand = ['tomato', 'lavender'];
  s.market.prices = {
    moonribbon: { demand: 'Scarce', mult: 1.4, trend: 'up' },
    delphinium: { demand: 'Steady', mult: 1.0, trend: 'flat' },
    tomato: { demand: 'Scarce', mult: 1.4, trend: 'up' },
    lavender: { demand: 'Steady', mult: 1.0, trend: 'flat' },
  };
  s.market.orders = [
    { season: 'Summer', name: 'Royal Tea Conservatory', items: [{ crop: 'moonribbon', n: 2 }, { crop: 'delphinium', n: 1 }], reward: 190, rewardItem: 'cloche', done: false },
    { season: 'Summer', name: 'Midsummer Gala Florist', items: [{ crop: 'lavender', n: 3 }, { crop: 'salvia', n: 2 }], reward: 210, rewardItem: 'ladybug', done: false },
    { season: 'Summer', name: 'Market Day Jam Stall', items: [{ crop: 'strawberry', n: 3 }, { crop: 'corn', n: 2 }], reward: 150, rewardItem: null, done: false },
  ];
  // Top tier: towering cobalt delphiniums framing the arch.
  stagePlant(world, 0, 'delphinium', 1, 72, 85);
  stagePlant(world, 1, 'delphinium', 1, 70, 82);
  stagePlant(world, 2, 'lavender', 1, 70, 80);
  stagePlant(world, 3, 'delphinium', 1, 68, 80);
  stagePlant(world, 4, 'tomato', 1, 65, 75);
  stagePlant(world, 5, 'delphinium', 1, 72, 84);
  stagePlant(world, 6, 'dahlia', 1, 66, 78);
  stagePlant(world, 7, 'poppy', 1, 70, 80);
  // Mid tier: dahlias, poppies, moonribbon orchids under glass cloches.
  stagePlant(world, 8, 'dahlia', 1, 64, 76);
  stagePlant(world, 9, 'moonribbon', 1, 68, 88, { cloche: true });
  stagePlant(world, 10, 'poppy', 1, 70, 80);
  stagePlant(world, 11, 'strawberry', 1, 70, 85);
  stagePlant(world, 12, 'moonribbon', 1, 66, 86, { cloche: true });
  stagePlant(world, 13, 'dahlia', 1, 62, 72);
  stagePlant(world, 14, 'corn', 0.8, 60, 70);
  stagePlant(world, 15, 'salvia', 1, 68, 78);
  // Border tier: salvias, classics, sprouts and buds for readable growth.
  stagePlant(world, 16, 'salvia', 1, 70, 80);
  stagePlant(world, 17, 'lettuce', 1, 74, 80);
  stagePlant(world, 18, 'pea', 1, 70, 75);
  stagePlant(world, 19, 'orchid', 1, 55, 85);
  stagePlant(world, 20, 'pumpkin', 1, 60, 70);
  stagePlant(world, 21, 'radish', 0.35, 70, 65);
  // Plots 22-23: mid-stage sprouts so growth progression reads in one frame.
  stagePlant(world, 22, 'carrot', 0.5, 66, 78);
  stagePlant(world, 23, 'tomato', 0.2, 62, 70);
  // The seasonal invasion was cleared pest-free (Pest-Free Steward earned);
  // one straggler swarm pip remains on the far-left edge, mid-intercept by
  // ladybugs — the cover frame's proof of live counterplay.
  s.plots[0].swarm = 1;
  s.invasion = { active: false, pest: 'aphid', season: 'Summer', warned: false, cleared: true, plots: [0], startedDay: 13 };
  s.pestFree = true;
  s.fx = [{ type: 'ladybug', plot: 0, age: 0.6 }];
  s.plots[1].hybridSeed = 'sun-lavender';
  s.plots[4].crow = null;
  s.herbarium = ['radish', 'lettuce', 'pea', 'daisy', 'carrot', 'tomato', 'lavender', 'corn', 'strawberry', 'pumpkin', 'turnip', 'saffron', 'delphinium', 'dahlia', 'poppy', 'salvia', 'moonribbon', 'hellebore'];
  s.rank = 4;
  s.crate = { tomato: { 1: 2, 2: 1, 3: 1 }, lavender: { 1: 0, 2: 2, 3: 0 }, moonribbon: { 1: 0, 2: 1, 3: 0 }, radish: { 1: 3, 2: 0, 3: 0 } };
  s.fert = { compost: 3, bonemeal: 2, kelp: 1, mulch: 2 };
  s.seasonWilts = 0;
  s.pestFree = true; // invasion cleared with zero withered blooms (see above)
  s.showcase = true;
  s.started = true;
  s.speed = 0;
  s.hoverPlot = -1;
  s.selectedPlot = 9; // the Moonribbon Orchid under glass
  world.log('Showcase Demo Garden — every system is live. Click a bed to tend it!');
}

/** Winter Frost demo: rime-rimmed soil, sparkling hellebores, 3 cloches. */
export function loadFrost(world) {
  loadShowcase(world);
  const s = world.state;
  s.totalDay = 22; // Winter, Day 1 of 7
  s.weather = 'frost';
  s.weatherTomorrow = 'snow';
  s.gold = 388;
  s.upgrades.heater = true;
  s.upgrades.vents = true;
  const plant = (index, cropId, growth, extra) => {
    stagePlant(world, index, cropId, growth, 60, 80, extra);
  };
  plant(0, 'hellebore', 1);
  plant(1, 'hellebore', 0.9);
  plant(2, 'turnip', 1);
  plant(3, 'saffron', 0.9);
  plant(4, 'hellebore', 1);
  plant(5, 'orchid', 0.8, { cloche: true });
  plant(8, 'turnip', 0.6);
  plant(9, 'moonribbon', 0.85, { cloche: true });
  plant(12, 'frost-orchid', 0.8, { cloche: true });
  plant(13, 'saffron', 0.75);
  plant(16, 'turnip', 0.5);
  plant(20, 'hellebore', 0.7);
  s.plots[0].swarm = 0;
  s.invasion = { active: false, pest: null, season: null, warned: false, cleared: false, plots: [], startedDay: 0 };
  s.fx = [];
  s.selectedPlot = 9;
  s.drawer = null;
  world.log('Winter Frostglass — the heater glows and the hellebores sparkle.');
}

/** Market demo: the stall open over the blooming terrace, orders ready. */
export function loadMarket(world) {
  loadShowcase(world);
  const s = world.state;
  s.drawer = 'market';
  s.marketTab = 'orders';
  s.selectedPlot = -1;
  world.log('Conservatory Market Stall — Scarce prices and orders ready to deliver.');
}

/** Season Report demo: a judged Royal Blue season with its postcard. */
export function loadReport(world) {
  loadShowcase(world);
  const s = world.state;
  const ribbon = world.ribbonNow();
  s.report = {
    season: 'Summer',
    ribbon,
    revenue: 486,
    orders: 2,
    prize: ribbon.tier.prize,
    endingGold: s.gold + ribbon.tier.prize,
  };
  s.drawer = 'report';
  s.selectedPlot = -1;
  world.log('Glasshouse Show judged — see the Season Report.');
}

/** Seeded Challenge: a fixed challenge seed, fresh estate, Day 1 Spring.
 * Implemented in main.js as a page reload with ?seed=<hash> so the seeded
 * stream is genuinely rebuilt from the challenge seed. */
export function challengeSeed() {
  return seedFromString('BT-2026-SPR');
}
