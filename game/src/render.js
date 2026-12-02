// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred. All art is
// procedural canvas painting — no images, no network, no fonts fetched.
// v2: 24 plots on three stepped limestone tiers, the design-spec palette,
// weather overlays (rain / drought / frost), glass cloches, swarm halos with
// ladybug counterplay, the live Ribbon Meter, the Market Stall economy and
// the Season Report screen.
import { FIELD, FONT_SANS, FONT_SERIF, GRID, PALETTE, PLOT_COUNT, SUPPLIES, TIER_ROWS, WEATHER_ICON, WEATHER_LABEL } from './config.js';
import { CROPS, CROP_BY_ID, FERTILIZERS, RANKS, RARE_IDS, UPGRADES, hybridFor, tierUnlockText, tierUnlocked } from './crops.js';
import { orderProgress, unitPrice } from './market.js';
import { neighboursOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';

const PLOT_W = GRID.w;
const PLOT_H = GRID.h;

function plotRect(i) {
  const row = Math.floor(i / GRID.cols);
  const col = i % GRID.cols;
  return { x: GRID.x + col * (PLOT_W + GRID.gap), y: GRID.y + row * (PLOT_H + GRID.gap), w: PLOT_W, h: PLOT_H };
}

function soilColor(plot, weather) {
  if (weather === 'frost' || weather === 'snow') return PALETTE.soilFrost;
  if (plot.fertility > 70 && plot.moisture >= 35) return '#3B2618';
  if (plot.moisture < 25) return PALETTE.soilDry;
  return PALETTE.soilWet;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, font, weight) {
    ctx.font = `${weight || 400} ${size}px ${font || FONT_SANS}`;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function pill(x, y, w, h, fill, stroke) {
    roundRect(ctx, x, y, w, h, 9);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // ---- crop painting: 5 growth stages, one painter per shape family ----
  function drawCrop(crop, stage, cx, cy, scale, t, plot) {
    const s = scale;
    const sway = Math.sin(t * 1.4 + cx * 0.05) * 2 * s;
    ctx.save();
    ctx.translate(cx + sway * 0.3, cy);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    if (stage === 0) {
      ctx.fillStyle = '#7A5A3E';
      ctx.beginPath();
      ctx.ellipse(0, 8 * s, 16 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#C9BBA2';
      ctx.fillRect(-2 * s, -14 * s, 4 * s, 16 * s);
      ctx.fillStyle = crop.leaf;
      ctx.fillRect(-2 * s, -14 * s, 4 * s, 5 * s);
      ctx.restore();
      return;
    }
    if (stage === 1) {
      ctx.strokeStyle = '#3E7A3A';
      ctx.beginPath();
      ctx.moveTo(0, 8 * s);
      ctx.lineTo(0, -6 * s);
      ctx.stroke();
      ctx.fillStyle = '#7FB069';
      ctx.beginPath();
      ctx.ellipse(-7 * s, -8 * s, 8 * s, 4 * s, -0.5, 0, Math.PI * 2);
      ctx.ellipse(7 * s, -8 * s, 8 * s, 4 * s, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    const leaf = crop.leaf;
    const fruit = crop.fruit;
    const flower = crop.flower;
    ctx.strokeStyle = '#3E7A3A';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, 10 * s);
    ctx.lineTo(0, -18 * s);
    ctx.stroke();
    if (crop.shape === 'tall') {
      ctx.fillStyle = leaf;
      for (const [dx, dy, rot] of [[-14, -6, -0.7], [14, -10, 0.7], [-12, -22, -0.5], [12, -26, 0.5]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, dy * s, 13 * s, 4 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        ctx.beginPath();
        ctx.ellipse(6 * s, -4 * s, 6 * s, 12 * s, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F4C95D';
        ctx.beginPath();
        ctx.ellipse(6 * s, -4 * s, 3 * s, 9 * s, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (crop.shape === 'spire') {
      // Sunspire Delphinium: ribbed vertical stalk, stacked slate-blue buds,
      // towering cobalt-and-ivory spire.
      ctx.fillStyle = leaf;
      for (const [dx, dy, rot] of [[-10, -2, -0.5], [10, -6, 0.5], [-8, -16, -0.4]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, dy * s, 8 * s, 3.5 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#2B5E44';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(0, 10 * s);
      ctx.lineTo(0, -34 * s);
      ctx.stroke();
      if (stage >= 3) {
        for (let i = 0; i < 5; i += 1) {
          ctx.fillStyle = i % 2 ? flower : fruit;
          ctx.beginPath();
          ctx.arc((i % 2 ? 3 : -3) * s, (-22 - i * 4) * s, (4.5 - i * 0.5) * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (stage >= 4) {
        ctx.fillStyle = flower;
        ctx.beginPath();
        ctx.arc(0, -42 * s, 4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (crop.shape === 'starburst') {
      // Copperglass Dahlia: dark bronze leaves, forked woody stems, geometric
      // copper starburst with metallic specular ticks.
      ctx.fillStyle = leaf;
      for (const [dx, dy, rot] of [[-12, -2, -0.5], [12, -4, 0.5], [0, -12, 0]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, dy * s, 10 * s, 4 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 9 * s, -20 * s + Math.sin(a) * 9 * s, 5 * s, 2.5 * s, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = flower;
        ctx.beginPath();
        ctx.arc(0, -20 * s, 5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(-1 * s, -32 * s, 2 * s, 6 * s);
      }
    } else if (crop.shape === 'lantern') {
      // Frostveil Hellebore: silver-veined leaves, nodding ruby stems, pale
      // ice-green lantern buds, frost-white downward blooms, plum freckles.
      ctx.fillStyle = leaf;
      for (const [dx, rot] of [[-10, -0.5], [10, 0.5], [0, 0]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, -4 * s, 9 * s, 4 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#6B3B5E';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(0, 10 * s);
      ctx.quadraticCurveTo(6 * s, -8 * s, 10 * s, -14 * s);
      ctx.stroke();
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        ctx.beginPath();
        ctx.ellipse(10 * s, -10 * s, 6 * s, 8 * s, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flower;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc((7 + i * 3) * s, (-4 + i) * s, 1.2 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (stage >= 4) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 4; i += 1) {
          ctx.beginPath();
          ctx.arc((4 + i * 4) * s, -2 * s + Math.sin(t * 2 + i) * 1.5, 1.6 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (crop.shape === 'moth') {
      // Moonribbon Orchid: glossy paddle leaves, arching cane, pearl teardrop
      // buds, cascading moth-shaped translucent blooms rimmed in teal.
      ctx.fillStyle = leaf;
      ctx.beginPath();
      ctx.ellipse(-9 * s, -2 * s, 11 * s, 5 * s, -0.4, 0, Math.PI * 2);
      ctx.ellipse(9 * s, -2 * s, 11 * s, 5 * s, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2B5E44';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(0, 8 * s);
      ctx.quadraticCurveTo(14 * s, -10 * s, 10 * s, -26 * s);
      ctx.stroke();
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.ellipse((10 - i * 3) * s, (-18 - i * 6) * s, 3.5 * s, 5 * s, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (stage >= 4) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeStyle = flower;
        ctx.lineWidth = 1.2 * s;
        for (const [dx, dy] of [[8, -30], [14, -22], [2, -22]]) {
          ctx.beginPath();
          ctx.ellipse(dx * s, dy * s, 5 * s, 3.5 * s, dx / 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (crop.shape === 'poppy') {
      // Briarflame Poppy: feathery blue-green foliage, arched hairy stems,
      // crumpled vermilion silk bowls with a black centre.
      ctx.fillStyle = leaf;
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.ellipse((-12 + i * 6) * s, (-4 - (i % 2) * 4) * s, 5 * s, 2 * s, -0.3 + i * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        for (const [dx, dy] of [[-6, -18], [6, -22], [0, -26]]) {
          ctx.beginPath();
          ctx.arc(dx * s, dy * s, 6.5 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = flower;
        ctx.beginPath();
        ctx.arc(0, -22 * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 4) {
        // Drifting petal specks.
        ctx.fillStyle = 'rgba(196,61,59,0.7)';
        ctx.beginPath();
        ctx.arc((10 + Math.sin(t * 1.1) * 6) * s, (-30 + Math.cos(t * 0.9) * 3) * s, 1.8 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (crop.shape === 'whorl') {
      // Velvet Night-Salvia: scalloped dark shrub, plum-tinted square spikes,
      // deep indigo-violet tiered flower whorls.
      ctx.fillStyle = leaf;
      for (const [dx, dy, r] of [[-9, -2, 8], [9, -4, 8], [0, -10, 9]]) {
        ctx.beginPath();
        ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        for (let tier = 0; tier < 3; tier += 1) {
          ctx.fillStyle = tier % 2 ? flower : fruit;
          ctx.beginPath();
          ctx.arc(0, (-16 - tier * 6) * s, (6 - tier) * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (crop.shape === 'spike') {
      ctx.fillStyle = leaf;
      ctx.beginPath();
      ctx.ellipse(-8 * s, -2 * s, 9 * s, 3.5 * s, -0.6, 0, Math.PI * 2);
      ctx.ellipse(8 * s, -2 * s, 9 * s, 3.5 * s, 0.6, 0, Math.PI * 2);
      ctx.fill();
      if (stage >= 3) {
        for (let i = 0; i < 4; i += 1) {
          ctx.fillStyle = i % 2 ? flower : fruit;
          ctx.beginPath();
          ctx.arc(-3 * s + i * 2 * s, (-14 - i * 5) * s, 3.2 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (crop.shape === 'flower' || crop.shape === 'orchid') {
      ctx.fillStyle = leaf;
      for (const [dx, rot] of [[-10, -0.5], [10, 0.5], [0, 0]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, -2 * s, 9 * s, 4 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = flower;
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 8 * s, -18 * s + Math.sin(a) * 8 * s, 5 * s, 3 * s, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = fruit;
        ctx.beginPath();
        ctx.arc(0, -18 * s, 4.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (crop.shape === 'vine') {
      ctx.fillStyle = leaf;
      for (const [dx, dy, rot] of [[-10, -4, -0.6], [10, -8, 0.6], [-8, -18, -0.4]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, dy * s, 9 * s, 3.5 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        for (const [dx, dy] of [[-6, -14], [5, -20]]) {
          ctx.beginPath();
          ctx.ellipse(dx * s, dy * s, 3 * s, 8 * s, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (crop.shape === 'gourd') {
      ctx.fillStyle = leaf;
      for (const [dx, dy] of [[-14, -2], [12, -6], [0, -12]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, dy * s, 11 * s, 6 * s, dx / 20, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        const r = (plot && plot.giant ? 15 : 11) * s;
        ctx.fillStyle = fruit;
        ctx.beginPath();
        ctx.arc(4 * s, 2 * s, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8A4A22';
        ctx.lineWidth = 1 * s;
        ctx.beginPath();
        ctx.moveTo(4 * s, 2 * s - r);
        ctx.quadraticCurveTo(4 * s - r * 0.6, 2 * s, 4 * s, 2 * s + r);
        ctx.stroke();
      }
    } else if (crop.shape === 'root') {
      ctx.fillStyle = leaf;
      for (const [dx, rot] of [[-9, -0.6], [9, 0.6], [0, -0.1]]) {
        ctx.beginPath();
        ctx.ellipse(dx * s, -14 * s, 8 * s, 3.5 * s, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        ctx.beginPath();
        ctx.ellipse(0, 4 * s, 9 * s, 7 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(-3 * s, 2 * s, 3 * s, 2 * s, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = leaf;
      for (const [dx, dy, r] of [[-10, -4, 9], [10, -6, 9], [0, -14, 10], [-4, -20, 8]]) {
        ctx.beginPath();
        ctx.arc(dx * s, dy * s, r * s, 0, Math.PI * 2);
        ctx.fill();
      }
      if (stage >= 3) {
        ctx.fillStyle = fruit;
        for (const [dx, dy] of [[-8, -8], [8, -12], [0, -4]]) {
          ctx.beginPath();
          ctx.arc(dx * s, dy * s, 4.5 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (stage >= 4) {
      ctx.fillStyle = 'rgba(232,184,75,0.9)';
      for (let i = 0; i < 3; i += 1) {
        const a = t * 0.8 + i * 2.1;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 16 * s, -10 * s + Math.sin(a * 1.3) * 8 * s, 1.8 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function stageOf(plot) {
    if (!plot.cropId) return -1;
    if (plot.growth >= 1) return 4;
    if (plot.growth >= 0.6) return 3;
    if (plot.growth >= 0.35) return 2;
    if (plot.growth >= 0.12) return 1;
    return 0;
  }

  function drawPest(plot, rect, t) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + 16;
    if (plot.pest === 'aphid') {
      ctx.fillStyle = '#5C8A3C';
      for (let i = 0; i < 5; i += 1) {
        const a = t * 2 + i * 1.3;
        ctx.beginPath();
        ctx.arc(cx - 14 + i * 7 + Math.sin(a) * 1.5, cy + Math.cos(a) * 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      text('APHIDS', cx, cy + 14, 9, PALETTE.alert, 'center', FONT_SANS, 600);
    } else if (plot.pest === 'slug') {
      ctx.fillStyle = '#8A6D4B';
      ctx.beginPath();
      ctx.ellipse(cx + Math.sin(t * 0.5) * 8, cy + 6, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8A6D4B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx - 10, cy - 8);
      ctx.moveTo(cx - 4, cy);
      ctx.lineTo(cx - 5, cy - 8);
      ctx.stroke();
      text('SLUG', cx, cy + 18, 9, PALETTE.alert, 'center', FONT_SANS, 600);
    } else if (plot.pest === 'blight') {
      ctx.strokeStyle = 'rgba(240,240,230,0.85)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(cx - 12 + i * 12, cy + 4, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      text('BLIGHT', cx, cy + 18, 9, PALETTE.alert, 'center', FONT_SANS, 600);
    } else if (plot.pest === 'bindweed') {
      ctx.strokeStyle = '#3E6B2A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rect.x + 8, rect.y + rect.h - 10);
      ctx.bezierCurveTo(cx - 20, cy, cx + 20, cy + 10, rect.x + rect.w - 8, rect.y + 12);
      ctx.stroke();
      text('BINDWEED', cx, cy + 14, 9, PALETTE.alert, 'center', FONT_SANS, 600);
    }
  }

  function drawCrow(plot, rect, t) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + 24 + Math.sin(t * 6) * 3;
    ctx.strokeStyle = PALETTE.alert;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, -Math.PI / 2, -Math.PI / 2 + (plot.crow.timer / 6) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1E1E24';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 13, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 9, cy - 4);
    ctx.lineTo(cx + 20, cy - 2);
    ctx.lineTo(cx + 9, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#D49A2A';
    ctx.beginPath();
    ctx.arc(cx + 5, cy - 3, 1.5, 0, Math.PI * 2);
    ctx.fill();
    text('!', cx, cy - 28, 18, PALETTE.alert, 'center', FONT_SANS, 600);
  }

  // Swarm invasion: crimson halo, bobbing insects, 3-pip threat bar.
  function drawSwarm(plot, rect, t) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2 - 6;
    ctx.strokeStyle = 'rgba(196,61,59,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 26 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3A2A24';
    for (let i = 0; i < 4; i += 1) {
      const a = t * 2.4 + i * 1.7;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 14, cy + Math.sin(a * 1.3) * 9, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Threat pips.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < plot.swarm ? PALETTE.crimson : 'rgba(196,61,59,0.25)';
      ctx.beginPath();
      ctx.arc(cx - 10 + i * 10, rect.y + rect.h - 12, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    text('SWARM', cx, rect.y + 12, 9, PALETTE.crimson, 'center', FONT_SANS, 600);
  }

  function drawLadybugFx(fx, t) {
    const r = plotRect(fx.plot);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const k = Math.min(1, fx.age / 2);
    for (let i = 0; i < 7; i += 1) {
      const a = -Math.PI / 2 + (i - 3) * 0.35;
      const d = 34 * k;
      const x = cx + Math.cos(a) * d;
      const y = cy - 10 - Math.sin(a) * d * 0.4 - (1 - k) * 26;
      ctx.fillStyle = '#C43D3B';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E2421';
      ctx.beginPath();
      ctx.arc(x - 1.5, y - 1, 1, 0, Math.PI * 2);
      ctx.arc(x + 1.5, y + 1, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawNeemFx(fx) {
    const r = plotRect(fx.plot);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    ctx.fillStyle = `rgba(42,127,134,${Math.max(0, 0.35 - fx.age * 0.12)})`;
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 20);
    ctx.lineTo(cx + 30, cy + 20);
    ctx.lineTo(cx + 12, cy - 26);
    ctx.lineTo(cx - 12, cy - 26);
    ctx.closePath();
    ctx.fill();
  }

  // ---- the garden canvas ----
  function drawGarden(world, t) {
    const s = world.state;
    ctx.fillStyle = PALETTE.limestone;
    ctx.fillRect(0, 54, FIELD.width, 582);
    // Sky wash at the top.
    ctx.fillStyle = PALETTE.sky;
    ctx.fillRect(0, 54, FIELD.width, 42);
    // Glasshouse arches along the top edge.
    ctx.strokeStyle = '#8A7D63';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      const x = 60 + i * 215;
      ctx.beginPath();
      ctx.moveTo(x, 92);
      ctx.quadraticCurveTo(x + 100, 30, x + 200, 92);
      ctx.stroke();
    }
    // Stepped limestone tier bands behind each pair of rows.
    for (let tier = 0; tier < 3; tier += 1) {
      const y0 = GRID.y + TIER_ROWS[tier][0] * (PLOT_H + GRID.gap) - 6;
      const y1 = GRID.y + (TIER_ROWS[tier][1] + 1) * (PLOT_H + GRID.gap) - GRID.gap + 4;
      ctx.fillStyle = tier % 2 ? '#EFE9DB' : '#E2DCCB';
      ctx.fillRect(GRID.x - 10, y0, 4 * PLOT_W + 3 * GRID.gap + 20, y1 - y0);
      ctx.fillStyle = '#C9BBA2';
      ctx.fillRect(GRID.x - 10, y1 - 3, 4 * PLOT_W + 3 * GRID.gap + 20, 3);
      text(['TOP TIER', 'MID TIER', 'BORDER TIER'][tier], GRID.x + 4 * PLOT_W + 3 * GRID.gap + 16, y0 + 16, 9, PALETTE.muted, 'left', FONT_SANS, 600);
    }
    // Seasonal light tint.
    const tint = { Spring: PALETTE.springTint, Summer: PALETTE.summerTint, Autumn: PALETTE.autumnTint, Winter: PALETTE.winterTint }[world.season()];
    ctx.fillStyle = tint;
    ctx.globalAlpha = 0.1;
    ctx.fillRect(0, 54, FIELD.width, 582);
    ctx.globalAlpha = 1;

    drawProps(world, t);
    drawPlots(world, t);
    drawPollenRibbons(world, t);
    drawWeatherOverlay(world, t);
    drawInspector(world);
  }

  function drawWeatherOverlay(world, t) {
    const s = world.state;
    const w = s.weather;
    if (w === 'rain') {
      ctx.strokeStyle = 'rgba(155,195,217,0.85)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 26; i += 1) {
        const x = ((i * 97 + t * 60) % 1280);
        const y = 60 + ((i * 53 + t * 140) % 60);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 10);
        ctx.stroke();
      }
      // Expanding ripples on the stone paths.
      ctx.strokeStyle = 'rgba(155,195,217,0.5)';
      for (let i = 0; i < 5; i += 1) {
        const px = 360 + i * 180;
        const py = 610;
        const r = 4 + ((t * 14 + i * 9) % 14);
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#9BC3D9';
      ctx.globalAlpha = 0.08;
      ctx.fillRect(0, 54, FIELD.width, 582);
      ctx.globalAlpha = 1;
    } else if (w === 'drought') {
      ctx.fillStyle = '#D47A2A';
      ctx.globalAlpha = 0.1;
      ctx.fillRect(0, 54, FIELD.width, 582);
      ctx.globalAlpha = 1;
      // Rising heat-shimmer lines above the top stone wall.
      ctx.strokeStyle = 'rgba(212,122,42,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i += 1) {
        const x = 340 + i * 80;
        const y = 100 + Math.sin(t * 2 + i) * 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 6, y - 8, x, y - 16);
        ctx.stroke();
      }
    } else if (w === 'frost' || w === 'snow' || world.season() === 'Winter') {
      // Drifting rime motes.
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 30; i += 1) {
        const x = ((i * 113 + t * 18) % 1280);
        const y = 60 + ((i * 67 + t * 26) % 70);
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Frost fern filigree in the four canvas corners.
      ctx.strokeStyle = 'rgba(184,206,216,0.9)';
      ctx.lineWidth = 1.5;
      for (const [cx, cy, sx, sy] of [[0, 54, 1, 1], [1280, 54, -1, 1], [0, 636, 1, -1], [1280, 636, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + 26 * sy);
        ctx.lineTo(cx + 26 * sx, cy);
        ctx.moveTo(cx, cy + 14 * sy);
        ctx.lineTo(cx + 14 * sx, cy);
        ctx.stroke();
      }
    }
    // Invasion warning: crimson edge arrows along the threatened tier.
    if (s.invasionWarn) {
      ctx.fillStyle = PALETTE.crimson;
      for (let i = 0; i < 3; i += 1) {
        const y = GRID.y + 40 + i * 160;
        ctx.beginPath();
        ctx.moveTo(GRID.x - 22, y);
        ctx.lineTo(GRID.x - 10, y + 8);
        ctx.lineTo(GRID.x - 22, y + 16);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawProps(world, t) {
    const s = world.state;
    // Left flank: copper rain barrel & hand pump.
    ctx.fillStyle = '#8A5A2E';
    roundRect(ctx, 40, 180, 84, 96, 8);
    ctx.fill();
    ctx.fillStyle = '#B07840';
    ctx.fillRect(40, 196, 84, 6);
    ctx.fillRect(40, 236, 84, 6);
    ctx.fillStyle = '#3A86A8';
    const fillH = 70 * (s.water / world.waterCap());
    ctx.fillRect(46, 270 - fillH, 72, fillH);
    text('RAIN BARREL', 82, 296, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    text('click to refill can', 82, 312, 10, PALETTE.moss, 'center');
    if (s.upgrades.hive) {
      ctx.fillStyle = '#D9A441';
      for (let i = 0; i < 3; i += 1) {
        roundRect(ctx, 52 + i * 4, 330 + i * 14, 60 - i * 8, 14, 6);
        ctx.fill();
      }
      ctx.fillStyle = '#2E2A22';
      for (let i = 0; i < 3; i += 1) {
        const a = t * 2 + i * 2.1;
        ctx.beginPath();
        ctx.arc(82 + Math.cos(a) * 26, 350 + Math.sin(a * 1.4) * 12, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      text('POLLINATOR HIVE', 82, 392, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    }
    // Right flank: compost tumbler.
    ctx.fillStyle = '#6D5A3A';
    ctx.beginPath();
    ctx.arc(1198, 210, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8A7A52';
    ctx.beginPath();
    ctx.arc(1198, 210, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.compost;
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${s.compost}`, 1198, 217);
    text('COMPOST', 1198, 268, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    text('tumbler — snip weeds', 1198, 284, 10, PALETTE.moss, 'center');
    if (s.upgrades.heater) {
      ctx.fillStyle = '#3A3230';
      roundRect(ctx, 1152, 320, 92, 70, 8);
      ctx.fill();
      const glow = 0.6 + Math.sin(t * 3) * 0.25;
      ctx.fillStyle = `rgba(232,140,60,${glow})`;
      roundRect(ctx, 1172, 340, 52, 30, 6);
      ctx.fill();
      text('HEATER', 1198, 408, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    }
    if (s.upgrades.scarecrow) {
      const cx = 640;
      const cy = 566;
      ctx.strokeStyle = '#6D5A3A';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 34);
      ctx.moveTo(cx - 16, cy - 22);
      ctx.lineTo(cx + 16, cy - 22);
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy - 40);
      ctx.rotate(Math.sin(t * 1.2) * 0.4);
      ctx.fillStyle = '#D49A2A';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2E2A22';
      ctx.beginPath();
      ctx.arc(-3, -1, 1.5, 0, Math.PI * 2);
      ctx.arc(3, -1, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    text('\u{1F324} WEATHER VANE', 1198, 470, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    text(`Today: ${s.weather} · Tomorrow: ${s.weatherTomorrow}`, 1198, 486, 11, PALETTE.moss, 'center');
    // Market Stall: striped awning on the bottom-right walkway (clickable).
    const sx = 1120;
    const sy = 520;
    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(sx, sy, 140, 44);
    for (let i = 0; i < 7; i += 1) {
      ctx.fillStyle = i % 2 ? '#2A7F86' : '#F7F5F0';
      ctx.fillRect(sx + i * 20, sy, 20, 18);
    }
    ctx.fillStyle = '#8A5A2E';
    ctx.fillRect(sx + 6, sy + 44, 6, 26);
    ctx.fillRect(sx + 128, sy + 44, 6, 26);
    ctx.fillStyle = '#2A7F86';
    ctx.beginPath();
    ctx.arc(sx + 70, sy + 30, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('g', sx + 70, sy + 34);
    text('MARKET STALL', 1190, sy + 84, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    const ready = s.market.orders.some((o) => !o.done && orderProgress(o, s.crate).complete);
    if (ready) {
      ctx.fillStyle = `rgba(196,61,59,${0.6 + Math.sin(t * 4) * 0.4})`;
      ctx.beginPath();
      ctx.arc(sx + 138, sy + 2, 6, 0, Math.PI * 2);
      ctx.fill();
      text('Order Ready', 1190, sy + 100, 10, PALETTE.crimson, 'center', FONT_SANS, 600);
    }
    // Sprinkler pipes along bed rows.
    for (let r = 0; r < s.upgrades.sprinklers; r += 1) {
      const y = GRID.y + r * (PLOT_H + GRID.gap) - 4;
      ctx.strokeStyle = '#B07840';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(GRID.x - 6, y);
      ctx.lineTo(GRID.x + 4 * PLOT_W + 3 * GRID.gap + 6, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(58,134,168,0.8)';
      for (let i = 0; i < 8; i += 1) {
        const x = GRID.x + 40 + i * 78;
        ctx.beginPath();
        ctx.arc(x, y + 6 + Math.sin(t * 3 + i) * 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPlots(world, t) {
    const s = world.state;
    for (let i = 0; i < PLOT_COUNT; i += 1) {
      const plot = s.plots[i];
      const r = plotRect(i);
      roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
      ctx.fillStyle = plot.locked ? '#5C6650' : PALETTE.terracotta;
      ctx.fill();
      if (plot.locked) {
        ctx.fillStyle = PALETTE.briar;
        roundRect(ctx, r.x, r.y, r.w, r.h, 6);
        ctx.fill();
        ctx.strokeStyle = '#4E5A42';
        ctx.lineWidth = 2;
        for (let k = 0; k < 5; k += 1) {
          ctx.beginPath();
          ctx.moveTo(r.x + 12 + k * 26, r.y + r.h - 8);
          ctx.quadraticCurveTo(r.x + 20 + k * 26, r.y + 24 + (k % 2) * 12, r.x + 30 + k * 26, r.y + 12);
          ctx.stroke();
        }
        const tier = [60, 100, 160, 240][Math.floor(i / 4) - 2] || 60;
        pill(r.x + r.w / 2 - 52, r.y + r.h / 2 - 12, 104, 24, PALETTE.parchment, PALETTE.border);
        text(`Clear briars · ${tier}g`, r.x + r.w / 2, r.y + r.h / 2 + 4, 11, PALETTE.ink, 'center', FONT_SANS, 600);
        continue;
      }
      roundRect(ctx, r.x, r.y, r.w, r.h, 6);
      ctx.fillStyle = soilColor(plot, s.weather);
      ctx.fill();
      // Frost rims creeping along the soil borders.
      if (s.weather === 'frost') {
        ctx.strokeStyle = 'rgba(184,206,216,0.9)';
        ctx.lineWidth = 2;
        roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 6);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 2;
      for (let k = 1; k < 3; k += 1) {
        ctx.beginPath();
        ctx.moveTo(r.x + 8, r.y + (k * r.h) / 3);
        ctx.lineTo(r.x + r.w - 8, r.y + (k * r.h) / 3);
        ctx.stroke();
      }
      // Parched cracks (drought or dry soil).
      if (plot.moisture < 25 && plot.cropId) {
        ctx.strokeStyle = 'rgba(60,30,10,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(r.x + 20, r.y + 16);
        ctx.lineTo(r.x + 40, r.y + 34);
        ctx.lineTo(r.x + 30, r.y + 52);
        ctx.stroke();
      }
      const stage = stageOf(plot);
      if (stage >= 0) {
        const crop = CROP_BY_ID[plot.cropId];
        const wilted = plot.wilted;
        if (wilted) {
          ctx.save();
          ctx.globalAlpha = 0.6;
          ctx.strokeStyle = '#8A6D3B';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(r.x + r.w / 2 - 10, r.y + r.h - 16);
          ctx.lineTo(r.x + r.w / 2, r.y + r.h - 40);
          ctx.lineTo(r.x + r.w / 2 + 10, r.y + r.h - 20);
          ctx.stroke();
          ctx.restore();
          text('WILTED', r.x + r.w / 2, r.y + 14, 9, PALETTE.alert, 'center', FONT_SANS, 600);
        } else {
          // Drought droop: thirsty plants lean.
          const droop = s.weather === 'drought' && plot.moisture < 25 ? 4 : 0;
          drawCrop(crop, stage, r.x + r.w / 2 + droop, r.y + r.h - 20, 0.95, t, plot);
          // Frost-sparkle on hellebores in frost.
          if (crop.frostBloom && s.weather === 'frost' && stage >= 3) {
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            for (let k = 0; k < 3; k += 1) {
              ctx.beginPath();
              ctx.arc(r.x + r.w / 2 - 12 + k * 12 + Math.sin(t * 2 + k) * 2, r.y + 18, 1.6, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        const gx = r.x + 10;
        const gy = r.y + r.h - 7;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(gx, gy, r.w - 20, 4);
        ctx.fillStyle = PALETTE.sprout;
        ctx.fillRect(gx, gy, (r.w - 20) * plot.growth, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(gx, gy - 6, r.w - 20, 3);
        ctx.fillStyle = PALETTE.water;
        ctx.fillRect(gx, gy - 6, (r.w - 20) * (plot.moisture / 100), 3);
        if (stage === 4) {
          text('\u2605 RIPE', r.x + r.w - 8, r.y + 13, 10, PALETTE.ripe, 'right', FONT_SANS, 600);
        }
        if (plot.frostbitten) {
          text('FROSTBITTEN', r.x + 8, r.y + 13, 9, PALETTE.frostCyan, 'left', FONT_SANS, 600);
        }
      }
      if (plot.hybridSeed) {
        const hx = r.x + r.w - 16;
        const hy = r.y + 16;
        ctx.fillStyle = `rgba(123,75,148,${0.6 + Math.sin(t * 4) * 0.3})`;
        ctx.beginPath();
        ctx.arc(hx, hy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 11px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('\u2726', hx, hy + 4);
      }
      if (plot.pest) drawPest(plot, r, t);
      if (plot.swarm > 0) drawSwarm(plot, r, t);
      if (plot.crow) drawCrow(plot, r, t);
      // Glass Cloche: unmistakable leaded-glass dome.
      if (plot.cloche) {
        ctx.fillStyle = 'rgba(103,169,201,0.22)';
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + r.h - 8, 34, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(42,127,134,0.9)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(42,127,134,0.55)';
        ctx.beginPath();
        ctx.moveTo(r.x + r.w / 2, r.y + r.h - 42);
        ctx.lineTo(r.x + r.w / 2, r.y + r.h - 8);
        ctx.moveTo(r.x + r.w / 2 - 20, r.y + r.h - 14);
        ctx.quadraticCurveTo(r.x + r.w / 2, r.y + r.h - 34, r.x + r.w / 2 + 20, r.y + r.h - 14);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2 - 12, r.y + r.h - 30, 8, 3, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Shade Net: mesh lines over the bed.
      if (plot.shadeNet) {
        ctx.strokeStyle = 'rgba(30,36,33,0.35)';
        ctx.lineWidth = 1;
        for (let k = 1; k < 5; k += 1) {
          ctx.beginPath();
          ctx.moveTo(r.x + (k * r.w) / 5, r.y);
          ctx.lineTo(r.x + (k * r.w) / 5, r.y + r.h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(r.x, r.y + (k * r.h) / 5);
          ctx.lineTo(r.x + r.w, r.y + (k * r.h) / 5);
          ctx.stroke();
        }
      }
      // Neem leaf-shield icon.
      if (plot.neemDays > 0) {
        ctx.fillStyle = PALETTE.teal;
        ctx.beginPath();
        ctx.arc(r.x + 14, r.y + r.h - 14, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 9px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('\u2713', r.x + 14, r.y + r.h - 11);
      }
      // Salvia ward ring on hover when the hovered plot is warded.
      if (s.hoverPlot === i && plot.cropId) {
        const warded = neighboursOf(i).some((n) => {
          const q = s.plots[n];
          return q.cropId === 'salvia' && q.growth >= 0.35;
        });
        if (warded) {
          ctx.strokeStyle = 'rgba(141,120,201,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.x + r.w / 2, r.y + r.h / 2, 34, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (s.selectedPlot === i || s.hoverPlot === i) {
        ctx.strokeStyle = s.selectedPlot === i ? PALETTE.gold : 'rgba(42,127,134,0.6)';
        ctx.lineWidth = s.selectedPlot === i ? 3 : 2;
        roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
        ctx.stroke();
      }
    }
    // Transient counterplay effects.
    for (const fx of s.fx) {
      if (fx.type === 'ladybug') drawLadybugFx(fx, t);
      else if (fx.type === 'neem') drawNeemFx(fx);
    }
  }

  function drawPollenRibbons(world, t) {
    const s = world.state;
    ctx.strokeStyle = 'rgba(123,75,148,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < PLOT_COUNT; i += 1) {
      const a = s.plots[i];
      if (!a.cropId || a.growth < 0.6) continue;
      for (const n of neighboursOf(i)) {
        if (n <= i) continue;
        const b = s.plots[n];
        if (!b.cropId || b.growth < 0.6) continue;
        if (!hybridFor(a.cropId, b.cropId)) continue;
        const ra = plotRect(i);
        const rb = plotRect(n);
        const ax = ra.x + ra.w / 2;
        const ay = ra.y + ra.h / 2;
        const bx = rb.x + rb.w / 2;
        const by = rb.y + rb.h / 2;
        const mx = (ax + bx) / 2;
        const my = Math.min(ay, by) - 22 - Math.sin(t * 2) * 3;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
        ctx.fillStyle = '#7B4B94';
        ctx.beginPath();
        ctx.arc(mx, my, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawInspector(world) {
    const s = world.state;
    const idx = s.hoverPlot >= 0 ? s.hoverPlot : s.selectedPlot;
    const x = 24;
    const y = 388;
    const w = 280;
    const h = 196;
    pill(x, y, w, h, PALETTE.parchment, PALETTE.border);
    text('PLOT INSPECTOR', x + 14, y + 22, 12, PALETTE.moss, 'left', FONT_SANS, 600);
    if (idx < 0) {
      text('Hover a bed to inspect it.', x + 14, y + 50, 13, PALETTE.ink);
      if (s.invasionWarn) {
        text(`\u26A0 Swarm warning: ${s.invasionWarn.pest} lands`, x + 14, y + 72, 12, PALETTE.alert, 'left', FONT_SANS, 600);
        text('tomorrow — stock Ladybug Jars!', x + 14, y + 92, 12, PALETTE.alert, 'left');
      } else if (s.invasion.active) {
        text(`Swarm active: ${s.invasion.plots.length} beds hit.`, x + 14, y + 72, 12, PALETTE.alert, 'left', FONT_SANS, 600);
        text('Neem [7] or Ladybugs [8] clear it.', x + 14, y + 92, 12, PALETTE.alert, 'left');
      } else {
        const ready = s.market.orders.filter((o) => !o.done && orderProgress(o, s.crate).complete);
        text(`Seasonal orders: ${s.market.orders.filter((o) => !o.done).length} open${ready.length ? ` · ${ready.length} READY` : ''}.`, x + 14, y + 72, 12, PALETTE.ink, 'left');
        text(`Tomorrow: ${WEATHER_LABEL[s.weatherTomorrow]} — plan ahead.`, x + 14, y + 92, 12, PALETTE.moss, 'left');
      }
      text('Plant · water · harvest with', x + 14, y + 118, 13, PALETTE.moss);
      text('the tools below. Click the rain', x + 14, y + 138, 13, PALETTE.moss);
      text('barrel to refill your can.', x + 14, y + 158, 13, PALETTE.moss);
      return;
    }
    const plot = s.plots[idx];
    text(`Bed ${idx + 1} of ${PLOT_COUNT}`, x + 14, y + 46, 14, PALETTE.ink, 'left', FONT_SERIF, 600);    if (plot.locked) {
      text('Tangled in briars.', x + 14, y + 70, 13, PALETTE.moss);
      text('Click to clear it for gold.', x + 14, y + 90, 13, PALETTE.moss);
      return;
    }
    if (!plot.cropId) {
      text('Empty bed — ready to plant.', x + 14, y + 70, 13, PALETTE.moss);
      text(`Moisture ${Math.round(plot.moisture)}% · Fertility ${Math.round(plot.fertility)}%`, x + 14, y + 92, 13, PALETTE.ink);
      if (plot.pest === 'bindweed') text('Bindweed! Snip it with shears.', x + 14, y + 114, 13, PALETTE.alert);
      return;
    }
    const crop = CROP_BY_ID[plot.cropId];
    const stage = stageOf(plot);
    text(crop.name, x + 14, y + 68, 15, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(crop.latin, x + 14, y + 86, 12, PALETTE.moss, 'left', FONT_SERIF, 400);
    // 5-pip growth tracker.
    for (let p = 0; p < 5; p += 1) {
      ctx.fillStyle = p <= Math.max(0, stage) ? PALETTE.teal : '#D4CEC0';
      ctx.beginPath();
      ctx.arc(x + 20 + p * 16, y + 104, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    text(`${['Seed', 'Sprout', 'Foliage', 'Flowering', 'Ripe'][Math.max(0, stage)]} · ${Math.round(plot.growth * 100)}% grown`, x + 110, y + 108, 12, PALETTE.ink, 'left');
    text(`Moisture ${Math.round(plot.moisture)}% · Fertility ${Math.round(plot.fertility)}%`, x + 14, y + 128, 13, PALETTE.ink);
    const threats = [];
    if (plot.pest) threats.push(plot.pest.toUpperCase());
    if (plot.swarm > 0) threats.push(`SWARM x${plot.swarm}`);
    if (plot.wilted) threats.push('WILTED');
    if (plot.frostbitten) threats.push('FROSTBITTEN');
    if (plot.moisture < 15) threats.push('PARCHED');
    text(threats.length ? `Threat: ${threats.join(' · ')}` : 'Healthy — no threats.', x + 14, y + 146, 12, threats.length ? PALETTE.alert : PALETTE.compost);
    const price = unitPrice(crop.id, s.market.prices);
    const demand = s.market.prices[crop.id];
    text(`Market ${price}g ${demand ? `· ${demand.demand} ${demand.trend === 'up' ? '\u2191' : demand.trend === 'down' ? '\u2193' : '\u2192'}` : ''}${plot.cloche ? ' · \u{1F9CA} Cloche' : ''}${plot.shadeNet ? ' · Shade Net' : ''}`, x + 14, y + 162, 12, PALETTE.moss, 'left');
    // Action buttons.
    pill(x + 14, y + 170, 78, 22, PALETTE.teal, PALETTE.teal);
    text('Harvest', x + 53, y + 185, 11, '#FFFFFF', 'center', FONT_SANS, 600);
    pill(x + 100, y + 170, 78, 22, PALETTE.parchment, PALETTE.border);
    text(plot.cloche ? 'Lift Cloche' : 'Cloche', x + 139, y + 185, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(x + 186, y + 170, 78, 22, PALETTE.parchment, PALETTE.border);
    text('Uproot', x + 225, y + 185, 11, PALETTE.ink, 'center', FONT_SANS, 600);
  }

  // ---- HUD bar ----
  function drawHud(world) {
    const s = world.state;
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, FIELD.width, 54);
    const rank = RANKS[s.rank || 0];
    text(`\u{1F33F} ${rank.name}`, 16, 34, 14, PALETTE.hudText, 'left', FONT_SERIF, 600);
    // Season wheel.
    const seasonName = world.season();
    const seasonIcon = { Spring: '\u{1F338}', Summer: '\u2600\uFE0F', Autumn: '\u{1F342}', Winter: '\u2744\uFE0F' }[seasonName];
    pill(210, 10, 160, 34, '#3A352C', '#5A5344');
    text(`${seasonIcon} ${seasonName} · Day ${world.dayOfSeason()}/7`, 290, 33, 13, PALETTE.hudText, 'center', FONT_SANS, 600);
    // 2-day forecast chips.
    pill(378, 10, 110, 34, '#3A352C', '#5A5344');
    text(`${WEATHER_ICON[s.weather]} ${WEATHER_LABEL[s.weather]}`, 433, 33, 12, PALETTE.hudText, 'center');
    pill(494, 10, 110, 34, '#3A352C', '#5A5344');
    text(`\u2192 ${WEATHER_ICON[s.weatherTomorrow]} ${WEATHER_LABEL[s.weatherTomorrow]}`, 549, 33, 12, '#B8CED8', 'center');
    // Invasion warning chip.
    if (s.invasionWarn || s.invasion.active) {
      const label = s.invasion.active ? 'SWARM!' : 'SWARM TOMORROW';
      pill(610, 10, 120, 34, PALETTE.crimson, '#8A2A26');
      text(`\u26A0 ${label}`, 670, 33, 12, '#FFFFFF', 'center', FONT_SANS, 600);
    }
    // Resource pills.
    const pills = [
      [`\u{1FA99} ${Math.round(s.gold)}g`, '#D49A2A'],
      [`\u{1F4A7} ${s.water}/${world.waterCap()}`, '#3A86A8'],
      [`\u{1F331} ${s.compost}`, '#6D8B3A'],
      [`\u{1F33F} ${world.herbariumCount()}/24`, '#7B4B94'],
    ];
    let px = 736;
    for (const [label, color] of pills) {
      const w = 30 + label.length * 7.2;
      pill(px, 10, w, 34, '#3A352C', '#5A5344');
      text(label, px + w / 2, 33, 13, color, 'center', FONT_SANS, 600);
      px += w + 6;
    }
    // Live Ribbon Meter.
    const ribbon = world.ribbonNow();
    const rx = 1040;
    pill(rx, 10, 130, 34, ribbon.tier.color, '#5A5344');
    text(`\u{1F3C5} ${ribbon.total} · ${ribbon.tier.short}`, rx + 65, 33, 11, '#FFFFFF', 'center', FONT_SANS, 600);
    // Speed controls.
    const speeds = [['II', 0], ['1\u00D7', 1], ['2\u00D7', 2]];
    let sx = 1178;
    for (const [label, v] of speeds) {
      pill(sx, 10, 30, 34, s.speed === v ? PALETTE.gold : '#3A352C', '#5A5344');
      text(label, sx + 15, 33, 12, s.speed === v ? '#2E2A22' : PALETTE.hudText, 'center', FONT_SANS, 600);
      sx += 34;
    }
    // End Day button — moved into the ticker row (see drawTicker) to keep the
    // HUD readable; the HUD keeps speed only.
  }

  function drawTicker(world) {
    const s = world.state;
    const msg = s.events[0] || 'Welcome to Briarglass Terraces — plant your first seeds.';
    pill(321, 60, 560, 26, PALETTE.parchment, PALETTE.border);
    text(`\u{1F4DC} ${msg}`, 601, 78, 12, PALETTE.ink, 'center');
    pill(889, 60, 64, 26, PALETTE.gold, '#B07840');
    text('End Day', 921, 78, 12, '#2E2A22', 'center', FONT_SANS, 600);
  }

  // ---- workbench ----
  const TOOLS = [
    { id: 'trowel', icon: '\u{1FA8F}', label: 'Trowel', key: '1' },
    { id: 'can', icon: '\u{1F6B0}', label: 'Watering Can', key: '2' },
    { id: 'shears', icon: '\u2702\uFE0F', label: 'Shears', key: '3' },
    { id: 'net', icon: '\u{1F578}\uFE0F', label: 'Pest Net', key: '4' },
    { id: 'scoop', icon: '\u{1F331}', label: 'Compost Scoop', key: '5' },
    { id: 'press', icon: '\u{1F5DC}\uFE0F', label: 'Seed Press', key: '6' },
    { id: 'neem', icon: '\u{1F32B}\uFE0F', label: 'Neem Spray', key: '7' },
    { id: 'ladybug', icon: '\u{1F41E}', label: 'Ladybug Jar', key: '8' },
    { id: 'cloche', icon: '\u{1F9CA}', label: 'Glass Cloche', key: '9' },
  ];

  function drawWorkbench(world) {
    const s = world.state;
    ctx.fillStyle = '#D8CDB2';
    ctx.fillRect(0, 636, FIELD.width, 84);
    ctx.fillStyle = PALETTE.border;
    ctx.fillRect(0, 636, FIELD.width, 1);
    let x = 12;
    for (const tool of TOOLS) {
      const active = s.tool === tool.id;
      const locked = tool.id === 'press' && !s.upgrades.press;
      const count = tool.id === 'neem' ? (s.supplies.neem || 0)
        : tool.id === 'ladybug' ? (s.supplies.ladybug || 0)
        : tool.id === 'cloche' ? (s.supplies.cloche || 0) : null;
      pill(x, 648, 76, 60, active ? PALETTE.gold : PALETTE.parchment, active ? '#B07840' : PALETTE.border);
      ctx.globalAlpha = locked ? 0.45 : 1;
      text(tool.icon, x + 38, 674, 18, PALETTE.ink, 'center');
      text(tool.label, x + 38, 692, 9, active ? '#2E2A22' : PALETTE.ink, 'center', FONT_SANS, 600);
      text(count === null ? `[${tool.key}]` : `[${tool.key}] \u00D7${count}`, x + 38, 703, 9, PALETTE.moss, 'center');
      ctx.globalAlpha = 1;
      x += 80;
    }
    // Seed pouch selector.
    const SHORT = { radish: 'Radish', lettuce: 'Lettuce', pea: 'Sugar Pea', daisy: 'Sun-Daisy', carrot: 'Carrot', tomato: 'Tomato', lavender: 'Lavender', corn: 'Sweetcorn', strawberry: 'Strawberry', pumpkin: 'Pumpkin', turnip: 'Turnip', saffron: 'Saffron', orchid: 'Orchid', melon: 'Melon', delphinium: 'Delphinium', dahlia: 'Dahlia', hellebore: 'Hellebore', moonribbon: 'Moonribbon', poppy: 'Poppy', salvia: 'Salvia', 'rose-radish': 'Rose-Radish', 'sun-lavender': 'Sun-Lavender', 'cinder-pumpkin': 'Cinder-Glow', 'frost-orchid': 'Frost-Orchid' };
    const owned = CROPS.filter((c) => !c.hybrid && (s.seeds[c.id] || 0) > 0);
    text('SEED POUCH', 748, 660, 11, PALETTE.moss, 'left', FONT_SANS, 600);
    let sx = 748;
    for (const crop of owned.slice(0, 4)) {
      const active = s.seedSel === crop.id;
      pill(sx, 664, 76, 44, active ? '#FFFFFF' : PALETTE.parchment, active ? PALETTE.gold : PALETTE.border);
      text('\u{1F33F}', sx + 12, 694, 14, crop.fruit, 'left');
      text(SHORT[crop.id] || crop.name, sx + 30, 684, 8, PALETTE.ink, 'left', FONT_SANS, 600);
      text(`\u00D7${s.seeds[crop.id]} · ${crop.sell}g`, sx + 30, 700, 10, PALETTE.moss, 'left');
      sx += 80;
    }
    if (owned.length === 0) text('No seeds — visit the Apothecary.', 748, 690, 12, PALETTE.alert, 'left');
    // Fertilizer selector + crate summary.
    const fert = FERTILIZERS.find((f) => f.id === s.fertSel);
    text('FERTILIZER', 1080, 660, 11, PALETTE.moss, 'left', FONT_SANS, 600);
    text(`${fert.name} \u00D7${s.fertSel === 'compost' ? s.compost : (s.fert[s.fertSel] || 0)}`, 1080, 680, 12, PALETTE.ink, 'left', FONT_SANS, 600);
    text(`Harvest crate: ${world.crateCount()} crops`, 1080, 700, 12, PALETTE.moss, 'left');
    // Drawer buttons.
    pill(16, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F6D2} Apothecary (B)', 91, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(174, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F4E6} Market (M)', 249, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(332, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F33F} Almanac (H)', 407, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(490, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F3C5} Show Report (R)', 565, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
  }

  // ---- drawers ----
  function drawDrawer(world) {
    const s = world.state;
    if (!s.drawer) return;
    ctx.fillStyle = 'rgba(36,41,34,0.35)';
    ctx.fillRect(0, 54, FIELD.width, 582);
    const dx = FIELD.width - 400;
    pill(dx, 54, 400, 582, PALETTE.parchment, PALETTE.border);
    text('\u2715', dx + 372, 84, 18, PALETTE.ink, 'center', FONT_SANS, 600);
    if (s.drawer === 'shop') drawShop(world, dx);
    else if (s.drawer === 'market') drawMarket(world, dx);
    else if (s.drawer === 'herbarium') drawHerbarium(world, dx);
    else if (s.drawer === 'report') drawReport(world, dx);
  }

  function drawShop(world, dx) {
    const s = world.state;
    text('APOTHECARY', dx + 20, 88, 20, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`${Math.round(s.gold)}g in purse`, dx + 20, 108, 13, PALETTE.moss, 'left');
    const tabs = [['seeds', 'Seeds'], ['fert', 'Fertilizers'], ['upgrades', 'Upgrades'], ['tools', 'Tools']];
    let tx = dx + 20;
    for (const [id, label] of tabs) {
      pill(tx, 120, 86, 30, s.shopTab === id ? PALETTE.gold : PALETTE.linen, PALETTE.border);
      text(label, tx + 43, 140, 12, s.shopTab === id ? '#2E2A22' : PALETTE.ink, 'center', FONT_SANS, 600);
      tx += 92;
    }
    let y = 164;
    if (s.shopTab === 'seeds') {
      const list = CROPS.filter((c) => !c.hybrid);
      for (let i = 0; i < list.length; i += 1) {
        const crop = list[i];
        const ry = 164 + (i - (s.shopScroll || 0)) * 52;
        if (ry < 164 || ry + 48 > 620) continue;
        const unlocked = tierUnlocked(crop.tier, world.herbariumCount(), world.hasHeater());
        const rare = RARE_IDS.includes(crop.id);
        pill(dx + 16, ry, 368, 48, unlocked ? '#FFFFFF' : PALETTE.linen, rare ? PALETTE.teal : PALETTE.border);
        ctx.fillStyle = crop.fruit;
        ctx.beginPath();
        ctx.arc(dx + 40, ry + 24, 11, 0, Math.PI * 2);
        ctx.fill();
        text(crop.name, dx + 58, ry + 19, 13, unlocked ? PALETTE.ink : PALETTE.moss, 'left', FONT_SANS, 600);
        text(`${crop.latin} · ${crop.grow}d · ${crop.sell}g${rare ? ' · CONSERVATORY RARE' : ''}`, dx + 58, ry + 38, 10, rare ? PALETTE.teal : PALETTE.moss, 'left');
        text(unlocked ? `${crop.seed}g` : 'LOCKED', dx + 360, ry + 28, 13, unlocked ? PALETTE.gold : PALETTE.alert, 'right', FONT_SANS, 600);
        if (!unlocked) text(tierUnlockText(crop.tier), dx + 58, ry + 46, 10, PALETTE.alert, 'left');
      }
      pill(dx + 16, 592, 60, 28, PALETTE.linen, PALETTE.border);
      text('\u25B2', dx + 46, 611, 12, PALETTE.ink, 'center', FONT_SANS, 600);
      pill(dx + 84, 592, 60, 28, PALETTE.linen, PALETTE.border);
      text('\u25BC', dx + 114, 611, 12, PALETTE.ink, 'center', FONT_SANS, 600);
      text('scroll the seed list', dx + 160, 611, 12, PALETTE.moss, 'left');
    } else if (s.shopTab === 'fert') {
      for (const fert of FERTILIZERS) {
        pill(dx + 16, y, 368, 52, '#FFFFFF', PALETTE.border);
        text(fert.name, dx + 60, y + 20, 13, PALETTE.ink, 'left', FONT_SANS, 600);
        text(fert.desc, dx + 60, y + 40, 11, PALETTE.moss, 'left');
        const have = fert.id === 'compost' ? s.compost : (s.fert[fert.id] || 0);
        text(`${fert.cost}g · have ${have}`, dx + 360, y + 30, 12, PALETTE.gold, 'right', FONT_SANS, 600);
        y += 58;
      }
      text('Click a fertilizer to buy one. Click the scoop', dx + 20, y + 20, 12, PALETTE.moss, 'left');
      text('in the workbench to choose which one to apply.', dx + 20, y + 38, 12, PALETTE.moss, 'left');
    } else if (s.shopTab === 'tools') {
      for (const sup of SUPPLIES) {
        pill(dx + 16, y, 368, 52, '#FFFFFF', PALETTE.border);
        text(sup.name, dx + 60, y + 20, 13, PALETTE.ink, 'left', FONT_SANS, 600);
        text(sup.desc, dx + 60, y + 40, 11, PALETTE.moss, 'left');
        text(`${sup.cost}g · have ${s.supplies[sup.id] || 0}`, dx + 360, y + 30, 12, PALETTE.gold, 'right', FONT_SANS, 600);
        y += 58;
      }
      text('Cloches & Shade Nets go straight onto the', dx + 20, y + 20, 12, PALETTE.moss, 'left');
      text('selected bed; Ladybug Jars & Neem are used', dx + 20, y + 38, 12, PALETTE.moss, 'left');
      text('from the workbench (keys 7 / 8).', dx + 20, y + 56, 12, PALETTE.moss, 'left');
    } else {
      for (const up of UPGRADES) {
        if (y + 52 > 628) break;
        const owned = up.id === 'sprinklers' ? s.upgrades.sprinklers : s.upgrades[up.id];
        const done = up.id === 'sprinklers' ? s.upgrades.sprinklers >= 6 : !!owned;
        pill(dx + 16, y, 368, 52, done ? PALETTE.linen : '#FFFFFF', PALETTE.border);
        text(up.name, dx + 60, y + 19, 13, done ? PALETTE.moss : PALETTE.ink, 'left', FONT_SANS, 600);
        text(up.desc, dx + 60, y + 38, 11, PALETTE.moss, 'left');
        text(done ? 'INSTALLED' : `${up.cost}g`, dx + 360, y + 28, 12, done ? PALETTE.compost : PALETTE.gold, 'right', FONT_SANS, 600);
        y += 56;
      }
      text('Clearing permits: click any briar bed.', dx + 20, 620, 12, PALETTE.moss, 'left');
    }
  }

  function drawMarket(world, dx) {
    const s = world.state;
    text('CONSERVATORY MARKET STALL', dx + 20, 88, 19, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`${Math.round(s.gold)}g in purse · ${world.season()} demand`, dx + 20, 108, 12, PALETTE.moss, 'left');
    const tabs = [['crate', 'Sell Harvest'], ['orders', 'Seasonal Orders']];
    let tx = dx + 20;
    for (const [id, label] of tabs) {
      pill(tx, 120, 172, 30, s.marketTab === id ? PALETTE.gold : PALETTE.linen, PALETTE.border);
      text(label, tx + 86, 140, 12, s.marketTab === id ? '#2E2A22' : PALETTE.ink, 'center', FONT_SANS, 600);
      tx += 180;
    }
    if (s.marketTab === 'crate') {
      let y = 164;
      let any = false;
      for (const id of Object.keys(s.crate)) {
        const crop = CROP_BY_ID[id];
        for (let stars = 1; stars <= 3; stars += 1) {
          const n = s.crate[id][stars] || 0;
          if (n === 0) continue;
          any = true;
          const price = s.market.prices[id];
          const unit = Math.round(crop.sell * { 1: 1, 2: 1.35, 3: 1.8 }[stars] * (price ? price.mult : 1));
          pill(dx + 16, y, 368, 44, '#FFFFFF', PALETTE.border);
          ctx.fillStyle = crop.fruit;
          ctx.beginPath();
          ctx.arc(dx + 38, y + 22, 9, 0, Math.PI * 2);
          ctx.fill();
          text(`${crop.name} ${'\u2605'.repeat(stars)}`, dx + 54, y + 18, 12, PALETTE.ink, 'left', FONT_SANS, 600);
          const demand = price ? price.demand : 'Steady';
          const arrow = price && price.trend === 'up' ? '\u2191' : price && price.trend === 'down' ? '\u2193' : '\u2192';
          const dcolor = demand === 'Scarce' ? PALETTE.compost : demand === 'Glut' ? PALETTE.amber : PALETTE.moss;
          text(`${demand} ${arrow} · \u00D7${n} · ${unit}g each`, dx + 54, y + 36, 11, dcolor, 'left');
          text('SELL', dx + 360, y + 28, 12, PALETTE.gold, 'right', FONT_SANS, 600);
          y += 50;
          if (y > 560) break;
        }
      }
      if (!any) {
        text('The crate is empty — harvest ripe crops', dx + 20, 180, 13, PALETTE.moss, 'left');
        text('with the shears (or click them with the trowel).', dx + 20, 200, 13, PALETTE.moss, 'left');
      }
      pill(dx + 16, 576, 368, 40, PALETTE.gold, '#B07840');
      text(`SELL ALL (${world.crateCount()} crops)`, dx + 200, 601, 14, '#2E2A22', 'center', FONT_SANS, 600);
    } else {
      let y = 164;
      s.market.orders.forEach((order, i) => {
        const prog = orderProgress(order, s.crate);
        pill(dx + 16, y, 368, 96, order.done ? PALETTE.linen : '#FFFFFF', PALETTE.border);
        text(order.name, dx + 28, y + 22, 14, order.done ? PALETTE.moss : PALETTE.ink, 'left', FONT_SERIF, 600);
        order.items.forEach((item, k) => {
          const crop = CROP_BY_ID[item.crop];
          const have = Math.min(item.n, ((s.crate[item.crop] || { 1: 0, 2: 0, 3: 0 })[1] || 0) + ((s.crate[item.crop] || { 1: 0, 2: 0, 3: 0 })[2] || 0) + ((s.crate[item.crop] || { 1: 0, 2: 0, 3: 0 })[3] || 0));
          text(`${have >= item.n ? '\u2713' : '\u25CB'} ${crop.name} ${have}/${item.n}`, dx + 28, y + 42 + k * 16, 12, have >= item.n ? PALETTE.compost : PALETTE.ink, 'left');
        });
        text(`Reward: ${order.reward}g${order.rewardItem ? ` + 1 ${order.rewardItem}` : ''}`, dx + 28, y + 42 + order.items.length * 16, 12, PALETTE.gold, 'left', FONT_SANS, 600);
        if (!order.done) {
          pill(dx + 240, y + 60, 128, 28, prog.complete ? PALETTE.teal : PALETTE.linen, PALETTE.border);
          text(prog.complete ? 'DELIVER ORDER' : `${prog.have}/${prog.need}`, dx + 304, y + 79, 12, prog.complete ? '#FFFFFF' : PALETTE.moss, 'center', FONT_SANS, 600);
        } else {
          text('DELIVERED \u2713', dx + 304, y + 79, 12, PALETTE.compost, 'center', FONT_SANS, 600);
        }
        y += 104;
      });
      text('Orders refresh each season. Selling >3 of one', dx + 20, 600, 12, PALETTE.moss, 'left');
      text('species in a season pushes it toward Glut.', dx + 20, 618, 12, PALETTE.moss, 'left');
    }
  }

  function drawHerbarium(world, dx) {
    const s = world.state;
    text('BRIARGLASS BOTANICAL ALMANAC', dx + 20, 88, 18, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`${world.herbariumCount()}/24 species bloomed`, dx + 20, 108, 13, PALETTE.moss, 'left');
    const sel = CROP_BY_ID[s.almanacSel] || CROPS[0];
    // Specimen plate: 5 growth stages side by side.
    pill(dx + 16, 122, 368, 96, '#FFFFFF', PALETTE.border);
    text(sel.name, dx + 28, 146, 14, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(sel.latin, dx + 28, 164, 11, PALETTE.moss, 'left', FONT_SERIF, 400);
    for (let stage = 0; stage < 5; stage += 1) {
      drawCrop(sel, stage, dx + 60 + stage * 68, 196, 0.62, 1.5, null);
      text(['Seed', 'Sprout', 'Leaf', 'Bud', 'Bloom'][stage], dx + 60 + stage * 68, 214, 9, PALETTE.moss, 'center');
    }
    text(`${sel.seasons.join(' / ')} · ${sel.grow}d · base ${sel.sell}g`, dx + 28, 236, 11, PALETTE.ink, 'left');
    text(sel.note, dx + 28, 254, 11, PALETTE.moss, 'left');
    let y = 272;
    for (const crop of CROPS) {
      if (y + 34 > 620) break;
      const found = s.herbarium.includes(crop.id);
      const active = s.almanacSel === crop.id;
      pill(dx + 16, y, 368, 34, active ? '#FFFFFF' : found ? '#FFFFFF' : PALETTE.linen, active ? PALETTE.teal : PALETTE.border);
      if (found) {
        ctx.fillStyle = crop.fruit;
        ctx.beginPath();
        ctx.arc(dx + 34, y + 17, 8, 0, Math.PI * 2);
        ctx.fill();
        text(crop.name, dx + 50, y + 15, 12, PALETTE.ink, 'left', FONT_SANS, 600);
        text(`${crop.latin}${RARE_IDS.includes(crop.id) ? ' · RARE' : ''}`, dx + 50, y + 29, 10, RARE_IDS.includes(crop.id) ? PALETTE.teal : PALETTE.moss, 'left');
        text('\u2713', dx + 360, y + 22, 13, PALETTE.compost, 'right', FONT_SANS, 600);
      } else {
        text('? ? ?', dx + 34, y + 22, 12, PALETTE.moss, 'left', FONT_SERIF, 600);
        text(crop.hybrid ? `Hybrid — ${crop.note}` : `Tier ${crop.tier} · ${crop.seasons.join('/')}`, dx + 52, y + 22, 11, PALETTE.moss, 'left');
      }
      y += 38;
    }
  }

  function drawReport(world, dx) {
    const s = world.state;
    const rep = s.report || { season: world.season(), ribbon: world.ribbonNow(), revenue: s.seasonEarned, orders: s.ordersDone, prize: 0, endingGold: s.gold };
    const ribbon = rep.ribbon;
    text('GLASSHOUSE SHOW — SEASON REPORT', dx + 20, 88, 17, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`${rep.season} · judged at the close of Day 7`, dx + 20, 108, 12, PALETTE.moss, 'left');
    // Hero ribbon badge.
    pill(dx + 16, 122, 368, 84, ribbon.tier.color, ribbon.tier.color);
    text('\u{1F3C5}', dx + 60, 178, 40, '#FFFFFF', 'center');
    text(`${ribbon.total} / 100`, dx + 110, 162, 26, '#FFFFFF', 'left', FONT_SERIF, 600);
    text(ribbon.tier.name, dx + 110, 188, 14, '#FFFFFF', 'left', FONT_SANS, 600);
    // Rubric bars.
    const rows = [
      ['Bloom Density', ribbon.density, 30],
      ['Species Harmony', ribbon.harmony, 25],
      ['Specimen Rarity & Quality', ribbon.rarity, 25],
      ['Weather & Pest Stewardship', ribbon.stewardship, 20],
    ];
    let y = 226;
    for (const [label, value, max] of rows) {
      text(label, dx + 20, y, 12, PALETTE.ink, 'left', FONT_SANS, 600);
      text(`${value}/${max}`, dx + 360, y, 12, PALETTE.ink, 'right', FONT_SANS, 600);
      ctx.fillStyle = '#E7E1D3';
      ctx.fillRect(dx + 20, y + 6, 340, 8);
      ctx.fillStyle = ribbon.tier.color;
      ctx.fillRect(dx + 20, y + 6, 340 * (value / max), 8);
      y += 34;
    }
    for (const b of ribbon.bonuses) {
      pill(dx + 20, y, 200, 26, PALETTE.parchment, PALETTE.border);
      text(b, dx + 120, y + 18, 11, PALETTE.gold, 'center', FONT_SANS, 600);
      y += 32;
    }
    // Economy strip.
    pill(dx + 16, y + 6, 368, 64, '#FFFFFF', PALETTE.border);
    text(`Harvest revenue ${Math.round(rep.revenue)}g · Orders ${rep.orders} · Prize +${rep.prize}g`, dx + 200, y + 30, 12, PALETTE.ink, 'center', FONT_SANS, 600);
    text(`Ending treasury: ${Math.round(rep.endingGold)}g`, dx + 200, y + 52, 12, PALETTE.moss, 'center');
    // Footer actions.
    pill(dx + 16, 576, 176, 40, PALETTE.teal, PALETTE.teal);
    text('Begin Next Season', dx + 104, 601, 13, '#FFFFFF', 'center', FONT_SANS, 600);
    pill(dx + 200, 576, 184, 40, PALETTE.parchment, PALETTE.border);
    text('Download Postcard (PNG)', dx + 292, 601, 13, PALETTE.ink, 'center', FONT_SANS, 600);
  }

  // ---- title overlay ----
  function drawTitle(world) {
    const s = world.state;
    ctx.fillStyle = 'rgba(36,41,34,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    pill(360, 110, 560, 480, PALETTE.parchment, PALETTE.border);
    text('BRIARGLASS TERRACES', 640, 178, 38, PALETTE.ink, 'center', FONT_SERIF, 600);
    text('v2: Conservatory Market & Glasshouse Show', 640, 208, 16, PALETTE.teal, 'center', FONT_SERIF, 400);
    text('Cultivate 24 rare heirloom botanicals through shifting', 640, 244, 14, PALETTE.ink, 'center');
    text('weather and sudden pest blights, trade fresh harvests', 640, 266, 14, PALETTE.ink, 'center');
    text('at the terrace market — and win the Royal Glasshouse', 640, 288, 14, PALETTE.ink, 'center');
    text('Ribbon Show.', 640, 310, 14, PALETTE.ink, 'center');
    pill(490, 336, 300, 46, PALETTE.teal, PALETTE.teal);
    text('Enter Terrace', 640, 365, 17, '#FFFFFF', 'center', FONT_SANS, 600);
    pill(490, 392, 300, 46, PALETTE.parchment, PALETTE.border);
    text('Quick Showcase Demo', 640, 421, 16, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(490, 448, 300, 46, PALETTE.parchment, PALETTE.border);
    text('Seeded Challenge (BT-2026-SPR)', 640, 477, 15, PALETTE.ink, 'center', FONT_SANS, 600);
    if (s.hasSave) {
      pill(490, 504, 300, 46, PALETTE.parchment, PALETTE.border);
      text('Continue Estate', 640, 533, 16, PALETTE.ink, 'center', FONT_SANS, 600);
    }
    const best = s.bestRibbon || 0;
    text(`Best Ribbon: ${best}/100 · Species discovered: ${world.herbariumCount()}/24`, 640, 576, 12, PALETTE.moss, 'center');
  }

  function drawVictory(world) {
    const s = world.state;
    if (!s.victory) return;
    ctx.fillStyle = 'rgba(36,41,34,0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    pill(390, 200, 500, 300, PALETTE.parchment, PALETTE.border);
    text('\u{1F389} GLASSHOUSE RIBBON CEREMONY \u{1F389}', 640, 260, 24, PALETTE.ink, 'center', FONT_SERIF, 600);
    text('All 24 specimens of the Royal Herbarium', 640, 300, 15, PALETTE.ink, 'center');
    text('are pressed. You are the Grand Botanist', 640, 324, 15, PALETTE.ink, 'center');
    text('of Alderwick Hollow!', 640, 348, 15, PALETTE.ink, 'center');
    text(`Harvests: ${s.harvests} · Best gold: ${Math.round(s.bestGold)}g`, 640, 392, 14, PALETTE.moss, 'center');
    pill(520, 420, 240, 44, PALETTE.gold, '#B07840');
    text('Keep Gardening', 640, 448, 16, '#2E2A22', 'center', FONT_SANS, 600);
  }

  function drawToast(world) {
    const s = world.state;
    if (!s.toast) return;
    pill(880, 596, 380, 32, 'rgba(46,42,34,0.92)', '#5A5344');
    text(s.toast, 1070, 617, 13, PALETTE.hudText, 'center');
  }

  function drawPopups(world) {
    const s = world.state;
    for (const p of s.popups) {
      const r = plotRect(p.plot);
      const y = r.y + 18 - p.age * 30;
      ctx.globalAlpha = Math.max(0, 1 - p.age / 2.2);
      text(p.text, r.x + r.w / 2, y, 14, p.color, 'center', FONT_SANS, 600);
      ctx.globalAlpha = 1;
    }
  }

  /** Paint one frame. `screen` is 'title' or 'play'; `t` is the animation clock. */
  function draw(world, screen, t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2E2A22';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const hideHud = world.state.hideHud;
    if (!hideHud) drawHud(world);
    drawGarden(world, t);
    if (!hideHud) drawTicker(world);
    if (!hideHud) drawWorkbench(world);
    drawPopups(world);
    if (!hideHud) drawDrawer(world);
    if (!hideHud) drawToast(world);
    if (screen === SCREEN_TITLE) drawTitle(world);
    drawVictory(world);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, plotRect, stageOf };
}

// ---- hit regions: pure geometry, shared by input handling ----
export function hitRegions(world) {
  const s = world.state;
  const regions = [];
  for (let i = 0; i < PLOT_COUNT; i += 1) {
    const r = plotRect(i);
    regions.push({ id: `plot:${i}`, x: r.x, y: r.y, w: r.w, h: r.h });
  }
  regions.push({ id: 'barrel', x: 40, y: 180, w: 84, h: 110 });
  regions.push({ id: 'stall', x: 1120, y: 520, w: 140, h: 84 });
  // HUD: ribbon meter + speed controls; End Day lives in the ticker row.
  regions.push({ id: 'ribbon', x: 1040, y: 10, w: 130, h: 34 });
  regions.push({ id: 'speed:0', x: 1178, y: 10, w: 30, h: 34 });
  regions.push({ id: 'speed:1', x: 1212, y: 10, w: 30, h: 34 });
  regions.push({ id: 'speed:2', x: 1246, y: 10, w: 30, h: 34 });
  regions.push({ id: 'endday', x: 889, y: 60, w: 64, h: 26 });
  // Workbench tools (9).
  const toolIds = ['trowel', 'can', 'shears', 'net', 'scoop', 'press', 'neem', 'ladybug', 'cloche'];
  toolIds.forEach((id, i) => regions.push({ id: `tool:${id}`, x: 12 + i * 80, y: 648, w: 76, h: 60 }));
  // Seed pouch packets.
  const owned = CROPS.filter((c) => !c.hybrid && (s.seeds[c.id] || 0) > 0).slice(0, 4);
  owned.forEach((crop, i) => regions.push({ id: `seed:${crop.id}`, x: 748 + i * 80, y: 664, w: 76, h: 44 }));
  regions.push({ id: 'fertcycle', x: 1080, y: 664, w: 180, h: 44 });
  // Drawer buttons.
  regions.push({ id: 'drawer:shop', x: 16, y: 600, w: 150, h: 30 });
  regions.push({ id: 'drawer:market', x: 174, y: 600, w: 150, h: 30 });
  regions.push({ id: 'drawer:herbarium', x: 332, y: 600, w: 150, h: 30 });
  regions.push({ id: 'drawer:report', x: 490, y: 600, w: 150, h: 30 });
  // Inspector action buttons (when a planted plot is selected/hovered).
  const idx = s.hoverPlot >= 0 ? s.hoverPlot : s.selectedPlot;
  if (idx >= 0 && s.plots[idx] && s.plots[idx].cropId && !s.plots[idx].locked) {
    regions.push({ id: 'insp:harvest', x: 38, y: 558, w: 78, h: 22 });
    regions.push({ id: 'insp:cloche', x: 124, y: 558, w: 78, h: 22 });
    regions.push({ id: 'insp:uproot', x: 210, y: 558, w: 78, h: 22 });
  }
  // Title buttons.
  regions.push({ id: 'title:begin', x: 490, y: 336, w: 300, h: 46 });
  regions.push({ id: 'title:showcase', x: 490, y: 392, w: 300, h: 46 });
  regions.push({ id: 'title:challenge', x: 490, y: 448, w: 300, h: 46 });
  if (s.hasSave) regions.push({ id: 'title:continue', x: 490, y: 504, w: 300, h: 46 });
  if (s.victory) regions.push({ id: 'victory:ok', x: 520, y: 420, w: 240, h: 44 });
  // Drawer close + tabs + rows.
  if (s.drawer) {
    const dx = FIELD.width - 400;
    regions.push({ id: 'drawer:close', x: dx + 360, y: 66, w: 28, h: 28 });
    if (s.drawer === 'shop') {
      const tabs = ['seeds', 'fert', 'upgrades', 'tools'];
      tabs.forEach((tab, i) => regions.push({ id: `shoptab:${tab}`, x: dx + 20 + i * 92, y: 120, w: 86, h: 30 }));
      if (s.shopTab === 'seeds') {
        CROPS.filter((c) => !c.hybrid).forEach((crop, i) => {
          const ry = 164 + (i - (s.shopScroll || 0)) * 52;
          if (ry >= 164 && ry + 48 <= 620) regions.push({ id: `buyseed:${crop.id}`, x: dx + 16, y: ry, w: 368, h: 48 });
        });
        regions.push({ id: 'shopscroll:up', x: dx + 16, y: 592, w: 60, h: 28 });
        regions.push({ id: 'shopscroll:down', x: dx + 84, y: 592, w: 60, h: 28 });
      } else if (s.shopTab === 'fert') {
        FERTILIZERS.forEach((fert, i) => regions.push({ id: `buyfert:${fert.id}`, x: dx + 16, y: 164 + i * 58, w: 368, h: 52 }));
      } else if (s.shopTab === 'tools') {
        SUPPLIES.forEach((sup, i) => regions.push({ id: `buysupply:${sup.id}`, x: dx + 16, y: 164 + i * 58, w: 368, h: 52 }));
      } else {
        UPGRADES.forEach((up, i) => {
          if (164 + i * 56 + 52 <= 628) regions.push({ id: `buyup:${up.id}`, x: dx + 16, y: 164 + i * 56, w: 368, h: 52 });
        });
      }
    } else if (s.drawer === 'market') {
      regions.push({ id: 'markettab:crate', x: dx + 20, y: 120, w: 172, h: 30 });
      regions.push({ id: 'markettab:orders', x: dx + 200, y: 120, w: 172, h: 30 });
      if (s.marketTab === 'crate') {
        let y = 164;
        for (const id of Object.keys(s.crate)) {
          for (let stars = 1; stars <= 3; stars += 1) {
            const n = s.crate[id][stars] || 0;
            if (n === 0) continue;
            if (y <= 560) regions.push({ id: `sell:${id}:${stars}`, x: dx + 16, y, w: 368, h: 44 });
            y += 50;
          }
        }
        regions.push({ id: 'sellall', x: dx + 16, y: 576, w: 368, h: 40 });
      } else {
        s.market.orders.forEach((order, i) => {
          if (!order.done) regions.push({ id: `deliver:${i}`, x: dx + 240, y: 164 + i * 104 + 60, w: 128, h: 28 });
        });
      }
    } else if (s.drawer === 'herbarium') {
      CROPS.forEach((crop, i) => {
        const y = 272 + i * 38;
        if (y + 34 <= 620) regions.push({ id: `almanac:${crop.id}`, x: dx + 16, y, w: 368, h: 34 });
      });
    } else if (s.drawer === 'report') {
      regions.push({ id: 'report:next', x: dx + 16, y: 576, w: 176, h: 40 });
      regions.push({ id: 'report:postcard', x: dx + 200, y: 576, w: 184, h: 40 });
    }
  }
  return regions;
}
