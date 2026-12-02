// The 24 botanical species of Briarglass Terraces v2: the 14 core crops in
// 4 tiers plus 4 cross-pollination hybrids from v1, and 6 new "Conservatory
// Rare" species (tier 2-4) with their own procedural painters.
// `shape` is the silhouette the renderer uses so every species is
// recognisable at a glance. `aura` is a companion effect on orthogonal
// neighbours once the plant reaches the Foliage stage (growth >= 0.35).

export const CROPS = [
  // Tier 1 — Cottage Staples (available day 1)
  { id: 'radish', name: 'Crimson Radish', latin: 'Raphanus rubra', tier: 1, seed: 8, grow: 1.5, seasons: ['Spring', 'Autumn'], water: 20, sell: 18, shape: 'root', leaf: '#4E8C4F', fruit: '#C84638', flower: '#E88AA0', note: 'Fast early-game cash loop.' },
  { id: 'lettuce', name: 'Butterhead Lettuce', latin: 'Lactuca mollis', tier: 1, seed: 12, grow: 2.0, seasons: ['Spring', 'Autumn'], water: 30, sell: 28, shape: 'leafy', leaf: '#7FB069', fruit: '#A8D5A2', flower: '#F7F1E3', note: 'Shade aura: neighbours lose 15% less moisture.', aura: 'shade' },
  { id: 'pea', name: 'Snap Sugar Pea', latin: 'Pisum dulcis', tier: 1, seed: 18, grow: 3.0, seasons: ['Spring'], water: 30, sell: 24, shape: 'vine', leaf: '#4E8C4F', fruit: '#7FB069', flower: '#F2E6FF', regrow: { every: 1.5, times: 3 }, note: 'Regrows 3x; restores +30% fertility on final harvest.' },
  { id: 'daisy', name: 'Chamomile Sun-Daisy', latin: 'Matricaria solis', tier: 1, seed: 15, grow: 2.5, seasons: ['Spring', 'Summer'], water: 20, sell: 34, shape: 'flower', leaf: '#6D8B3A', fruit: '#F4C95D', flower: '#FFFFFF', note: 'Companion repellent: -40% aphid chance on neighbours.', aura: 'repel' },
  // Tier 2 — Market Heirlooms (unlock at 4 herbarium specimens)
  { id: 'carrot', name: 'Heirloom Honey-Carrot', latin: 'Daucus mel', tier: 2, seed: 24, grow: 3.0, seasons: ['Spring', 'Autumn'], water: 25, sell: 58, shape: 'root', leaf: '#4E8C4F', fruit: '#E07830', flower: '#F7F1E3', note: 'Deep root: +25% prize chance in rich soil.' },
  { id: 'tomato', name: 'Sunburst Tomato', latin: 'Solanum aurea', tier: 2, seed: 35, grow: 4.0, seasons: ['Summer'], water: 40, sell: 44, shape: 'bush', leaf: '#3E7A3A', fruit: '#E8A020', flower: '#F4C95D', regrow: { every: 2.0, times: 4 }, note: 'Regrows 4x; golden fruit glows at dusk.' },
  { id: 'lavender', name: 'Moonlit Lavender', latin: 'Lavandula luna', tier: 2, seed: 40, grow: 4.0, seasons: ['Summer', 'Autumn'], water: 15, sell: 92, shape: 'spike', leaf: '#6D8B7A', fruit: '#7B4B94', flower: '#9B7EBD', note: 'Pollinator magnet: +15% quality odds to neighbours.', aura: 'pollinate' },
  { id: 'corn', name: 'Golden Sweetcorn', latin: 'Zea aurum', tier: 2, seed: 32, grow: 4.5, seasons: ['Summer'], water: 45, sell: 86, shape: 'tall', leaf: '#5C8A3C', fruit: '#E8B84B', flower: '#F4C95D', note: 'Tall golden stalks; rooks love it — guard it.' },
  // Tier 2 — Conservatory Rares, border & sun tiers (new in v2)
  { id: 'poppy', name: 'Briarflame Poppy', latin: 'Papaver flamma', tier: 2, seed: 55, grow: 3.5, seasons: ['Spring', 'Autumn'], water: 25, sell: 150, shape: 'poppy', leaf: '#5B7A5E', fruit: '#C43D3B', flower: '#1E2421', note: 'Attracts pollinators: neighbours bloom 15% faster.', aura: 'bloom' },
  { id: 'salvia', name: 'Velvet Night-Salvia', latin: 'Salvia noctis', tier: 2, seed: 60, grow: 4.0, seasons: ['Summer', 'Autumn'], water: 25, sell: 165, shape: 'whorl', leaf: '#2B5E44', fruit: '#43337A', flower: '#8D78C9', note: 'Companion pest ward: absorbs the first swarm tick on neighbours.', aura: 'ward' },
  // Tier 3 — Conservatory Specialties (unlock at 8 herbarium specimens)
  { id: 'strawberry', name: 'Porcelain Strawberry', latin: 'Fragaria alba', tier: 3, seed: 55, grow: 4.5, seasons: ['Spring', 'Summer'], water: 40, sell: 68, shape: 'bush', leaf: '#4E8C4F', fruit: '#F2E6E6', flower: '#FFFFFF', regrow: { every: 2.0, times: 3 }, note: 'Regrows 3x; slugs adore it.' },
  { id: 'pumpkin', name: 'Lantern Pumpkin', latin: 'Cucurbita lucerna', tier: 3, seed: 65, grow: 6.0, seasons: ['Autumn'], water: 35, sell: 175, shape: 'gourd', leaf: '#4E8C4F', fruit: '#D97A42', flower: '#F4C95D', giant: 0.15, note: '15% chance of a Giant Lantern Gourd worth 2.5x.' },
  { id: 'turnip', name: 'Frostbell Turnip', latin: 'Brassica glacies', tier: 3, seed: 48, grow: 3.5, seasons: ['Autumn', 'Winter'], water: 20, sell: 118, shape: 'root', leaf: '#7FB069', fruit: '#DDE8F0', flower: '#FFFFFF', hardy: true, note: 'Frost-hardy: full speed in Winter, no heater.' },
  { id: 'saffron', name: 'Saffron Crocus', latin: 'Crocus croceus', tier: 3, seed: 85, grow: 5.0, seasons: ['Autumn', 'Winter'], water: 15, sell: 220, shape: 'flower', leaf: '#6D8B3A', fruit: '#7B4B94', flower: '#B388D9', hardy: true, note: 'Spice bulb; blight if overwatered above 90%.' },
  // Tier 3 — Conservatory Rares, tall / mid / cold-frame tiers (new in v2)
  { id: 'delphinium', name: 'Sunspire Delphinium', latin: 'Delphinium solis', tier: 3, seed: 95, grow: 5.5, seasons: ['Spring', 'Summer'], water: 30, sell: 260, shape: 'spire', leaf: '#2B5E44', fruit: '#2F5DA8', flower: '#F7F5F0', note: 'Towering cobalt spire; adds Tier-Height Harmony to the Show.' },
  { id: 'dahlia', name: 'Copperglass Dahlia', latin: 'Dahlia cuprea', tier: 3, seed: 90, grow: 5.0, seasons: ['Summer', 'Autumn'], water: 25, sell: 240, shape: 'starburst', leaf: '#5C4A32', fruit: '#D47A2A', flower: '#E8B14A', droughtTolerant: true, note: 'Drought-tolerant; resists moisture drain in Heatwaves.' },
  { id: 'hellebore', name: 'Frostveil Hellebore', latin: 'Helleborus velum', tier: 3, seed: 100, grow: 5.0, seasons: ['Winter', 'Spring'], water: 20, sell: 275, shape: 'lantern', leaf: '#5B7A5E', fruit: '#DCEAF2', flower: '#6B3B5E', hardy: true, frostBloom: true, note: 'Thrives in Frost: +30% bloom quality, frost-sparkle.' },
  // Tier 4 — Master Botanist Rarities (unlock at 12 herbarium specimens + heater)
  { id: 'orchid', name: 'Clockwork Orchid', latin: 'Orchis horologium', tier: 4, seed: 140, grow: 7.0, seasons: ['All'], water: 30, sell: 390, shape: 'orchid', leaf: '#3E7A5A', fruit: '#D49A2A', flower: '#E8B84B', precision: true, note: '+50% value if kept at 40-75% moisture all cycle.' },
  { id: 'melon', name: 'Starlight Melon', latin: 'Cucumis astrum', tier: 4, seed: 160, grow: 7.5, seasons: ['Summer', 'Heated'], water: 50, sell: 460, shape: 'gourd', leaf: '#2E6B3A', fruit: '#7B4B94', flower: '#B388D9', note: 'Bioluminescent dusk glow; biggest single payout.' },
  // Tier 4 — Conservatory Rare, premium glass tier (new in v2)
  { id: 'moonribbon', name: 'Moonribbon Orchid', latin: 'Phalaenopsis luna', tier: 4, seed: 200, grow: 6.5, seasons: ['All'], water: 30, sell: 520, shape: 'moth', leaf: '#2B5E44', fruit: '#FFFFFF', flower: '#2A7F86', fragile: true, note: 'Highest base price; fragile to Drought & Frost unless under a Glass Cloche.' },
  // Hybrids — discovered only by cross-pollination, never sold in the shop
  { id: 'rose-radish', name: 'Ruby Rose-Radish', latin: 'Raphanus rosa', tier: 5, seed: 0, grow: 3.0, seasons: ['All'], water: 25, sell: 195, shape: 'root', leaf: '#4E8C4F', fruit: '#C84638', flower: '#E88AA0', hybrid: true, parents: ['radish', 'strawberry'], note: 'Hybrid: Crimson Radish + Porcelain Strawberry.' },
  { id: 'sun-lavender', name: 'Gilded Sun-Lavender', latin: 'Lavandula solis', tier: 5, seed: 0, grow: 4.5, seasons: ['All'], water: 25, sell: 280, shape: 'spike', leaf: '#6D8B7A', fruit: '#D49A2A', flower: '#9B7EBD', hybrid: true, parents: ['tomato', 'lavender'], note: 'Hybrid: Sunburst Tomato + Moonlit Lavender.' },
  { id: 'cinder-pumpkin', name: 'Cinder-Glow Pumpkin', latin: 'Cucurbita cinis', tier: 5, seed: 0, grow: 5.5, seasons: ['All'], water: 30, sell: 440, shape: 'gourd', leaf: '#4E8C4F', fruit: '#C84638', flower: '#F4C95D', hybrid: true, parents: ['pumpkin', 'saffron'], note: 'Hybrid: Lantern Pumpkin + Saffron Crocus.' },
  { id: 'frost-orchid', name: 'Celestial Frost-Orchid', latin: 'Orchis caelestis', tier: 5, seed: 0, grow: 6.5, seasons: ['All'], water: 30, sell: 680, shape: 'orchid', leaf: '#3E7A5A', fruit: '#9BBBD4', flower: '#E8F4FF', hybrid: true, parents: ['turnip', 'orchid'], note: 'Hybrid: Frostbell Turnip + Clockwork Orchid. The crown jewel.' },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

/** The six Conservatory Rare species added in v2. */
export const RARE_IDS = ['delphinium', 'dahlia', 'hellebore', 'moonribbon', 'poppy', 'salvia'];

/** Tier unlock rule: herbarium specimens discovered (tier 4 also needs the heater). */
export function tierUnlocked(tier, herbariumCount, hasHeater) {
  if (tier === 1) return true;
  if (tier === 2) return herbariumCount >= 4;
  if (tier === 3) return herbariumCount >= 8;
  if (tier === 4) return herbariumCount >= 12 && hasHeater;
  return false; // tier 5 hybrids are never bought
}

export function tierUnlockText(tier) {
  if (tier === 2) return 'Unlocks at 4 Herbarium specimens';
  if (tier === 3) return 'Unlocks at 8 Herbarium specimens';
  if (tier === 4) return 'Unlocks at 12 specimens + Cast-Iron Heater';
  return '';
}

/** Hybrid recipes keyed by sorted parent pair. */
export const HYBRIDS = CROPS.filter((c) => c.hybrid).map((c) => ({
  id: c.id,
  parents: [...c.parents].sort(),
}));

export function hybridFor(a, b) {
  const key = [a, b].sort().join('+');
  const hit = HYBRIDS.find((h) => h.parents.join('+') === key);
  return hit ? hit.id : null;
}

/** Fertilizers & soil amendments sold in the Apothecary. */
export const FERTILIZERS = [
  { id: 'compost', name: 'Estate Compost', cost: 15, desc: '+40% fertility instantly', effect: 'fertility' },
  { id: 'bonemeal', name: 'Steamed Bone Meal', cost: 28, desc: '+35% growth speed this planting', effect: 'growth' },
  { id: 'kelp', name: 'Kelp Sea-Tonic', cost: 40, desc: 'Min. \u2605\u2605 harvest; +25% hybrid odds', effect: 'kelp' },
  { id: 'mulch', name: 'Peat Mulch', cost: 22, desc: 'Halves evaporation for 5 days', effect: 'mulch' },
];

/** Permanent estate upgrades — every one renders on the garden canvas. */
export const UPGRADES = [
  { id: 'cistern', name: 'Copper Rain Cistern', cost: 85, desc: 'Tank 8 \u2192 24 charges; double rain capture.' },
  { id: 'sprinklers', name: 'Brass Drip Sprinklers', cost: 140, desc: 'One row auto-watered +25% at dawn (buy per row, 6 rows).', repeat: 6 },
  { id: 'scarecrow', name: 'Clockwork Brass Scarecrow', cost: 120, desc: 'Wards off 100% of rooks and crows.' },
  { id: 'rimtape', name: 'Copper Rim Tape', cost: 110, desc: 'Blocks 90% of slugs.' },
  { id: 'hive', name: 'Glasshouse Pollinator Hive', cost: 180, desc: '+30% hybrid odds; +15% flower value.' },
  { id: 'vents', name: 'Conservatory Roof Vents', cost: 195, desc: 'Stops blight spread; -25% summer evaporation.' },
  { id: 'heater', name: 'Cast-Iron Conservatory Heater', cost: 260, desc: 'Full-speed Winter growing; unlocks Tier 4.' },
  { id: 'press', name: 'Heirloom Seed Press', cost: 75, desc: 'Extract 2 seeds from any ripe \u2605\u2605\u2605 crop.', rank: 2 },
];

/** Daily market demand: two rotating seasonal crops pay +40% today (v1 rule,
 * kept for the demand banner; v2 prices come from the market module). */
export const STAR_MULT = { 1: 1.0, 2: 1.35, 3: 1.8 };

/** Estate ranks, by herbarium specimens discovered (24 in v2). */
export const RANKS = [
  { at: 0, name: 'Apprentice Groundskeep', grant: 0 },
  { at: 4, name: 'Terrace Gardener', grant: 50 },
  { at: 8, name: 'Master Cultivator', grant: 120 },
  { at: 12, name: 'Royal Conservatory Curator', grant: 250 },
  { at: 18, name: 'Senior Glasshouse Keeper', grant: 300 },
  { at: 24, name: 'Grand Botanist of Alderwick', grant: 0 },
];

export function rankFor(herbariumCount) {
  let rank = 0;
  for (let i = 0; i < RANKS.length; i += 1) if (herbariumCount >= RANKS[i].at) rank = i;
  return rank;
}
