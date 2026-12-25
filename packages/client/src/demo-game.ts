import type { Space } from "@dust-law/engine/src/board.js";
import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import {
  applyAction,
  startGame,
  type Action,
} from "@dust-law/engine/src/engine.js";
import type {
  Discard,
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import type { GarrisonChoice } from "@dust-law/engine/src/garrison.js";
import type { RandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { ScoredFeature } from "@dust-law/engine/src/score.js";
import { DEMO_PLAYERS } from "./demo-players.js";
import {
  pickFromHand,
  rotatePickedTile,
  type PickedTile,
} from "./picked-tile.js";

const TILES_PER_PLAYER = 10;

export interface GarrisonDecision {
  readonly choice: GarrisonChoice;
  // Undefined when the player left no garrison.
  readonly leftSegment: EnforcerSegment | undefined;
}

export interface DemoGame {
  // Each player's ID is their name.
  readonly gameState: GameState;
  // Undefined outside the lay step.
  readonly pickedTile: PickedTile | undefined;
  // What the last action scored, claimed and discarded. Scoring comes after a turn's last choice
  // (FR-45), so these show until the next tile is laid or discarded.
  readonly lastScoredFeatures: readonly ScoredFeature[];
  readonly lastBountyClaims: readonly BountyClaim[];
  readonly lastDiscard: Discard | undefined;
  // The decisions made since a tile was last laid or discarded.
  readonly garrisonDecisions: readonly GarrisonDecision[];
}

export function openDemoGame(gameState: GameState): DemoGame {
  return {
    gameState,
    pickedTile: pickFromHand(gameState, 0),
    lastScoredFeatures: [],
    lastBountyClaims: [],
    lastDiscard: undefined,
    garrisonDecisions: [],
  };
}

export function startDemoGame(
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  return startGame(
    {
      playerIds: DEMO_PLAYERS.map(({ name }) => name),
      tilesPerPlayer: TILES_PER_PLAYER,
    },
    randomNumberGenerator,
  );
}

function takeAction(
  game: DemoGame,
  action: Action,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const before = game.gameState;
  const gameState = applyAction(before, action, randomNumberGenerator);
  if (gameState === undefined) {
    throw new Error("The engine rejected a choice the demo offered.");
  }
  return {
    gameState,
    pickedTile: pickFromHand(gameState, 0),
    lastScoredFeatures: gameState.scoredFeatures.slice(
      before.scoredFeatures.length,
    ),
    lastBountyClaims: gameState.bountyClaims.slice(before.bountyClaims.length),
    lastDiscard: gameState.discards[before.discards.length],
    garrisonDecisions:
      action.type === "lay" || action.type === "discard"
        ? []
        : game.garrisonDecisions,
  };
}

export function rotateTileInGame(game: DemoGame): DemoGame {
  return {
    ...game,
    pickedTile: game.pickedTile && rotatePickedTile(game.pickedTile),
  };
}

// In the discard step, a tap on a tile discards it (FR-47). In the lay step, it picks the tile.
export function chooseHandTile(
  game: DemoGame,
  handIndex: number,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const { step, currentPlayerId } = game.gameState;
  return step.name === "discard"
    ? takeAction(
        game,
        { type: "discard", playerId: currentPlayerId, handIndex },
        randomNumberGenerator,
      )
    : { ...game, pickedTile: pickFromHand(game.gameState, handIndex) };
}

export function layPickedTile(
  game: DemoGame,
  space: Space,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  if (game.pickedTile === undefined) {
    return game;
  }
  const { handIndex, rotation } = game.pickedTile;
  const playerId = game.gameState.currentPlayerId;
  return takeAction(
    game,
    { type: "lay", playerId, handIndex, space, rotation },
    randomNumberGenerator,
  );
}

export function decideOnDeploy(
  game: DemoGame,
  // Undefined when the player skips.
  segment: EnforcerSegment | undefined,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const playerId = game.gameState.currentPlayerId;
  return takeAction(
    game,
    segment === undefined
      ? { type: "skipDeploy", playerId }
      : { type: "deploy", playerId, segment },
    randomNumberGenerator,
  );
}

export function decideOnGarrison(
  game: DemoGame,
  // Undefined when the player leaves no garrison.
  leftSegment: EnforcerSegment | undefined,
  randomNumberGenerator: RandomNumberGenerator,
): DemoGame {
  const { step } = game.gameState;
  const choice = step.name === "garrison" ? step.choices[0] : undefined;
  if (choice === undefined) {
    return game;
  }
  const { playerId } = choice;
  const decidedGame = takeAction(
    game,
    leftSegment === undefined
      ? { type: "skipGarrison", playerId }
      : { type: "leaveGarrison", playerId, segment: leftSegment },
    randomNumberGenerator,
  );
  return {
    ...decidedGame,
    garrisonDecisions: [...game.garrisonDecisions, { choice, leftSegment }],
  };
}
