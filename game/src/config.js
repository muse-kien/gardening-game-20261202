// Briarglass Terraces v2 — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
// v2: 24 plots on three stepped limestone tiers (8 per tier), the v2 palette
// from the design spec, and the new weather / market / ribbon constants.

export const FIELD = { width: 1280, height: 720 };

// One game-day lasts this many real seconds at 1x speed (15s at 2x).
export const DAY_SECONDS = 30;
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_ICONS = ['\u{1F338}', '\u2600\uFE0F', '\u{1F342}', '\u2744\uFE0F'];

// 4 columns x 6 rows of raised beds on three tiers (rows 0-1 Top, 2-3 Mid,
// 4-5 Border). Plots 0-7 start cleared; the rest are briar-locked until the
// player buys a clearing permit.
export const GRID = { cols: 4, rows: 6, x: 321, y: 96, w: 152, h: 76, gap: 8 };
export const PLOT_COUNT = 24;
export const TIER_ROWS = [[0, 1], [2, 3], [4, 5]];
export const TIER_NAMES = ['Top Tier', 'Mid Tier', 'Border Tier'];
export function tierOfPlot(index) {
  const row = Math.floor(index / GRID.cols);
  return row < 2 ? 0 : row < 4 ? 1 : 2;
}
export const START_UNLOCKED = 8;
export const CLEAR_TIERS = [
  { cost: 60, plots: [8, 9, 10, 11] },
  { cost: 100, plots: [12, 13, 14, 15] },
  { cost: 160, plots: [16, 17, 18, 19] },
  { cost: 240, plots: [20, 21, 22, 23] },
];

export const START_GOLD = 80;
export const START_WATER = 8;
export const START_COMPOST = 2;
export const CISTERN_CAPACITY = 8;
export const CISTERN_CAPACITY_UPGRADED = 24;
export const WATER_PER_CLICK = 45;

// Growth-stage thresholds (fraction of growDays reached).
export const STAGE = { SEED: 0, SPROUT: 0.12, LEAF: 0.35, FLOWER: 0.6, RIPE: 1 };
export const STAGE_NAMES = ['Seed', 'Sprout', 'Foliage', 'Flowering', 'Ripe'];

// ---- v2 weather ----
export const WEATHERS = ['sun', 'rain', 'drought', 'frost', 'mist', 'snow', 'sunburst'];
export const WEATHER_LABEL = {
  sun: 'Clear Sun', rain: 'Rain', drought: 'Drought', frost: 'Frost',
  mist: 'Morning Mist', snow: 'Snow', sunburst: 'Sunburst',
};
export const WEATHER_ICON = {
  sun: '\u2600\uFE0F', rain: '\u{1F327}\uFE0F', drought: '\u{1F525}', frost: '\u2744\uFE0F',
  mist: '\u{1F32B}\uFE0F', snow: '\u{1F328}\uFE0F', sunburst: '\u{1F31E}',
};
// The seasonal swarm pest, by season.
export const INVASION_PEST = { Spring: 'aphid', Summer: 'aphid', Autumn: 'borer', Winter: 'scale' };
export const INVASION_LABEL = { aphid: 'Aphid Cloud', borer: 'Glasswing Borer Wave', scale: 'Conservatory Scale Swarm' };
export const INVASION_DAY = 4; // invasion lands on Day 4; warned on Day 3
export const SWARM_PIPS = 3;

// ---- v2 market ----
export const DEMAND_MULT = { Scarce: 1.4, Steady: 1.0, Glut: 0.7 };
export const SUPPLIES = [
  { id: 'ladybug', name: 'Ladybug Jar', cost: 25, desc: 'Releases ladybugs that clear a swarm' },
  { id: 'neem', name: 'Neem Spray Refill', cost: 15, desc: '+1 neem charge (knocks off 2 swarm pips)' },
  { id: 'cloche', name: 'Glass Cloche', cost: 40, desc: 'Shields one bed from Frost (and fragile blooms)' },
  { id: 'shade', name: 'Shade Net', cost: 35, desc: 'Halves evaporation on one bed in Drought' },
];

// ---- v2 ribbon ----
export const RIBBON_TIERS = [
  { min: 95, name: 'Grand Champion Gold Ribbon', short: 'Grand Champion', color: '#C98E27', prize: 450 },
  { min: 85, name: 'Royal Blue First-Prize Ribbon', short: 'Royal Blue', color: '#2F5DA8', prize: 260 },
  { min: 65, name: 'Silver Conservatory Medal', short: 'Silver Medal', color: '#8A949B', prize: 140 },
  { min: 40, name: 'Bronze Rosette', short: 'Bronze Rosette', color: '#A86B3E', prize: 60 },
  { min: 0, name: 'Unranked', short: 'Unranked', color: '#535C56', prize: 25 },
];

export const PALETTE = {
  // v2 design-spec tokens
  sky: '#DCEAF2',
  limestone: '#E7E1D3',
  soilDry: '#8C6D53',
  soilWet: '#4F3A2B',
  soilFrost: '#B8CED8',
  panel: '#F7F5F0',
  card: '#FFFFFF',
  border: '#D4CEC0',
  borderActive: '#9D9584',
  ink: '#1E2421',
  muted: '#535C56',
  inverse: '#F7F5F0',
  foliage: '#2B5E44',
  sprout: '#5B9A68',
  teal: '#2A7F86',
  gold: '#C98E27',
  royal: '#2F5DA8',
  crimson: '#C43D3B',
  frostCyan: '#67A9C9',
  amber: '#D47A2A',
  // legacy keys kept so v1-era drawing code still reads sensibly
  floor: '#E7E1D3',
  parchment: '#F7F5F0',
  linen: '#EFE6D2',
  moss: '#535C56',
  terracotta: '#B85D3B',
  briar: '#6E7858',
  ripe: '#E8B84B',
  water: '#3A86A8',
  compost: '#6D8B3A',
  alert: '#C43D3B',
  hybrid: '#7B4B94',
  hud: '#2E2A22',
  hudText: '#F7F5F0',
  springTint: '#A8D5BA',
  summerTint: '#F4C95D',
  autumnTint: '#D97A42',
  winterTint: '#9BBBD4',
};

export const FONT_SERIF = 'Georgia, "Palatino Linotype", serif';
export const FONT_SANS = 'system-ui, "Segoe UI", sans-serif';

/** localStorage keys for the continue-save (this browser only). */
export const SAVE_KEY = 'briarglass-terraces.save.v2';
export const BEST_KEY = 'briarglass-terraces.best.v2';
export const RIBBON_KEY = 'briarglass-terraces.ribbon.v2';
