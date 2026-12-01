// The screenshot scenes behind ?shot=cover|herbarium|winter|start. Each one
// stages the real game state (never a mock render), paints it twice and sets
// window.__shotReady, so the same seed always gives the same frame.
import { CROP_BY_ID } from './crops.js';
import { loadShowcase } from './input.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function stageWinter(world) {
  const s = world.state;
  s.totalDay = 22; // Winter, Day 1 of 7
  s.dayProgress = 0.3;
  s.weather = 'snow';
  s.weatherTomorrow = 'sun';
  s.upgrades.heater = true;
  s.upgrades.vents = true;
  const plant = (index, cropId, growth) => {
    const p = s.plots[index];
    p.cropId = cropId;
    p.growth = growth;
    p.pest = null;
    p.crow = null;
    p.moisture = 60;
    p.fertility = 80;
    const crop = CROP_BY_ID[cropId];
    p.regrowsLeft = crop.regrow ? crop.regrow.times : 0;
  };
  plant(12, 'orchid', 0.85);
  plant(13, 'orchid', 0.7);
  plant(14, 'turnip', 1);
  plant(15, 'saffron', 0.9);
  plant(8, 'turnip', 0.6);
  plant(9, 'saffron', 0.75);
  s.drawer = 'shop';
  s.shopTab = 'upgrades';
  s.hoverPlot = 12;
  world.log('Winter Frostglass — the heater glows and the orchids hold their light.');
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any name other than the three staged scenes is the title screen.
 */
export function stageShot(name, world) {
  const s = world.state;
  if (name === 'cover') {
    loadShowcase(world);
    s.drawer = null;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'herbarium') {
    loadShowcase(world);
    s.drawer = 'herbarium';
    s.hoverPlot = -1;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'winter') {
    loadShowcase(world);
    stageWinter(world);
    return { screen: SCREEN_PLAY };
  }
  world.step(0);
  return { screen: SCREEN_TITLE };
}
