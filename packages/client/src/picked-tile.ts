import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import type { Tile } from "@dust-law/engine/src/tile.js";

export interface PickedTile {
  // The tile's place in the current player's hand, from 0.
  readonly handIndex: number;
  // In its reference orientation, not turned by the rotation.
  readonly tile: Tile;
  readonly rotation: Rotation;
}

const NEXT_ROTATION: Readonly<Record<Rotation, Rotation>> = {
  0: 90,
  90: 180,
  180: 270,
  270: 0,
};

export function currentHand({
  players,
  currentPlayerId,
}: GameState): readonly Tile[] {
  return players.find(({ id }) => id === currentPlayerId)?.hand ?? [];
}

// Returns undefined outside the lay step, since only that step has a tile to pick, and when the hand
// has no tile at that place.
export function pickFromHand(
  gameState: GameState,
  handIndex: number,
): PickedTile | undefined {
  const tile = currentHand(gameState)[handIndex];
  return gameState.step.name === "lay" && tile !== undefined
    ? { handIndex, tile, rotation: 0 }
    : undefined;
}

export function rotatePickedTile(pickedTile: PickedTile): PickedTile {
  return { ...pickedTile, rotation: NEXT_ROTATION[pickedTile.rotation] };
}
