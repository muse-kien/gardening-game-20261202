// Briarglass Terraces v2 — the deterministic weather state machine.
// One roll per dawn from the seeded stream; the forecast chip always shows
// today + tomorrow so the player can prepare. No wall clock, no Math.random.

import { WEATHER_LABEL } from './config.js';

/** Roll tomorrow's weather for a season (seeded). */
export function rollWeather(random, season) {
  const r = random();
  if (season === 'Spring') {
    if (r < 0.35) return 'rain';
    if (r < 0.45) return 'mist';
    return 'sun';
  }
  if (season === 'Summer') {
    if (r < 0.25) return 'drought';
    if (r < 0.4) return 'sunburst';
    if (r < 0.5) return 'rain';
    return 'sun';
  }
  if (season === 'Autumn') {
    if (r < 0.2) return 'mist';
    if (r < 0.35) return 'drought';
    if (r < 0.5) return 'rain';
    return 'sun';
  }
  // Winter
  if (r < 0.35) return 'frost';
  if (r < 0.55) return 'snow';
  if (r < 0.65) return 'rain';
  return 'sun';
}

/** Daily evaporation multiplier for a weather state. */
export function evapMultiplier(weather) {
  if (weather === 'drought') return 2;
  if (weather === 'rain' || weather === 'mist') return 0.5;
  if (weather === 'frost' || weather === 'snow') return 0.5;
  return 1;
}

/**
 * Does a crop grow today? Frost pauses every non-hardy species unless the
 * bed is under a Glass Cloche or the estate heater (heated pipe beds) runs.
 */
export function growthBlockedByFrost(weather, crop, hasCloche, hasHeater) {
  if (weather !== 'frost') return false;
  if (crop.hardy) return false;
  if (hasCloche || hasHeater) return false;
  return true;
}

/** Rain auto-waters uncovered plots by this many moisture points. */
export const RAIN_WATER = 45;

/** Human label for a weather code. */
export function weatherName(code) {
  return WEATHER_LABEL[code] || code;
}
