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
  // FR-106: an é is one character, or an e and a combining accent.
  expect(canStartWith("Ren\u00e9", "Rene\u0301")).toBe(false);
});

it("refuses a name that shows as blank", () => {
  // Bug: a name of only a zero-width space was accepted, and showed as blank.
  expect(canStartWith("Ada", "\u200b")).toBe(false);
});
