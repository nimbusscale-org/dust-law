import { expect, it } from "vitest";
import { startGame } from "./engine.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";

const TILES_PER_PLAYER = 10;

it.each([
  { playerIds: ["red", "blue"] },
  { playerIds: ["red", "blue", "green"] },
  { playerIds: ["red", "blue", "green", "orange", "purple"] },
])(
  "a game of $playerIds.length players starts with 2 tiles in each hand",
  ({ playerIds }) => {
    const { players, tileSupply } = startGame(
      { playerIds, tilesPerPlayer: TILES_PER_PLAYER },
      createRandomNumberGenerator(1),
    );

    // FR-124-1.
    expect(players.map(({ hand }) => hand.length)).toEqual(
      playerIds.map(() => 2),
    );
    // FR-14, FR-38: the starting hands come out of the tile supply.
    expect(tileSupply).toBe(playerIds.length * (TILES_PER_PLAYER - 2));
  },
);
