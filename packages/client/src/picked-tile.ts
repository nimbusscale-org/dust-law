import type { Rotation } from "@dust-law/engine/src/rotation.js";
import type { Shape } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegmentType, Tile } from "@dust-law/engine/src/tile.js";

export interface PickedTile {
  readonly shape: Shape;
  readonly rotation: Rotation;
  // The type of the segment the hostile sits in. Undefined when the tile has no hostile.
  readonly hostileType: HostileSegmentType | undefined;
}

const NEXT_ROTATION: Readonly<Record<Rotation, Rotation>> = {
  0: 90,
  90: 180,
  180: 270,
  270: 0,
};

export function pickShape(shape: Shape): PickedTile {
  return { shape, rotation: 0, hostileType: undefined };
}

export function rotatePickedTile(pickedTile: PickedTile): PickedTile {
  return { ...pickedTile, rotation: NEXT_ROTATION[pickedTile.rotation] };
}

export function unrotatedTile({ shape, hostileType }: PickedTile): Tile {
  return hostileType === undefined
    ? shape.tile
    : { ...shape.tile, hostileSegment: { type: hostileType, index: 0 } };
}

export function canCarryHostile(
  tile: Tile,
  hostileType: HostileSegmentType,
): boolean {
  switch (hostileType) {
    case "bastion":
      return tile.bastionSegments.length > 0;
    case "road":
      return tile.roadSegments.length > 0;
    case "wasteland":
      return tile.wastelandSegments.length > 0;
  }
}
