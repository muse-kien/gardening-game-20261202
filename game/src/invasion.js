// Briarglass Terraces v2 — the seasonal Pest-Invasion event.
// One deterministic mid-season swarm per season (Day 4, warned on Day 3).
// The swarm settles on 3-5 plots with 3 pips each and spreads to an adjacent
// plot each dawn if ignored. Counterplay: Ladybug Jar (clears a plot),
// Botanical Neem Spray (knocks off 2 pips, 2-day leaf shield), and the
// Velvet Night-Salvia companion ward (absorbs the first spread tick on
// orthogonal neighbours). All rolls come from the seeded stream.

import { INVASION_DAY, INVASION_LABEL, INVASION_PEST, SWARM_PIPS } from './config.js';
import { CROP_BY_ID } from './crops.js';
import { chance, pick } from './random.js';

export { INVASION_DAY, INVASION_LABEL, INVASION_PEST, SWARM_PIPS };

/** The pest for a season. */
export function invasionPestFor(season) {
  return INVASION_PEST[season] || 'aphid';
}

/** Start the invasion: pick 3-5 planted (or empty) plots on one tier. */
export function startInvasion(random, state, season) {
  const pest = invasionPestFor(season);
  const candidates = state.plots.filter((p) => !p.locked && p.swarm === 0 && p.neemDays <= 0);
  const count = 3 + Math.floor(random() * 3); // 3..5
  const chosen = [];
  const pool = [...candidates];
  while (chosen.length < count && pool.length > 0) {
    const idx = Math.floor(random() * pool.length);
    chosen.push(pool.splice(idx, 1)[0]);
  }
  for (const p of chosen) p.swarm = SWARM_PIPS;
  state.invasion = {
    active: true, pest, season, warned: false, cleared: false,
    plots: chosen.map((p) => p.index), startedDay: state.totalDay,
  };
  return chosen.length;
}

/** One dawn of spread: each swarmed plot may infest one neighbour. */
export function spreadInvasion(random, state, log) {
  if (!state.invasion.active) return 0;
  let spread = 0;
  const swarmed = state.plots.filter((p) => p.swarm > 0);
  for (const p of swarmed) {
    if (!chance(random, 0.5)) continue;
    const neighbours = neighboursOfIndex(p.index, state.plots.length);
    const open = neighbours
      .map((i) => state.plots[i])
      .filter((q) => q && !q.locked && q.swarm === 0 && q.neemDays <= 0);
    if (open.length === 0) continue;
    const target = pick(random, open);
    // Salvia ward: a Night-Salvia neighbour absorbs the first spread tick.
    if (hasWardNeighbour(target.index, state)) {
      if (log) log('A Night-Salvia ward deflects the spreading swarm!');
      continue;
    }
    target.swarm = SWARM_PIPS;
    spread += 1;
    if (log) log(`The ${INVASION_LABEL[state.invasion.pest]} spreads to bed ${target.index + 1}!`);
  }
  return spread;
}

/** Orthogonal neighbours of a plot index on the 4-wide grid. */
export function neighboursOfIndex(index, plotCount) {
  const cols = 4;
  const rows = Math.ceil(plotCount / cols);
  const row = Math.floor(index / cols);
  const col = index % cols;
  const out = [];
  const deltas = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of deltas) {
    const r = row + dr;
    const c = col + dc;
    if (r >= 0 && r < rows && c >= 0 && c < cols) out.push(r * cols + c);
  }
  return out;
}

/** True when an orthogonal neighbour is a grown Night-Salvia (ward aura). */
export function hasWardNeighbour(index, state) {
  return neighboursOfIndex(index, state.plots.length).some((n) => {
    const p = state.plots[n];
    return p.cropId === 'salvia' && p.growth >= 0.35;
  });
}

/** True when an orthogonal neighbour carries the named aura (grown). */
export function hasAuraNeighbour(index, state, aura) {
  return neighboursOfIndex(index, state.plots.length).some((n) => {
    const p = state.plots[n];
    return p.cropId && CROP_BY_ID[p.cropId].aura === aura && p.growth >= 0.35;
  });
}

/** Is the invasion fully cleared (no swarm pips left anywhere)? */
export function invasionCleared(state) {
  return state.plots.every((p) => p.swarm === 0);
}
