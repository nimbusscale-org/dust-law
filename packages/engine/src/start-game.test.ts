import { describe, expect, it } from "vitest";
import { BOUNTIES } from "./bounty.js";
import { startGame } from "./engine.js";
import type { GameSetup } from "./engine.js";
import type { GameState } from "./game-state.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";

const THREE_PLAYERS: GameSetup = {
  playerIds: ["red", "blue", "green"],
  tilesPerPlayer: 10,
};
// With this many, a turn order or a bounty that no game gets can't be down to chance.
const SEEDS = Array.from({ length: 200 }, (unused, seed) => seed);

function start(gameSetup: GameSetup, seed: number): GameState {
  return startGame(gameSetup, createRandomNumberGenerator(seed));
}

function turnOrderOf({ players }: GameState): readonly string[] {
  return players.map(({ id }) => id);
}

describe("startGame", () => {
  it("lays only the start tile", () => {
    const { board } = start(THREE_PLAYERS, 1);

    // FR-15.
    expect([...board.laidTiles.values()]).toEqual([
      {
        space: { x: 0, y: 0 },
        tile: {
          edges: {
            north: "wasteland",
            east: "wasteland",
            south: "wasteland",
            west: "wasteland",
          },
          bastionSegments: [],
          roadSegments: [],
          wastelandSegments: [
            {
              borderPositions: ["NW", "NE", "EN", "ES", "SE", "SW", "WS", "WN"],
              borderedBastionSegmentIds: [],
            },
          ],
          hasOutpost: false,
        },
      },
    ]);
  });

  it.each([
    { playerIds: ["red", "blue"], tilesPerPlayer: 10, tilesLeft: 14 },
    { playerIds: ["red", "blue", "green"], tilesPerPlayer: 20, tilesLeft: 51 },
    { playerIds: ["a", "b", "c", "d", "e"], tilesPerPlayer: 13, tilesLeft: 50 },
  ])(
    "deals $playerIds.length players 3 tiles each, and leaves $tilesLeft to draw",
    ({ playerIds, tilesPerPlayer, tilesLeft }) => {
      const gameState = start({ playerIds, tilesPerPlayer }, 1);

      // FR-20.
      expect(gameState.players.map(({ hand }) => hand.length)).toEqual(
        playerIds.map(() => 3),
      );
      // FR-14, FR-16, FR-38.
      expect(gameState.tileSupply).toBe(tilesLeft);
    },
  );

  it("gives each player 7 enforcers and no points", () => {
    const { players, deployedEnforcers } = start(THREE_PLAYERS, 1);

    // FR-17.
    expect(players.map(({ enforcerSupply }) => enforcerSupply)).toEqual([
      7, 7, 7,
    ]);
    expect(deployedEnforcers).toEqual([]);
    // FR-18.
    expect(players.map(({ pointsTotal }) => pointsTotal)).toEqual([0, 0, 0]);
  });

  it("starts the first player's turn, with nothing scored, claimed or discarded", () => {
    const gameState = start(THREE_PLAYERS, 1);

    // FR-21, FR-45.
    expect(gameState.currentPlayerId).toBe(gameState.players[0]?.id);
    expect(gameState.step).toEqual({ name: "lay" });
    // TD-1: every field is there from the start.
    expect(gameState.scoredFeatures).toEqual([]);
    expect(gameState.bountyClaims).toEqual([]);
    expect(gameState.discards).toEqual([]);
  });

  it("picks any of the turn orders at random", () => {
    const turnOrders = SEEDS.map((seed) =>
      turnOrderOf(start(THREE_PLAYERS, seed)).join(),
    );

    // FR-21.
    expect([...new Set(turnOrders)].toSorted()).toEqual([
      "blue,green,red",
      "blue,red,green",
      "green,blue,red",
      "green,red,blue",
      "red,blue,green",
      "red,green,blue",
    ]);
  });

  it("picks 3 different bounties at random from all of them", () => {
    const picks = SEEDS.map(
      (seed) => start(THREE_PLAYERS, seed).bountiesInPlay,
    );

    // FR-19.
    expect(picks.filter((pick) => pick.length !== 3)).toEqual([]);
    expect(picks.filter((pick) => new Set(pick).size !== 3)).toEqual([]);
    expect(new Set(picks.flat())).toEqual(
      new Set(BOUNTIES.map(({ name }) => name)),
    );
  });

  it("starts the same game from the same seed", () => {
    // TR-2, TR-3.
    expect(start(THREE_PLAYERS, 7)).toEqual(start(THREE_PLAYERS, 7));
  });
});
