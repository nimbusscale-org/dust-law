import { describe, expect, it } from "vitest";
import { countCategoryPoints, POINTS_CATEGORIES } from "./category-points.js";
import { findDeployableSegments } from "./deploy.js";
import { applyAction, replayGame, startGame } from "./engine.js";
import type { Action, GameRecord, GameSetup } from "./engine.js";
import type { GameState, Player } from "./game-state.js";
import { findPlacements } from "./placement.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import type { RandomNumberGenerator } from "./random-number-generator.js";

const ENFORCERS_PER_PLAYER = 7;

interface PlayedGame {
  readonly gameRecord: GameRecord;
  // The first game state, then the one after each action.
  readonly gameStates: readonly [GameState, ...GameState[]];
}

function pick<Item>(
  items: readonly Item[],
  chooser: RandomNumberGenerator,
): Item {
  const item = items[Math.floor(chooser() * items.length)];
  if (item === undefined) {
    throw new Error("There's nothing to pick from.");
  }
  return item;
}

function handOf({ players }: GameState, playerId: string): Player["hand"] {
  return players.find(({ id }) => id === playerId)?.hand ?? [];
}

function layActions(gameState: GameState): readonly Action[] {
  const { board, currentPlayerId: playerId } = gameState;
  return handOf(gameState, playerId).flatMap((tile, handIndex) =>
    findPlacements(board, tile).map(
      ({ space, rotation }) =>
        ({ type: "lay", playerId, handIndex, space, rotation }) as const,
    ),
  );
}

// Every action the rules allow, or an empty list once the game has ended.
function allowedActions(gameState: GameState): readonly Action[] {
  const { step, currentPlayerId: playerId } = gameState;
  switch (step.name) {
    case "lay":
      return layActions(gameState);
    case "discard":
      return Array.from(
        handOf(gameState, playerId).keys(),
        (handIndex) => ({ type: "discard", playerId, handIndex }) as const,
      );
    case "deploy":
      return [
        { type: "skipDeploy", playerId },
        ...findDeployableSegments(gameState, playerId, step.laidSpace).map(
          (segment) => ({ type: "deploy", playerId, segment }) as const,
        ),
      ];
    case "garrison":
      return step.choices.slice(0, 1).flatMap((choice) => [
        { type: "skipGarrison", playerId: choice.playerId } as const,
        ...choice.judgeSegments.map(
          (segment) =>
            ({
              type: "leaveGarrison",
              playerId: choice.playerId,
              segment,
            }) as const,
        ),
      ]);
    case "ended":
      return [];
  }
}

// A generator of the test's own picks each action, so the same seed gives the same game.
function playGame(gameSetup: GameSetup, seed: number): PlayedGame {
  const generator = createRandomNumberGenerator(seed);
  const chooser = createRandomNumberGenerator(seed + 1000);
  let current = startGame(gameSetup, generator);
  const gameStates: [GameState, ...GameState[]] = [current];
  const actions: Action[] = [];
  while (current.step.name !== "ended") {
    const action = pick(allowedActions(current), chooser);
    const next = applyAction(current, action, generator);
    if (next === undefined) {
      throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
    }
    actions.push(action);
    gameStates.push(next);
    current = next;
  }
  return { gameRecord: { gameSetup, seed, actions }, gameStates };
}

function countTiles({
  tileSupply,
  players,
  board,
  discards,
}: GameState): number {
  const inHands = players.reduce((sum, { hand }) => sum + hand.length, 0);
  // The start tile isn't one of the tile supply's (FR-16).
  const laid = board.laidTiles.size - 1;
  return tileSupply + inHands + laid + discards.length;
}

function countEnforcers({
  players,
  deployedEnforcers,
}: GameState): readonly number[] {
  return players.map(
    ({ id, enforcerSupply }) =>
      enforcerSupply +
      deployedEnforcers.filter(({ playerId }) => playerId === id).length,
  );
}

// Adds up each player's points from everything the game state says was awarded.
function sumAwards({
  players,
  scoredFeatures,
  bountyClaims,
}: GameState): readonly number[] {
  const awards = [
    ...scoredFeatures.flatMap((feature) => [
      ...feature.awards,
      ...feature.garrisonBonuses,
    ]),
    ...bountyClaims.flatMap((claim) => claim.awards),
  ];
  return players.map(({ id }) =>
    awards
      .filter(({ playerId }) => playerId === id)
      .reduce((sum, { points }) => sum + points, 0),
  );
}

function pointsTotalsOf({ players }: GameState): readonly number[] {
  return players.map(({ pointsTotal }) => pointsTotal);
}

function lastOf({ gameStates }: PlayedGame): GameState {
  return gameStates.at(-1) ?? gameStates[0];
}

describe.each([
  { playerIds: ["red", "blue", "green"], tilesPerPlayer: 10, seed: 1 },
  { playerIds: ["red", "blue"], tilesPerPlayer: 20, seed: 2 },
  { playerIds: ["a", "b", "c", "d", "e"], tilesPerPlayer: 10, seed: 3 },
])(
  "a whole game of $playerIds.length players with $tilesPerPlayer tiles each",
  ({ playerIds, tilesPerPlayer, seed }) => {
    const gameSetup = { playerIds, tilesPerPlayer };
    const game = playGame(gameSetup, seed);
    const { gameRecord, gameStates } = game;
    const [opening] = gameStates;
    const ended = lastOf(game);

    it("keeps every tile and every enforcer after each action", () => {
      const tileCount = playerIds.length * tilesPerPlayer;
      // FR-14, FR-38.
      expect(gameStates.map(countTiles)).toEqual(
        gameStates.map(() => tileCount),
      );
      // FR-17.
      expect(gameStates.map(countEnforcers)).toEqual(
        gameStates.map(() => playerIds.map(() => ENFORCERS_PER_PLAYER)),
      );
    });

    it("gives every player the same number of turns, in turn order", () => {
      const turnOrder = opening.players.map(({ id }) => id);
      const turnTakers = gameRecord.actions
        .filter(({ type }) => type === "lay" || type === "discard")
        .map(({ playerId }) => playerId);

      // FR-21, FR-51, FR-87.
      expect(turnTakers).toEqual(
        Array.from({ length: tilesPerPlayer }, () => turnOrder).flat(),
      );
      // FR-21.
      expect(ended.players.map(({ id }) => id)).toEqual(turnOrder);
      // FR-87.
      expect(ended.players.flatMap(({ hand }) => hand)).toEqual([]);
      expect(ended.tileSupply).toBe(0);
    });

    it("ends with the right points totals, winners and enforcers", () => {
      const pointsTotals = pointsTotalsOf(ended);
      const highest = Math.max(...pointsTotals);

      // FR-66, FR-76, FR-81, FR-89.
      expect(pointsTotals).toEqual(sumAwards(ended));
      const winnerIds = ended.step.name === "ended" ? ended.step.winnerIds : [];
      // FR-91.
      expect(winnerIds.toSorted()).toEqual(
        ended.players
          .filter(({ pointsTotal }) => pointsTotal === highest)
          .map(({ id }) => id)
          .toSorted(),
      );
      // FR-75, FR-88, FR-89.
      expect(
        ended.deployedEnforcers.filter(({ isGarrison }) => isGarrison !== true),
      ).toEqual([]);
    });

    it("splits each points total into the categories", () => {
      // FR-103: the categories hold every point the player got, each once.
      expect(
        ended.players.map(({ id }) =>
          POINTS_CATEGORIES.map((category) =>
            countCategoryPoints(id, category, ended),
          ).reduce((sum, points) => sum + points, 0),
        ),
      ).toEqual(pointsTotalsOf(ended));
    });

    it("gives the same game state when it's replayed", () => {
      // TR-3.
      expect(replayGame(gameRecord).gameState).toEqual(ended);
      const halfway = Math.floor(gameRecord.actions.length / 2);
      // TR-3: a game that hasn't ended replays too.
      expect(
        replayGame({
          ...gameRecord,
          actions: gameRecord.actions.slice(0, halfway),
        }).gameState,
      ).toEqual(gameStates[halfway]);
    });
  },
);

describe("replayGame", () => {
  const gameSetup = { playerIds: ["red", "blue"], tilesPerPlayer: 10 };

  it("gives the first game state when there are no actions", () => {
    // TR-3.
    expect(replayGame({ gameSetup, seed: 9, actions: [] }).gameState).toEqual(
      startGame(gameSetup, createRandomNumberGenerator(9)),
    );
  });

  it("throws when an action is rejected", () => {
    const action: Action = { type: "skipDeploy", playerId: "red" };

    // TD-1: a game that has just started has nothing to deploy.
    expect(() =>
      replayGame({ gameSetup, seed: 9, actions: [action] }),
    ).toThrow();
  });
});
