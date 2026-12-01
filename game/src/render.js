// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred. All art is
// procedural canvas painting — no images, no network, no fonts fetched.
import { FIELD, FONT_SANS, FONT_SERIF, GRID, PALETTE } from './config.js';
import { CROPS, CROP_BY_ID, FERTILIZERS, RANKS, UPGRADES, hybridFor, tierUnlockText, tierUnlocked } from './crops.js';
import { neighboursOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';

const PLOT_W = GRID.w;
const PLOT_H = GRID.h;

function plotRect(i) {
  const row = Math.floor(i / 4);
  const col = i % 4;
  return { x: GRID.x + col * (PLOT_W + GRID.gap), y: GRID.y + row * (PLOT_H + GRID.gap), w: PLOT_W, h: PLOT_H };
}

function soilColor(plot) {
  if (plot.fertility > 70 && plot.moisture >= 35) return PALETTE.soilRich;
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
  let animT = 0;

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

  // ---- crop painting: 5 growth silhouettes, one per shape family ----
  function drawCrop(crop, stage, cx, cy, scale, t, plot) {
    const s = scale;
    const sway = Math.sin(t * 1.4 + cx * 0.05) * 2 * s;
    ctx.save();
    ctx.translate(cx + sway * 0.3, cy);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    if (stage === 0) {
      // Seed mound: ridged soil + wooden marker.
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
      // Cotyledon sprout: two tender leaves.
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
    // Stem.
    ctx.strokeStyle = '#3E7A3A';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, 10 * s);
    ctx.lineTo(0, -18 * s);
    ctx.stroke();
    if (crop.shape === 'tall') {
      // Sweetcorn: tall stalk with long leaves and a golden cob.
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
    } else if (crop.shape === 'spike') {
      // Lavender: slim spikes of purple buds.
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
      // Daisy / saffron / orchid: leafy base + bold blossom.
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
      // Pea vine: curling tendrils and pods.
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
      // Pumpkin / melon: broad leaves + round fruit on the soil.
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
      // Radish / carrot / turnip: leafy top + coloured root shoulders.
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
      // Bush / leafy: clustered foliage + fruit dots.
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
      // Ripe shimmer: golden pollen motes + gentle glow.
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
    const cy = rect.y + 18;
    if (plot.pest === 'aphid') {
      ctx.fillStyle = '#5C8A3C';
      for (let i = 0; i < 5; i += 1) {
        const a = t * 2 + i * 1.3;
        ctx.beginPath();
        ctx.arc(cx - 14 + i * 7 + Math.sin(a) * 1.5, cy + Math.cos(a) * 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      text('APHIDS', cx, cy + 16, 10, PALETTE.alert, 'center', FONT_SANS, 600);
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
      text('SLUG', cx, cy + 20, 10, PALETTE.alert, 'center', FONT_SANS, 600);
    } else if (plot.pest === 'blight') {
      ctx.strokeStyle = 'rgba(240,240,230,0.85)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(cx - 12 + i * 12, cy + 4, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      text('BLIGHT', cx, cy + 20, 10, PALETTE.alert, 'center', FONT_SANS, 600);
    } else if (plot.pest === 'bindweed') {
      ctx.strokeStyle = '#3E6B2A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rect.x + 8, rect.y + rect.h - 10);
      ctx.bezierCurveTo(cx - 20, cy, cx + 20, cy + 10, rect.x + rect.w - 8, rect.y + 12);
      ctx.stroke();
      text('BINDWEED', cx, cy + 16, 10, PALETTE.alert, 'center', FONT_SANS, 600);
    }
  }

  function drawCrow(plot, rect, t) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + 26 + Math.sin(t * 6) * 3;
    // Crimson warning ring with the remaining seconds.
    ctx.strokeStyle = PALETTE.alert;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, -Math.PI / 2, -Math.PI / 2 + (plot.crow.timer / 6) * Math.PI * 2);
    ctx.stroke();
    // Bird body.
    ctx.fillStyle = '#1E1E24';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 14, 8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy - 4);
    ctx.lineTo(cx + 22, cy - 2);
    ctx.lineTo(cx + 10, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#D49A2A';
    ctx.beginPath();
    ctx.arc(cx + 6, cy - 3, 1.6, 0, Math.PI * 2);
    ctx.fill();
    text('!', cx, cy - 30, 20, PALETTE.alert, 'center', FONT_SANS, 600);
  }

  // ---- the garden canvas ----
  function drawGarden(world, t) {
    const s = world.state;
    // Flagstone floor.
    ctx.fillStyle = PALETTE.floor;
    ctx.fillRect(0, 54, FIELD.width, 582);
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
    // Seasonal light tint.
    const tint = { Spring: PALETTE.springTint, Summer: PALETTE.summerTint, Autumn: PALETTE.autumnTint, Winter: PALETTE.winterTint }[world.season()];
    ctx.fillStyle = tint;
    ctx.globalAlpha = 0.1;
    ctx.fillRect(0, 54, FIELD.width, 582);
    ctx.globalAlpha = 1;
    // Weather particles outside the glass.
    if (s.weather === 'rain') {
      ctx.strokeStyle = 'rgba(58,134,168,0.7)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 24; i += 1) {
        const x = ((i * 97 + t * 60) % 1280);
        const y = 60 + ((i * 53 + t * 140) % 60);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 10);
        ctx.stroke();
      }
    } else if (s.weather === 'snow' || world.season() === 'Winter') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 30; i += 1) {
        const x = ((i * 113 + t * 18) % 1280);
        const y = 60 + ((i * 67 + t * 26) % 70);
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawProps(world, t);
    drawPlots(world, t);
    drawPollenRibbons(world, t);
    drawInspector(world);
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
    // Pollinator hive once built.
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
    // Heater once built.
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
    // Scarecrow in the garden centre once built.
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
    // Weather vane.
    text('\u{1F324} WEATHER VANE', 1198, 470, 11, PALETTE.ink, 'center', FONT_SANS, 600);
    text(`Today: ${s.weather} · Tomorrow: ${s.weatherTomorrow}`, 1198, 486, 11, PALETTE.moss, 'center');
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
    for (let i = 0; i < 16; i += 1) {
      const plot = s.plots[i];
      const r = plotRect(i);
      // Terracotta bed wall.
      roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
      ctx.fillStyle = plot.locked ? '#5C6650' : PALETTE.terracotta;
      ctx.fill();
      if (plot.locked) {
        // Briar overgrowth with a price tag.
        ctx.fillStyle = PALETTE.briar;
        roundRect(ctx, r.x, r.y, r.w, r.h, 6);
        ctx.fill();
        ctx.strokeStyle = '#4E5A42';
        ctx.lineWidth = 2;
        for (let k = 0; k < 5; k += 1) {
          ctx.beginPath();
          ctx.moveTo(r.x + 12 + k * 26, r.y + r.h - 8);
          ctx.quadraticCurveTo(r.x + 20 + k * 26, r.y + 30 + (k % 2) * 14, r.x + 30 + k * 26, r.y + 14);
          ctx.stroke();
        }
        const tier = [60, 100, 160, 240][Math.floor(i / 4) - 1] || 60;
        pill(r.x + r.w / 2 - 52, r.y + r.h / 2 - 13, 104, 26, PALETTE.parchment, PALETTE.border);
        text(`Clear briars · ${tier}g`, r.x + r.w / 2, r.y + r.h / 2 + 4, 12, PALETTE.ink, 'center', FONT_SANS, 600);
        continue;
      }
      // Soil.
      roundRect(ctx, r.x, r.y, r.w, r.h, 6);
      ctx.fillStyle = soilColor(plot);
      ctx.fill();
      // Soil furrows.
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 2;
      for (let k = 1; k < 4; k += 1) {
        ctx.beginPath();
        ctx.moveTo(r.x + 8, r.y + (k * r.h) / 4);
        ctx.lineTo(r.x + r.w - 8, r.y + (k * r.h) / 4);
        ctx.stroke();
      }
      // Parched cracks.
      if (plot.moisture < 15 && plot.cropId) {
        ctx.strokeStyle = 'rgba(60,30,10,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(r.x + 20, r.y + 20);
        ctx.lineTo(r.x + 40, r.y + 40);
        ctx.lineTo(r.x + 30, r.y + 60);
        ctx.stroke();
      }
      // Crop.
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
          ctx.moveTo(r.x + r.w / 2 - 10, r.y + r.h - 20);
          ctx.lineTo(r.x + r.w / 2, r.y + r.h - 52);
          ctx.lineTo(r.x + r.w / 2 + 10, r.y + r.h - 24);
          ctx.stroke();
          ctx.restore();
          text('WILTED', r.x + r.w / 2, r.y + 18, 10, PALETTE.alert, 'center', FONT_SANS, 600);
        } else {
          drawCrop(crop, stage, r.x + r.w / 2, r.y + r.h - 26, 1.15, t, plot);
        }
        // Growth + moisture meters at the bed foot.
        const gx = r.x + 10;
        const gy = r.y + r.h - 8;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(gx, gy, r.w - 20, 4);
        ctx.fillStyle = PALETTE.sprout;
        ctx.fillRect(gx, gy, (r.w - 20) * plot.growth, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(gx, gy - 7, r.w - 20, 3);
        ctx.fillStyle = PALETTE.water;
        ctx.fillRect(gx, gy - 7, (r.w - 20) * (plot.moisture / 100), 3);
        if (stage === 4) {
          text('\u2605 RIPE', r.x + r.w - 8, r.y + 16, 11, PALETTE.ripe, 'right', FONT_SANS, 600);
        }
      }
      // Hybrid seed glowing on the bed rim.
      if (plot.hybridSeed) {
        const hx = r.x + r.w - 18;
        const hy = r.y + 18;
        ctx.fillStyle = `rgba(123,75,148,${0.6 + Math.sin(t * 4) * 0.3})`;
        ctx.beginPath();
        ctx.arc(hx, hy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 12px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('\u2726', hx, hy + 4);
      }
      if (plot.pest) drawPest(plot, r, t);
      if (plot.crow) drawCrow(plot, r, t);
      // Selection ring.
      if (s.selectedPlot === i || s.hoverPlot === i) {
        ctx.strokeStyle = s.selectedPlot === i ? PALETTE.gold : 'rgba(212,154,42,0.5)';
        ctx.lineWidth = s.selectedPlot === i ? 3 : 2;
        roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 8);
        ctx.stroke();
      }
    }
  }

  function drawPollenRibbons(world, t) {
    const s = world.state;
    ctx.strokeStyle = 'rgba(123,75,148,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i += 1) {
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
        const my = Math.min(ay, by) - 26 - Math.sin(t * 2) * 3;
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
    const y = 396;
    const w = 280;
    const h = 184;
    pill(x, y, w, h, PALETTE.parchment, PALETTE.border);
    text('PLOT INSPECTOR', x + 14, y + 22, 12, PALETTE.moss, 'left', FONT_SANS, 600);
    if (idx < 0) {
      text('Hover a bed to inspect it.', x + 14, y + 50, 13, PALETTE.ink);
      text('Plant · water · harvest with', x + 14, y + 72, 13, PALETTE.moss);
      text('the tools below. Click the rain', x + 14, y + 92, 13, PALETTE.moss);
      text('barrel to refill your can.', x + 14, y + 112, 13, PALETTE.moss);
      return;
    }
    const plot = s.plots[idx];
    text(`Bed ${idx + 1} of 16`, x + 14, y + 50, 14, PALETTE.ink, 'left', FONT_SERIF, 600);
    if (plot.locked) {
      text('Tangled in briars.', x + 14, y + 74, 13, PALETTE.moss);
      text('Click to clear it for gold.', x + 14, y + 94, 13, PALETTE.moss);
      return;
    }
    if (!plot.cropId) {
      text('Empty bed — ready to plant.', x + 14, y + 74, 13, PALETTE.moss);
      text(`Moisture ${Math.round(plot.moisture)}% · Fertility ${Math.round(plot.fertility)}%`, x + 14, y + 96, 13, PALETTE.ink);
      if (plot.pest === 'bindweed') text('Bindweed! Snip it with shears.', x + 14, y + 118, 13, PALETTE.alert);
      return;
    }
    const crop = CROP_BY_ID[plot.cropId];
    const stage = stageOf(plot);
    const stageNames = ['Seed', 'Sprout', 'Foliage', 'Flowering', 'Ripe'];
    text(crop.name, x + 14, y + 74, 15, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(crop.latin, x + 14, y + 92, 12, PALETTE.moss, 'left', FONT_SERIF, 400);
    text(`${stageNames[Math.max(0, stage)]} · ${Math.round(plot.growth * 100)}% grown`, x + 14, y + 114, 13, PALETTE.ink);
    text(`Moisture ${Math.round(plot.moisture)}% · Fertility ${Math.round(plot.fertility)}%`, x + 14, y + 134, 13, PALETTE.ink);
    const threats = [];
    if (plot.pest) threats.push(plot.pest.toUpperCase());
    if (plot.wilted) threats.push('WILTED');
    if (plot.moisture < 15) threats.push('PARCHED');
    text(threats.length ? `Threat: ${threats.join(' · ')}` : 'Healthy — no threats.', x + 14, y + 154, 13, threats.length ? PALETTE.alert : PALETTE.compost);
    text(`Sell value \u2605\u2605\u2605 ${Math.round(crop.sell * 1.8)}g`, x + 14, y + 174, 12, PALETTE.moss);
  }

  // ---- HUD bar ----
  function drawHud(world) {
    const s = world.state;
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, FIELD.width, 54);
    const rank = RANKS[s.rank || 0];
    text(`\u{1F33F} ${rank.name}`, 16, 34, 15, PALETTE.hudText, 'left', FONT_SERIF, 600);
    // Season wheel.
    const seasonName = world.season();
    const seasonIcon = { Spring: '\u{1F338}', Summer: '\u2600\uFE0F', Autumn: '\u{1F342}', Winter: '\u2744\uFE0F' }[seasonName];
    pill(268, 10, 196, 34, '#3A352C', '#5A5344');
    text(`${seasonIcon} ${seasonName} · Day ${world.dayOfSeason()}/7`, 366, 33, 14, PALETTE.hudText, 'center', FONT_SANS, 600);
    // Weather badge + tomorrow.
    pill(472, 10, 150, 34, '#3A352C', '#5A5344');
    text(`${s.weather} · \u2192 ${s.weatherTomorrow}`, 547, 33, 13, PALETTE.hudText, 'center');
    // Resource pills.
    const pills = [
      [`\u{1FA99} ${Math.round(s.gold)}g`, '#D49A2A'],
      [`\u{1F4A7} ${s.water}/${world.waterCap()}`, '#3A86A8'],
      [`\u{1F331} ${s.compost}`, '#6D8B3A'],
      [`\u{1F33F} ${world.herbariumCount()}/18`, '#7B4B94'],
    ];
    let px = 640;
    for (const [label, color] of pills) {
      const w = 34 + label.length * 7.5;
      pill(px, 10, w, 34, '#3A352C', '#5A5344');
      text(label, px + w / 2, 33, 14, color, 'center', FONT_SANS, 600);
      px += w + 8;
    }
    // Speed controls.
    const speeds = [['II', 0], ['1\u00D7', 1], ['2\u00D7', 2]];
    let sx = 1050;
    for (const [label, v] of speeds) {
      pill(sx, 10, 34, 34, s.speed === v ? PALETTE.gold : '#3A352C', '#5A5344');
      text(label, sx + 17, 33, 13, s.speed === v ? '#2E2A22' : PALETTE.hudText, 'center', FONT_SANS, 600);
      sx += 40;
    }
    // End Day button.
    pill(1170, 10, 94, 34, PALETTE.gold, '#B07840');
    text('End Day \u23F0', 1217, 33, 13, '#2E2A22', 'center', FONT_SANS, 600);
  }

  function drawTicker(world) {
    const s = world.state;
    const msg = s.events[0] || 'Welcome to Briarglass Terraces — plant your first seeds.';
    pill(321, 60, 638, 26, PALETTE.parchment, PALETTE.border);
    text(`\u{1F4DC} ${msg}`, 640, 78, 12, PALETTE.ink, 'center');
  }

  // ---- workbench ----
  const TOOLS = [
    { id: 'trowel', icon: '\u{1FA8F}', label: 'Trowel', key: '1' },
    { id: 'can', icon: '\u{1F6B0}', label: 'Watering Can', key: '2' },
    { id: 'shears', icon: '\u2702\uFE0F', label: 'Shears', key: '3' },
    { id: 'net', icon: '\u{1F578}\uFE0F', label: 'Pest Net', key: '4' },
    { id: 'scoop', icon: '\u{1F331}', label: 'Compost Scoop', key: '5' },
    { id: 'press', icon: '\u{1F5DC}\uFE0F', label: 'Seed Press', key: '6' },
  ];

  function drawWorkbench(world) {
    const s = world.state;
    ctx.fillStyle = '#D8CDB2';
    ctx.fillRect(0, 636, FIELD.width, 84);
    ctx.fillStyle = PALETTE.border;
    ctx.fillRect(0, 636, FIELD.width, 1);
    let x = 16;
    for (const tool of TOOLS) {
      const active = s.tool === tool.id;
      const locked = tool.id === 'press' && !s.upgrades.press;
      pill(x, 648, 86, 60, active ? PALETTE.gold : PALETTE.parchment, active ? '#B07840' : PALETTE.border);
      ctx.globalAlpha = locked ? 0.45 : 1;
      text(tool.icon, x + 43, 676, 20, PALETTE.ink, 'center');
      text(tool.label, x + 43, 694, 10, active ? '#2E2A22' : PALETTE.ink, 'center', FONT_SANS, 600);
      text(`[${tool.key}]`, x + 43, 704, 9, PALETTE.moss, 'center');
      ctx.globalAlpha = 1;
      x += 94;
    }
    // Seed pouch selector.
    const SHORT = { radish: 'Radish', lettuce: 'Lettuce', pea: 'Sugar Pea', daisy: 'Sun-Daisy', carrot: 'Carrot', tomato: 'Tomato', lavender: 'Lavender', corn: 'Sweetcorn', strawberry: 'Strawberry', pumpkin: 'Pumpkin', turnip: 'Turnip', saffron: 'Saffron', orchid: 'Orchid', melon: 'Melon', 'rose-radish': 'Rose-Radish', 'sun-lavender': 'Sun-Lavender', 'cinder-pumpkin': 'Cinder-Glow', 'frost-orchid': 'Frost-Orchid' };
    const owned = CROPS.filter((c) => !c.hybrid && (s.seeds[c.id] || 0) > 0);
    text('SEED POUCH', 600, 660, 11, PALETTE.moss, 'left', FONT_SANS, 600);
    let sx = 600;
    for (const crop of owned.slice(0, 6)) {
      const active = s.seedSel === crop.id;
      pill(sx, 664, 76, 44, active ? '#FFFFFF' : PALETTE.parchment, active ? PALETTE.gold : PALETTE.border);
      text('\u{1F33F}', sx + 12, 694, 15, crop.fruit, 'left');
      text(SHORT[crop.id] || crop.name, sx + 30, 684, 8, PALETTE.ink, 'left', FONT_SANS, 600);
      text(`\u00D7${s.seeds[crop.id]} · ${crop.sell}g`, sx + 30, 700, 10, PALETTE.moss, 'left');
      sx += 80;
    }
    if (owned.length === 0) text('No seeds — visit the Apothecary.', 600, 690, 12, PALETTE.alert, 'left');
    // Fertilizer selector + crate summary.
    const fert = FERTILIZERS.find((f) => f.id === s.fertSel);
    text('FERTILIZER', 1080, 660, 11, PALETTE.moss, 'left', FONT_SANS, 600);
    text(`${fert.name} \u00D7${s.fertSel === 'compost' ? s.compost : (s.fert[s.fertSel] || 0)}`, 1080, 680, 12, PALETTE.ink, 'left', FONT_SANS, 600);
    text(`Harvest crate: ${world.crateCount()} crops`, 1080, 700, 12, PALETTE.moss, 'left');
    // Shop / Market buttons.
    pill(16, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F6D2} Apothecary (B)', 91, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(174, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F4E6} Market (M)', 249, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
    pill(332, 600, 150, 30, PALETTE.parchment, PALETTE.border);
    text('\u{1F33F} Herbarium (H)', 407, 620, 13, PALETTE.ink, 'center', FONT_SANS, 600);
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
  }

  function drawShop(world, dx) {
    const s = world.state;
    text('APOTHECARY', dx + 20, 88, 20, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`${Math.round(s.gold)}g in purse`, dx + 20, 108, 13, PALETTE.moss, 'left');
    const tabs = [['seeds', 'Seeds'], ['fert', 'Fertilizers'], ['upgrades', 'Upgrades']];
    let tx = dx + 20;
    for (const [id, label] of tabs) {
      pill(tx, 120, 108, 30, s.shopTab === id ? PALETTE.gold : PALETTE.linen, PALETTE.border);
      text(label, tx + 54, 140, 13, s.shopTab === id ? '#2E2A22' : PALETTE.ink, 'center', FONT_SANS, 600);
      tx += 116;
    }
    let y = 164;
    if (s.shopTab === 'seeds') {
      for (let i = 0; i < CROPS.filter((c) => !c.hybrid).length; i += 1) {
        const crop = CROPS.filter((c) => !c.hybrid)[i];
        const ry = 164 + (i - (s.shopScroll || 0)) * 58;
        if (ry < 164 || ry + 52 > 620) continue;
        const unlocked = tierUnlocked(crop.tier, world.herbariumCount(), world.hasHeater());
        pill(dx + 16, ry, 368, 52, unlocked ? '#FFFFFF' : PALETTE.linen, PALETTE.border);
        ctx.fillStyle = crop.fruit;
        ctx.beginPath();
        ctx.arc(dx + 40, ry + 26, 12, 0, Math.PI * 2);
        ctx.fill();
        text(crop.name, dx + 60, ry + 20, 13, unlocked ? PALETTE.ink : PALETTE.moss, 'left', FONT_SANS, 600);
        text(`${crop.latin} · ${crop.grow}d · ${crop.sell}g`, dx + 60, ry + 40, 11, PALETTE.moss, 'left');
        text(unlocked ? `${crop.seed}g` : 'LOCKED', dx + 360, ry + 30, 13, unlocked ? PALETTE.gold : PALETTE.alert, 'right', FONT_SANS, 600);
        if (!unlocked) text(tierUnlockText(crop.tier), dx + 60, ry + 50, 10, PALETTE.alert, 'left');
      }
      // Scroll buttons for the 14-row seed list.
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
    } else {
      for (const up of UPGRADES) {
        if (y + 52 > 628) break;
        const owned = up.id === 'sprinklers' ? s.upgrades.sprinklers : s.upgrades[up.id];
        const done = up.id === 'sprinklers' ? s.upgrades.sprinklers >= 4 : !!owned;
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
    text('HARVEST MARKET', dx + 20, 88, 20, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`Daily demand pays +40%: ${s.demand.map((id) => CROP_BY_ID[id].name).join(' · ')}`, dx + 20, 108, 12, PALETTE.gold, 'left', FONT_SANS, 600);
    let y = 128;
    let any = false;
    for (const id of Object.keys(s.crate)) {
      const crop = CROP_BY_ID[id];
      for (let stars = 1; stars <= 3; stars += 1) {
        const n = s.crate[id][stars] || 0;
        if (n === 0) continue;
        any = true;
        pill(dx + 16, y, 368, 44, '#FFFFFF', PALETTE.border);
        text(`${crop.name} ${'\u2605'.repeat(stars)}`, dx + 28, y + 28, 13, PALETTE.ink, 'left', FONT_SANS, 600);
        text(`\u00D7${n} · ${Math.round(crop.sell * { 1: 1, 2: 1.35, 3: 1.8 }[stars])}g each`, dx + 360, y + 28, 12, PALETTE.gold, 'right', FONT_SANS, 600);
        y += 50;
        if (y > 560) break;
      }
    }
    if (!any) {
      text('The crate is empty — harvest ripe crops', dx + 20, 160, 13, PALETTE.moss, 'left');
      text('with the shears (or click them with the trowel).', dx + 20, 180, 13, PALETTE.moss, 'left');
    }
    pill(dx + 16, 576, 368, 40, PALETTE.gold, '#B07840');
    text(`SELL ALL (${world.crateCount()} crops)`, dx + 200, 601, 14, '#2E2A22', 'center', FONT_SANS, 600);
  }

  function drawHerbarium(world, dx) {
    const s = world.state;
    text('ROYAL HERBARIUM', dx + 20, 88, 20, PALETTE.ink, 'left', FONT_SERIF, 600);
    text(`${world.herbariumCount()}/18 specimens pressed`, dx + 20, 108, 13, PALETTE.moss, 'left');
    let y = 126;
    for (const crop of CROPS) {
      const found = s.herbarium.includes(crop.id);
      pill(dx + 16, y, 368, 40, found ? '#FFFFFF' : PALETTE.linen, PALETTE.border);
      if (found) {
        ctx.fillStyle = crop.fruit;
        ctx.beginPath();
        ctx.arc(dx + 38, y + 20, 10, 0, Math.PI * 2);
        ctx.fill();
        text(crop.name, dx + 56, y + 18, 13, PALETTE.ink, 'left', FONT_SANS, 600);
        text(crop.latin, dx + 56, y + 34, 11, PALETTE.moss, 'left', FONT_SERIF, 400);
        text('\u2713', dx + 360, y + 26, 14, PALETTE.compost, 'right', FONT_SANS, 600);
      } else {
        text('? ? ?', dx + 38, y + 26, 13, PALETTE.moss, 'left', FONT_SERIF, 600);
        text(crop.hybrid ? `Hybrid — ${crop.note}` : `Tier ${crop.tier} · ${crop.seasons.join('/')}`, dx + 56, y + 26, 12, PALETTE.moss, 'left');
      }
      y += 46;
      if (y > 570) break;
    }
    text('Rewards at 4 / 8 / 12 / 15 / 18 specimens.', dx + 20, 600, 12, PALETTE.gold, 'left', FONT_SANS, 600);
  }

  // ---- title overlay ----
  function drawTitle(world) {
    const s = world.state;
    ctx.fillStyle = 'rgba(36,41,34,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    pill(340, 130, 600, 440, PALETTE.parchment, PALETTE.border);
    text('BRIARGLASS TERRACES', 640, 200, 40, PALETTE.ink, 'center', FONT_SERIF, 600);
    text('The Glasshouse of Alderwick Hollow', 640, 232, 17, PALETTE.moss, 'center', FONT_SERIF, 400);
    text('Restore the overgrown terraces. Rotate 18 heirloom', 640, 268, 14, PALETTE.ink, 'center');
    text('species through four seasons, tend the soil, shoo', 640, 290, 14, PALETTE.ink, 'center');
    text('the rooks — and complete the Royal Herbarium.', 640, 312, 14, PALETTE.ink, 'center');
    // Buttons.
    pill(490, 340, 300, 46, PALETTE.gold, '#B07840');
    text('Begin Restoration', 640, 369, 17, '#2E2A22', 'center', FONT_SANS, 600);
    pill(490, 396, 300, 46, PALETTE.parchment, PALETTE.border);
    text('Showcase Demo Garden', 640, 425, 16, PALETTE.ink, 'center', FONT_SANS, 600);
    if (s.hasSave) {
      pill(490, 452, 300, 46, PALETTE.parchment, PALETTE.border);
      text('Continue Estate', 640, 481, 16, PALETTE.ink, 'center', FONT_SANS, 600);
    }
    text('Plant & Tend  \u2192  Defend & Crossbreed  \u2192  Complete the Herbarium', 640, 528, 13, PALETTE.moss, 'center');
    text('16 beds · 18 species · 4 seasons · 8 brass upgrades', 640, 552, 12, PALETTE.moss, 'center');
  }

  function drawVictory(world) {
    const s = world.state;
    if (!s.victory) return;
    ctx.fillStyle = 'rgba(36,41,34,0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    pill(390, 200, 500, 300, PALETTE.parchment, PALETTE.border);
    text('\u{1F389} GLASSHOUSE RIBBON CEREMONY \u{1F389}', 640, 260, 24, PALETTE.ink, 'center', FONT_SERIF, 600);
    text('All 18 specimens of the Royal Herbarium', 640, 300, 15, PALETTE.ink, 'center');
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
      const y = r.y + 20 - p.age * 30;
      ctx.globalAlpha = Math.max(0, 1 - p.age / 2.2);
      text(p.text, r.x + r.w / 2, y, 15, p.color, 'center', FONT_SANS, 600);
      ctx.globalAlpha = 1;
    }
  }

  /** Paint one frame. `screen` is 'title' or 'play'; `t` is the animation clock. */
  function draw(world, screen, t) {
    animT = t;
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
  // Plots.
  for (let i = 0; i < 16; i += 1) {
    const r = plotRect(i);
    regions.push({ id: `plot:${i}`, x: r.x, y: r.y, w: r.w, h: r.h });
  }
  // Rain barrel (refill).
  regions.push({ id: 'barrel', x: 40, y: 180, w: 84, h: 110 });
  // HUD: speed controls + End Day.
  regions.push({ id: 'speed:0', x: 1050, y: 10, w: 34, h: 34 });
  regions.push({ id: 'speed:1', x: 1090, y: 10, w: 34, h: 34 });
  regions.push({ id: 'speed:2', x: 1130, y: 10, w: 34, h: 34 });
  regions.push({ id: 'endday', x: 1170, y: 10, w: 94, h: 34 });
  // Workbench tools.
  const toolIds = ['trowel', 'can', 'shears', 'net', 'scoop', 'press'];
  toolIds.forEach((id, i) => regions.push({ id: `tool:${id}`, x: 16 + i * 94, y: 648, w: 86, h: 60 }));
  // Seed pouch packets.
  const owned = CROPS.filter((c) => !c.hybrid && (s.seeds[c.id] || 0) > 0).slice(0, 6);
  owned.forEach((crop, i) => regions.push({ id: `seed:${crop.id}`, x: 600 + i * 80, y: 664, w: 76, h: 44 }));
  // Fertilizer selector cycles on click.
  regions.push({ id: 'fertcycle', x: 1080, y: 664, w: 180, h: 44 });
  // Drawer buttons.
  regions.push({ id: 'drawer:shop', x: 16, y: 600, w: 150, h: 30 });
  regions.push({ id: 'drawer:market', x: 174, y: 600, w: 150, h: 30 });
  regions.push({ id: 'drawer:herbarium', x: 332, y: 600, w: 150, h: 30 });
  // Title buttons.
  regions.push({ id: 'title:begin', x: 490, y: 340, w: 300, h: 46 });
  regions.push({ id: 'title:showcase', x: 490, y: 396, w: 300, h: 46 });
  if (s.hasSave) regions.push({ id: 'title:continue', x: 490, y: 452, w: 300, h: 46 });
  // Victory dismiss.
  if (s.victory) regions.push({ id: 'victory:ok', x: 520, y: 420, w: 240, h: 44 });
  // Drawer close + tabs + rows.
  if (s.drawer) {
    const dx = FIELD.width - 400;
    regions.push({ id: 'drawer:close', x: dx + 360, y: 66, w: 28, h: 28 });
    if (s.drawer === 'shop') {
      const tabs = ['seeds', 'fert', 'upgrades'];
      tabs.forEach((tab, i) => regions.push({ id: `shoptab:${tab}`, x: dx + 20 + i * 116, y: 120, w: 108, h: 30 }));
      if (s.shopTab === 'seeds') {
        CROPS.filter((c) => !c.hybrid).forEach((crop, i) => {
          const ry = 164 + (i - (s.shopScroll || 0)) * 58;
          if (ry >= 164 && ry + 52 <= 620) regions.push({ id: `buyseed:${crop.id}`, x: dx + 16, y: ry, w: 368, h: 52 });
        });
        regions.push({ id: 'shopscroll:up', x: dx + 16, y: 592, w: 60, h: 28 });
        regions.push({ id: 'shopscroll:down', x: dx + 84, y: 592, w: 60, h: 28 });
      } else if (s.shopTab === 'fert') {
        FERTILIZERS.forEach((fert, i) => regions.push({ id: `buyfert:${fert.id}`, x: dx + 16, y: 164 + i * 58, w: 368, h: 52 }));
      } else {
        UPGRADES.forEach((up, i) => {
          if (164 + i * 56 + 52 <= 628) regions.push({ id: `buyup:${up.id}`, x: dx + 16, y: 164 + i * 56, w: 368, h: 52 });
        });
      }
    } else if (s.drawer === 'market') {
      let y = 128;
      for (const id of Object.keys(s.crate)) {
        for (let stars = 1; stars <= 3; stars += 1) {
          const n = s.crate[id][stars] || 0;
          if (n === 0) continue;
          if (y <= 560) regions.push({ id: `sell:${id}:${stars}`, x: dx + 16, y, w: 368, h: 44 });
          y += 50;
        }
      }
      regions.push({ id: 'sellall', x: dx + 16, y: 576, w: 368, h: 40 });
    }
  }
  return regions;
}
