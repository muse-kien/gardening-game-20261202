// Mouse and keyboard input for Briarglass Terraces. Clicks and drags paint
// tools across beds; number keys pick tools; B/M/H open the drawers.
// Every click resolves against the renderer's hit regions, so the input and
// the picture can never disagree about what was clicked.
import { FIELD } from './config.js';
import { CROP_BY_ID, FERTILIZERS } from './crops.js';
import { hitRegions } from './render.js';

const TOOL_KEYS = { Digit1: 'trowel', Digit2: 'can', Digit3: 'shears', Digit4: 'net', Digit5: 'scoop', Digit6: 'press' };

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
      const r = world.refillCan();
      toast(r.msg);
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
    if (id === 'shopscroll:up') {
      s.shopScroll = Math.max(0, (s.shopScroll || 0) - 1);
      return;
    }
    if (id === 'shopscroll:down') {
      s.shopScroll = Math.min(7, (s.shopScroll || 0) + 1);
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
    if (id === 'title:begin') {
      hooks.begin();
      return;
    }
    if (id === 'title:showcase') {
      hooks.showcase();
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
      if (index !== lastPainted && (s.tool === 'can' || s.tool === 'scoop' || s.tool === 'shears' || s.tool === 'net')) {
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
    if (TOOL_KEYS[event.code]) {
      s.tool = TOOL_KEYS[event.code];
      return;
    }
    if (event.code === 'KeyB') s.drawer = s.drawer === 'shop' ? null : 'shop';
    else if (event.code === 'KeyM') s.drawer = s.drawer === 'market' ? null : 'market';
    else if (event.code === 'KeyH') s.drawer = s.drawer === 'herbarium' ? null : 'herbarium';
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

// ---- the Showcase Demo Garden: a handcrafted, lively mid-summer estate ----
export function loadShowcase(world) {
  const s = world.state;
  const plant = (index, cropId, growth, moisture, fertility) => {
    const p = s.plots[index];
    p.locked = false;
    p.cropId = cropId;
    p.growth = growth;
    p.moisture = moisture;
    p.fertility = fertility;
    const crop = CROP_BY_ID[cropId];
    p.regrowsLeft = crop.regrow ? crop.regrow.times : 0;
    p.giant = cropId === 'pumpkin';
  };
  for (const p of s.plots) p.locked = false;
  s.totalDay = 12; // Summer, Day 5 of 7
  s.dayProgress = 0.4;
  s.gold = 1240;
  s.water = 21;
  s.compost = 6;
  s.seeds = { radish: 4, lettuce: 3, pea: 2, daisy: 3, carrot: 2, tomato: 3, lavender: 2, corn: 2, strawberry: 2, pumpkin: 1, turnip: 1, saffron: 1, 'rose-radish': 1 };
  s.upgrades = { cistern: true, sprinklers: 2, scarecrow: true, rimtape: true, hive: true, vents: false, heater: false, press: true };
  s.weather = 'sun';
  s.weatherTomorrow = 'rain';
  s.demand = ['tomato', 'lavender'];
  plant(0, 'lavender', 0.85, 70, 80);
  plant(1, 'tomato', 1, 65, 75);
  plant(2, 'rose-radish', 0.9, 72, 82);
  plant(3, 'daisy', 1, 68, 70);
  plant(4, 'corn', 0.8, 60, 70);
  plant(5, 'corn', 0.75, 58, 65);
  plant(6, 'strawberry', 1, 70, 85);
  plant(7, 'carrot', 0.9, 66, 78);
  plant(8, 'pumpkin', 0.7, 62, 72);
  plant(9, 'strawberry', 0.6, 64, 68);
  plant(10, 'lettuce', 1, 74, 80);
  plant(11, 'pea', 0.85, 70, 75);
  plant(12, 'orchid', 0.8, 55, 85);
  plant(13, 'pumpkin', 1, 60, 70);
  plant(14, 'radish', 1, 70, 65);
  plant(15, 'tomato', 0.65, 62, 70);
  s.plots[0].pest = 'aphid';
  s.plots[4].crow = { timer: 5 };
  s.plots[1].hybridSeed = 'sun-lavender';
  s.herbarium = ['radish', 'lettuce', 'pea', 'daisy', 'carrot', 'tomato', 'lavender', 'corn', 'strawberry', 'pumpkin', 'turnip', 'saffron', 'rose-radish'];
  s.rank = 3;
  s.crate = { tomato: { 1: 2, 2: 1, 3: 1 }, lavender: { 1: 0, 2: 2, 3: 0 }, radish: { 1: 3, 2: 0, 3: 0 } };
  s.fert = { compost: 3, bonemeal: 2, kelp: 1, mulch: 2 };
  s.showcase = true;
  s.started = true;
  s.speed = 0;
  s.hoverPlot = 12;
  s.selectedPlot = -1;
  world.log('Showcase Demo Garden — every system is live. Click a bed to tend it!');
}
