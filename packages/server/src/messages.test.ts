import { expect, it } from "vitest";
import { startGameMessageSchema } from "./messages.js";

function canStartWith(...displayNames: readonly [string, string]): boolean {
  const [first, second] = displayNames;
  return startGameMessageSchema.safeParse({
    players: [
      { displayName: first, playerColor: "red" },
      { displayName: second, playerColor: "blue" },
    ],
    tilesPerPlayer: 10,
  }).success;
}

it("refuses one name written in two ways", () => {
  // FR-116-3: an é is one character, or an e and a combining accent.
  expect(canStartWith("Ren\u00e9", "Rene\u0301")).toBe(false);
});

it("refuses a name that shows as blank", () => {
  // FR-116-2: it's only a zero-width space.
  expect(canStartWith("Ada", "\u200b")).toBe(false);
});

it("counts an emoji as one character", () => {
  // FR-116-1.
  expect(canStartWith("Ada", "\u{1f920}".repeat(20))).toBe(true);
  expect(canStartWith("Ada", "\u{1f920}".repeat(21))).toBe(false);
});

it("refuses a tab at the end of a name", () => {
  // FR-116-1.
  expect(canStartWith("Ada", "Bo\t")).toBe(false);
});
