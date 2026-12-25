import type { Space } from "./board.js";
import { checkBounties } from "./bounty.js";
import { findDeployableSegments } from "./deploy.js";
import { endGame } from "./end-of-game.js";
import type { GameState } from "./game-state.js";
import { findGarrisonChoices } from "./garrison.js";
import type { GarrisonChoice } from "./garrison.js";
import { drawIntoHand, isHandStuck } from "./hand.js";
import type { RandomNumberGenerator } from "./random-number-generator.js";
import { scoreLaidTile } from "./score.js";

export function startTurn(gameState: GameState, playerId: string): GameState {
  return {
    ...gameState,
    currentPlayerId: playerId,
    // FR-47.
    step: { name: isHandStuck(gameState, playerId) ? "discard" : "lay" },
  };
}

function nextPlayerId({ players, currentPlayerId }: GameState): string {
  const index = players.findIndex(({ id }) => id === currentPlayerId);
  const next = players[(index + 1) % players.length];
  if (next === undefined) {
    throw new Error("The game has no players.");
  }
  return next.id;
}

// The draw is the last step of a turn, with a tile laid (FR-45) or discarded (FR-49).
export function drawAndEndTurn(
  gameState: GameState,
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  const drawn = drawIntoHand(
    gameState,
    gameState.currentPlayerId,
    randomNumberGenerator,
  );
  // FR-51, FR-87.
  return drawn.players.some(({ hand }) => hand.length > 0)
    ? startTurn(drawn, nextPlayerId(drawn))
    : endGame(drawn);
}

export function askGarrisonChoices(
  gameState: GameState,
  laidSpace: Space,
  choices: readonly GarrisonChoice[],
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  if (choices.length > 0) {
    return { ...gameState, step: { name: "garrison", laidSpace, choices } };
  }
  const scored = scoreLaidTile(gameState, laidSpace).gameState;
  const checked = checkBounties(scored, scored.currentPlayerId).gameState;
  return drawAndEndTurn(checked, randomNumberGenerator);
}

export function startGarrisonStep(
  gameState: GameState,
  laidSpace: Space,
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  const choices = findGarrisonChoices(
    gameState,
    gameState.currentPlayerId,
    laidSpace,
  );
  return askGarrisonChoices(
    gameState,
    laidSpace,
    choices,
    randomNumberGenerator,
  );
}

export function startDeployStep(
  gameState: GameState,
  laidSpace: Space,
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  const deployableSegments = findDeployableSegments(
    gameState,
    gameState.currentPlayerId,
    laidSpace,
  );
  // FR-54, FR-110-1.
  return deployableSegments.length === 0
    ? startGarrisonStep(gameState, laidSpace, randomNumberGenerator)
    : { ...gameState, step: { name: "deploy", laidSpace } };
}
