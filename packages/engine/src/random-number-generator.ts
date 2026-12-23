// Returns a number from 0 up to, but not including, 1.
export type RandomNumberGenerator = () => number;

// The mulberry32 generator. Math.random takes no seed, so a replayed game would come out different
// (TR-3).
export function createRandomNumberGenerator(
  seed: number,
): RandomNumberGenerator {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
