// Briarglass Terraces v2 — the Conservatory Market Stall economy.
// Daily deterministic price board (Scarce 1.4x / Steady 1.0x / Glut 0.7x),
// anti-monoculture feedback (sell >3 of one species in a season and it turns
// Glut the next day), and the three pinned Seasonal Buyer Orders per season.
// All rolls come from the seeded stream passed in by the world.

import { CROP_BY_ID, CROPS } from './crops.js';
import { DEMAND_MULT } from './config.js';
import { pick } from './random.js';

export const ORDER_POOL = [
  // Spring
  { season: 'Spring', name: 'Royal Tea Conservatory', items: [{ crop: 'moonribbon', n: 2 }, { crop: 'delphinium', n: 1 }], reward: 190, rewardItem: 'cloche' },
  { season: 'Spring', name: 'Alderwick Flower Fair', items: [{ crop: 'daisy', n: 3 }, { crop: 'radish', n: 2 }], reward: 120, rewardItem: null },
  { season: 'Spring', name: 'Hollow Apothecary', items: [{ crop: 'lettuce', n: 2 }, { crop: 'pea', n: 2 }], reward: 110, rewardItem: 'neem' },
  { season: 'Spring', name: 'Spring Bride Bouquets', items: [{ crop: 'hellebore', n: 2 }, { crop: 'strawberry', n: 2 }], reward: 170, rewardItem: null },
  // Summer
  { season: 'Summer', name: 'Midsummer Gala Florist', items: [{ crop: 'lavender', n: 3 }, { crop: 'salvia', n: 2 }], reward: 210, rewardItem: 'ladybug' },
  { season: 'Summer', name: 'Sunspire Hotel Terrace', items: [{ crop: 'delphinium', n: 2 }, { crop: 'tomato', n: 2 }], reward: 180, rewardItem: null },
  { season: 'Summer', name: 'Copperglass Wedding Co.', items: [{ crop: 'dahlia', n: 2 }, { crop: 'moonribbon', n: 1 }], reward: 230, rewardItem: 'cloche' },
  { season: 'Summer', name: 'Market Day Jam Stall', items: [{ crop: 'strawberry', n: 3 }, { crop: 'corn', n: 2 }], reward: 150, rewardItem: null },
  // Autumn
  { season: 'Autumn', name: 'Harvest Lantern Festival', items: [{ crop: 'pumpkin', n: 2 }, { crop: 'poppy', n: 2 }], reward: 200, rewardItem: 'shade' },
  { season: 'Autumn', name: 'Spice Merchant of Brindle', items: [{ crop: 'saffron', n: 2 }, { crop: 'turnip', n: 2 }], reward: 240, rewardItem: null },
  { season: 'Autumn', name: 'Autumn Tea Rooms', items: [{ crop: 'dahlia', n: 2 }, { crop: 'carrot', n: 3 }], reward: 160, rewardItem: 'neem' },
  { season: 'Autumn', name: 'Bonfire Night Florist', items: [{ crop: 'salvia', n: 2 }, { crop: 'poppy', n: 3 }], reward: 170, rewardItem: null },
  // Winter
  { season: 'Winter', name: 'Frost Fair Conservatory', items: [{ crop: 'hellebore', n: 3 }, { crop: 'turnip', n: 2 }], reward: 220, rewardItem: 'cloche' },
  { season: 'Winter', name: 'Winter Solstice Chapel', items: [{ crop: 'saffron', n: 2 }, { crop: 'moonribbon', n: 1 }], reward: 260, rewardItem: null },
  { season: 'Winter', name: 'Glasshouse Seed Exchange', items: [{ crop: 'frost-orchid', n: 1 }, { crop: 'orchid', n: 1 }], reward: 300, rewardItem: 'ladybug' },
  { season: 'Winter', name: 'Yuletide Market Stall', items: [{ crop: 'turnip', n: 3 }, { crop: 'saffron', n: 1 }], reward: 180, rewardItem: 'shade' },
];

/** Roll the price board for a new day. `prev` is yesterday's board (or null). */
export function rollPrices(random, season, soldThisSeason, prev) {
  const prices = {};
  for (const crop of CROPS) {
    if (crop.hybrid) continue;
    let demand;
    if ((soldThisSeason[crop.id] || 0) > 3) {
      demand = 'Glut'; // anti-monoculture feedback
    } else {
      const r = random();
      demand = r < 0.2 ? 'Scarce' : r < 0.4 ? 'Glut' : 'Steady';
    }
    const mult = DEMAND_MULT[demand];
    const prevMult = prev && prev[crop.id] ? prev[crop.id].mult : 1;
    const trend = mult > prevMult ? 'up' : mult < prevMult ? 'down' : 'flat';
    prices[crop.id] = { demand, mult, trend };
  }
  return prices;
}

/** Current unit price of a crop (before star multiplier). */
export function unitPrice(cropId, prices) {
  const crop = CROP_BY_ID[cropId];
  const p = prices && prices[cropId];
  return Math.round(crop.sell * (p ? p.mult : 1));
}

/** Pick 3 seasonal orders (seeded, no repeats). */
export function genOrders(random, season) {
  const pool = ORDER_POOL.filter((o) => o.season === season);
  const picked = [];
  const used = new Set();
  while (picked.length < 3 && used.size < pool.length) {
    const o = pick(random, pool);
    if (used.has(o.name)) continue;
    used.add(o.name);
    picked.push({ ...o, items: o.items.map((i) => ({ ...i })), done: false });
  }
  return picked;
}

/** How many of an order's items the crate already holds. */
export function orderProgress(order, crate) {
  let have = 0;
  let need = 0;
  for (const item of order.items) {
    need += item.n;
    const entry = crate[item.crop] || { 1: 0, 2: 0, 3: 0 };
    have += Math.min(item.n, (entry[1] || 0) + (entry[2] || 0) + (entry[3] || 0));
  }
  return { have, need, complete: have >= need };
}

/** Remove an order's items from the crate (best stars first). */
export function consumeOrder(order, crate) {
  for (const item of order.items) {
    let left = item.n;
    const entry = crate[item.crop];
    if (!entry) continue;
    for (let stars = 3; stars >= 1 && left > 0; stars -= 1) {
      const take = Math.min(left, entry[stars] || 0);
      entry[stars] -= take;
      left -= take;
    }
  }
}
