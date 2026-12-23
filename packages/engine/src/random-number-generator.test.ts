import { describe, expect, it } from "vitest";
import { createRandomNumberGenerator } from "./random-number-generator.js";

function firstNumbers(seed: number): number[] {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  return Array.from({ length: 5 }, () => randomNumberGenerator());
}

describe("createRandomNumberGenerator", () => {
  it.each([2 ** 32, 2 ** 52, -(2 ** 32)])(
    "gives other numbers when %d is added to the seed",
    (difference) => {
      // Bug: only a seed's lowest 32 bits were used, so a player could find it by trying them all.
      expect(firstNumbers(1 + difference)).not.toEqual(firstNumbers(1));
    },
  );
});
