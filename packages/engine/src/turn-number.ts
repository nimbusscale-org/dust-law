import type { GameState } from "./game-state.js";

// The number of the turn that laid or discarded the last tile, from 1. Each turn lays one tile or
// discards one (FR-45, FR-47).
export function lastTurnNumber({
  board,
  discards,
}: Pick<GameState, "board" | "discards">): number {
  // No turn laid the start tile (FR-15).
  return board.laidTiles.size - 1 + discards.length;
}
