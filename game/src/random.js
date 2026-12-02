// A small seeded random number generator (mulberry32): the same seed gives
// the same game, which is what makes the screenshot scenes repeatable and the
// daily rolls reproducible. No unseeded randomness is used anywhere in game
// logic — no unseeded rolls, no wall clock.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roll a chance in [0,1) from the seeded stream. */
export function chance(random, p) {
  return random() < p;
}

/** Pick one element of an array from the seeded stream. */
export function pick(random, array) {
  return array[Math.floor(random() * array.length)];
}

/** Deterministic numeric seed from a short string (e.g. 'BT-2026-SPR'). */
export function seedFromString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}
