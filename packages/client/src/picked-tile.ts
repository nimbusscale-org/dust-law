import type { Rotation } from "@dust-law/engine/src/rotation.js";
import type { Tile } from "@dust-law/engine/src/tile.js";

export interface PickedTile {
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

export function rotatePickedTile({ tile, rotation }: PickedTile): PickedTile {
  return { tile, rotation: NEXT_ROTATION[rotation] };
}
