// Briarglass Terraces v2 — the Garden-Show Scoring Ribbon.
// A live 0-100 score across four transparent criteria, judged at the close
// of Day 7 of every season. Pure function of the world state: no randomness.

import { CROP_BY_ID, RARE_IDS } from './crops.js';
import { PLOT_COUNT, RIBBON_TIERS, tierOfPlot } from './config.js';

/**
 * Score the living terrace. `s` is the world state; `opts` carries the
 * season bookkeeping the world tracks (wilts, invasion outcome).
 * Returns { total, density, harmony, rarity, stewardship, tier, bonuses }.
 */
export function computeRibbon(s, opts) {
  const plots = s.plots;
  const blooming = plots.filter((p) => p.cropId && p.growth >= 1);
  const density = Math.round((blooming.length / PLOT_COUNT) * 30);

  const distinct = new Set(blooming.map((p) => p.cropId)).size;
  const tiersWithBloom = new Set(blooming.map((p) => tierOfPlot(p.index))).size;
  const harmony = Math.round((distinct / PLOT_COUNT) * 15) + (tiersWithBloom >= 3 ? 10 : tiersWithBloom * 3);

  const rareBlooms = blooming.filter((p) => RARE_IDS.includes(p.cropId)).length;
  const wilted = plots.filter((p) => p.wilted || p.frostbitten).length;
  const peakSeason = blooming.filter((p) => {
    const c = CROP_BY_ID[p.cropId];
    return c.seasons.includes('All') || c.seasons.includes(opts.season);
  }).length;
  const rarity = Math.min(15, rareBlooms * 2) + (wilted === 0 ? 5 : 0) + Math.min(5, peakSeason);

  let stewardship = 0;
  if ((opts.seasonWilts || 0) === 0) stewardship += 10;
  if (opts.pestFree) stewardship += 10;
  else if (opts.invasionCleared) stewardship += 5;

  const total = Math.max(0, Math.min(100, density + harmony + rarity + stewardship));
  const tier = RIBBON_TIERS.find((t) => total >= t.min) || RIBBON_TIERS[RIBBON_TIERS.length - 1];
  const bonuses = [];
  if (opts.pestFree) bonuses.push('Pest-Free Steward +15');
  if (blooming.some((p) => p.cropId === 'hellebore' && p.growth >= 1)) bonuses.push('Frostveil Master +8');
  return { total, density, harmony, rarity, stewardship, tier, bonuses };
}

export function ribbonTierFor(total) {
  return RIBBON_TIERS.find((t) => total >= t.min) || RIBBON_TIERS[RIBBON_TIERS.length - 1];
}
