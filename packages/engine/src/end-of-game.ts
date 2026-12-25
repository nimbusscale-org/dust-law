import type { GameState } from "./game-state.js";
import { returnEnforcers, scoreFeature } from "./score.js";

// Meets FR-88. An enforcer on a finished feature went back when the feature was scored (FR-69), so
// each one that's left here is on an unfinished feature, in a wasteland or a garrison (FR-75).
function returnFromUnfinishedFeatures(gameState: GameState): GameState {
  return returnEnforcers(
    gameState,
    gameState.deployedEnforcers.filter(
      ({ segment, isGarrison }) =>
        segment.type !== "wasteland" && isGarrison !== true,
    ),
  );
}

// Meets FR-89. Scoring a wasteland returns every ranger in it, so the next ranger found is always in
// a wasteland that isn't scored yet.
function scoreWastelands(gameState: GameState): GameState {
  const ranger = gameState.deployedEnforcers.find(
    ({ segment }) => segment.type === "wasteland",
  );
  return ranger === undefined
    ? gameState
    : scoreWastelands(scoreFeature(gameState, ranger.segment).gameState);
}

// Meets FR-91.
function findWinnerIds({ players }: GameState): readonly string[] {
  const highest = Math.max(...players.map(({ pointsTotal }) => pointsTotal));
  return players
    .filter(({ pointsTotal }) => pointsTotal === highest)
    .map(({ id }) => id);
}

export function endGame(gameState: GameState): GameState {
  const scored = scoreWastelands(returnFromUnfinishedFeatures(gameState));
  return {
    ...scored,
    step: { name: "ended", winnerIds: findWinnerIds(scored) },
  };
}
