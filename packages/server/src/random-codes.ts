import { randomBytes } from "node:crypto";

const LINK_CODE_BYTES = 16;
const SEED_BITS = 54;

// Meets TR-13.
export function makeLinkCode(): string {
  return randomBytes(LINK_CODE_BYTES).toString("base64url");
}

// Meets TR-4. Gives each whole number from Number.MIN_SAFE_INTEGER to Number.MAX_SAFE_INTEGER the
// same chance, from a cryptographically secure source, so nobody can guess a game's seed.
export function pickSeed(): number {
  const seed = Number(
    BigInt.asIntN(SEED_BITS, randomBytes(8).readBigInt64BE()),
  );
  // The lowest of the 54-bit numbers is one below the range.
  return Number.isSafeInteger(seed) ? seed : pickSeed();
}
