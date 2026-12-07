// A small seeded random source (mulberry32). One stream drives the whole simulation, so a
// seed always grows the same sector: same names, same planet features, same particles.
// Nothing in the game touches Math.random, which is what makes the staged screenshots
// and window.advanceTime deterministic.

/** Create a generator from a 32-bit seed. The returned function gives floats in [0, 1). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Integer in [min, max], both ends included. */
export function intRange(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One element of `list`. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
