import type { Space } from "@dust-law/engine/src/board.js";
import {
  applyAction,
  startGame,
  type Action,
} from "@dust-law/engine/src/engine.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import type { RandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { DEMO_PLAYERS, TILES_PER_PLAYER } from "./demo-players.js";
import {
  pickFromHand,
  rotatePickedTile,
  type PickedTile,
} from "./picked-tile.js";
import {
  eventsAfter,
  NO_RECENT_EVENTS,
  type RecentEvents,
} from "./recent-events.js";
import type { GameView, ShownGame } from "./shown-game.js";

export interface DemoGame extends RecentEvents {
  readonly gameState: GameState;
  // Undefined outside the lay step.
  readonly pickedTile: PickedTile | undefined;
}

function pickFromCurrentHand(
  { players, currentPlayerId, step }: GameState,
  handIndex: number,
): PickedTile | undefined {
  const hand = players.find(({ id }) => id === currentPlayerId)?.hand ?? [];
  return pickFromHand({ hand, step }, handIndex);
}

export function openDemoGame(gameState: GameState): DemoGame {
  return {
    ...NO_RECENT_EVENTS,
    gameState,
    pickedTile: pickFromCurrentHand(gameState, 0),
  };
}

export function startDemoGame(
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  return startGame(
    {
      playerIds: DEMO_PLAYERS.map(({ id }) => id),
      tilesPerPlayer: TILES_PER_PLAYER,
    },
    randomNumberGenerator,
  );
}

function viewGameState(gameState: GameState): GameView {
  const { players, currentPlayerId } = gameState;
  return {
    ...gameState,
    hand: players.find(({ id }) => id === currentPlayerId)?.hand ?? [],
    players: players.flatMap(({ hand, ...player }) =>
      DEMO_PLAYERS.filter(({ id }) => id === player.id).map(
        ({ playerColor }) => ({
          ...player,
          playerColor,
          handCount: hand.length,
        }),
      ),
    ),
  };
}

// The page offers every player's choices, and shows the current player's hand.
export function showDemoGame({ gameState, ...others }: DemoGame): ShownGame {
  return {
    ...others,
    gameView: viewGameState(gameState),
    offersChoices: true,
  };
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
    ...eventsAfter(game, before, gameState),
    gameState,
    pickedTile: pickFromCurrentHand(gameState, 0),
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
    : { ...game, pickedTile: pickFromCurrentHand(game.gameState, handIndex) };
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
  return takeAction(
    game,
    leftSegment === undefined
      ? { type: "skipGarrison", playerId }
      : { type: "leaveGarrison", playerId, segment: leftSegment },
    randomNumberGenerator,
  );
}
