import type { GameState } from "./game-state.js";
import { returnEnforcers, scoreFeature } from "./score.js";

// Meets FR-88. It doesn't check that a feature is unfinished, because FR-59 and FR-69 leave no
// enforcer but a garrison on a finished one.
function returnFromUnfinishedFeatures(gameState: GameState): GameState {
  return returnEnforcers(
    gameState,
    gameState.deployedEnforcers.filter(
      ({ segment, isGarrison }) =>
        segment.type !== "wasteland" && isGarrison !== true,
    ),
  );
}

// Meets FR-89. FR-69 returns every ranger in a scored wasteland, so none is scored twice.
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
