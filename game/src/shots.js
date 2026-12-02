// The screenshot scenes behind ?shot=cover|herbarium|winter|market|report|
// start. Each one stages the real game state (never a mock render), paints
// it twice and sets window.__shotReady, so the same seed always gives the
// same frame.
import { loadFrost, loadMarket, loadReport, loadShowcase } from './input.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function stageWinter(world) {
  const s = world.state;
  loadFrost(world);
  s.drawer = 'shop';
  s.shopTab = 'upgrades';
  s.hoverPlot = 12;
  world.log('Winter Frostglass — the heater glows and the orchids hold their light.');
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any name other than the staged scenes is the title screen.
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
    s.selectedPlot = -1;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'winter' || name === 'frost') {
    stageWinter(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'market') {
    loadMarket(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'report') {
    loadReport(world);
    return { screen: SCREEN_PLAY };
  }
  world.step(0);
  return { screen: SCREEN_TITLE };
}
