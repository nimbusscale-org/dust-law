import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { PlayerView, StartGameMessage } from "./messages.js";

// Each field is named here, not copied with the rest of the game state, so a field added to the
// game state isn't sent by accident (TR-11, TR-12).
export function makePlayerView(
  gameState: GameState,
  playerId: string,
  gameSetupPlayers: StartGameMessage["players"],
): PlayerView {
  const viewer = gameState.players.find(({ id }) => id === playerId);
  if (viewer === undefined) {
    throw new Error("The player isn't in the game.");
  }
  return {
    playerId,
    hand: viewer.hand,
    laidTiles: [...gameState.board.laidTiles.values()],
    players: gameState.players.flatMap(
      ({ id, enforcerSupply, pointsTotal, hand }) =>
        gameSetupPlayers
          .filter(({ displayName }) => displayName === id)
          .map(({ playerColor }) => ({
            id,
            playerColor,
            enforcerSupply,
            pointsTotal,
            handCount: hand.length,
          })),
    ),
    deployedEnforcers: gameState.deployedEnforcers,
    scoredFeatures: gameState.scoredFeatures,
    bountiesInPlay: gameState.bountiesInPlay,
    bountyClaims: gameState.bountyClaims,
    tileSupply: gameState.tileSupply,
    currentPlayerId: gameState.currentPlayerId,
    discards: gameState.discards,
    step: gameState.step,
  };
}
