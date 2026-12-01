// Briarglass Terraces — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// One game-day lasts this many real seconds at 1x speed (15s at 2x).
export const DAY_SECONDS = 30;
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_ICONS = ['\u{1F338}', '\u2600\uFE0F', '\u{1F342}', '\u2744\uFE0F'];

// 4 columns x 4 rows of raised beds. Plots 0-5 start cleared; the rest are
// briar-locked until the player buys a clearing permit.
export const GRID = { cols: 4, rows: 4, x: 321, y: 100, w: 152, h: 108, gap: 10 };
export const START_UNLOCKED = 6;
export const CLEAR_TIERS = [
  { cost: 60, plots: [6, 7] },
  { cost: 100, plots: [8, 9, 10] },
  { cost: 160, plots: [11, 12, 13] },
  { cost: 240, plots: [14, 15] },
];

export const START_GOLD = 80;
export const START_WATER = 8;
export const START_COMPOST = 2;
export const CISTERN_CAPACITY = 8;
export const CISTERN_CAPACITY_UPGRADED = 24;
export const WATER_PER_CLICK = 45;

// Growth-stage thresholds (fraction of growDays reached).
export const STAGE = { SEED: 0, SPROUT: 0.12, LEAF: 0.35, FLOWER: 0.6, RIPE: 1 };

export const PALETTE = {
  floor: '#E6DFD1',
  parchment: '#F7F1E3',
  linen: '#EFE6D2',
  ink: '#242922',
  moss: '#5B6454',
  border: '#C9BBA2',
  soilDry: '#A67C58',
  soilWet: '#5C3D28',
  soilRich: '#3B2618',
  terracotta: '#B85D3B',
  briar: '#6E7858',
  sprout: '#4E8C4F',
  gold: '#D49A2A',
  ripe: '#E8B84B',
  water: '#3A86A8',
  compost: '#6D8B3A',
  alert: '#C84638',
  hybrid: '#7B4B94',
  hud: '#2E2A22',
  hudText: '#F7F1E3',
  springTint: '#A8D5BA',
  summerTint: '#F4C95D',
  autumnTint: '#D97A42',
  winterTint: '#9BBBD4',
};

export const FONT_SERIF = '"Fraunces", Georgia, "Palatino Linotype", serif';
export const FONT_SANS = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';

/** localStorage key for the continue-save (this browser only). */
export const SAVE_KEY = 'briarglass-terraces.save.v1';
export const BEST_KEY = 'briarglass-terraces.best.v1';
