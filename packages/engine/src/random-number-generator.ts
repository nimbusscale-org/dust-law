// Returns a number from 0 up to, but not including, 1.
export type RandomNumberGenerator = () => number;

const WARM_UP_CALLS = 12;

// The sfc32 generator. Math.random takes no seed, so a replayed game would come out different
// (TR-3). Anyone who has the state can predict every draw (TR-11), so a generator with only 32 bits
// of state won't do: a player could try every state against the tiles they've seen drawn. This one
// has 128.
export function createRandomNumberGenerator(
  // A whole number, from Number.MIN_SAFE_INTEGER to Number.MAX_SAFE_INTEGER. Seeds that
  // differ only in their fraction, such as 0.3 and 0.7, give the same numbers. A seed picked from
  // only a small part of the range can be found by trying each one.
  seed: number,
): RandomNumberGenerator {
  let a = 0;
  let b = seed | 0;
  let c = Math.floor(seed / 2 ** 32) | 0;
  let counter = 1;

  function next(): number {
    const mixed = (a + b + counter) | 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + mixed) | 0;
    return (mixed >>> 0) / 2 ** 32;
  }

  // The first numbers from seeds that are close together are alike, so they're thrown away.
  for (let call = 0; call < WARM_UP_CALLS; call += 1) {
    next();
  }
  return next;
}
