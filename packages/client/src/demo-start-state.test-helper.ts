import { emptyBoard, layTile } from "@dust-law/engine/src/board.js";
import { BOUNTIES } from "@dust-law/engine/src/bounty.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";

export function startState(playerNames: readonly string[]): GameState {
  const shape = shapeCatalog.shapes.find(({ id }) => id === "open");
  if (shape === undefined) {
    throw new Error('The shape catalog has no shape "open".');
  }
  return {
    board: layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0),
    players: playerNames.map((id) => ({
      id,
      enforcerSupply: 7,
      pointsTotal: 0,
    })),
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay: BOUNTIES.map(({ name }) => name),
    bountyClaims: [],
  };
}
