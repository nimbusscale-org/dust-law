import {
  edgeSchema,
  type BorderPosition,
  type Edge,
  type Segment,
  type Tile,
} from "./tile.js";

export type Rotation = 0 | 90 | 180 | 270;

function edgeRotated90(edge: Edge): Edge {
  switch (edge) {
    case "north":
      return "east";
    case "east":
      return "south";
    case "south":
      return "west";
    case "west":
      return "north";
  }
}

function borderPositionRotated90(position: BorderPosition): BorderPosition {
  switch (position) {
    case "NW":
      return "EN";
    case "NE":
      return "ES";
    case "EN":
      return "SE";
    case "ES":
      return "SW";
    case "SE":
      return "WS";
    case "SW":
      return "WN";
    case "WS":
      return "NW";
    case "WN":
      return "NE";
  }
}

const STEPS_OF_90: Record<Rotation, number> = {
  0: 0,
  90: 1,
  180: 2,
  270: 3,
};

function rotateSegment90(segment: Segment): Segment {
  switch (segment.kind) {
    case "bastion":
    case "road":
      return {
        ...segment,
        edges: segment.edges.map((edge) => edgeRotated90(edge)),
      };
    case "wasteland":
      return {
        ...segment,
        borderPositions: segment.borderPositions.map((position) =>
          borderPositionRotated90(position),
        ),
      };
    case "outpost":
      return segment;
  }
}

// The hostile keeps its segment index, so it moves with its segment (FR-27).
function rotateTile90(tile: Tile): Tile {
  const edgeTypes = { ...tile.edgeTypes };
  for (const edge of edgeSchema.options) {
    edgeTypes[edgeRotated90(edge)] = tile.edgeTypes[edge];
  }
  return {
    ...tile,
    edgeTypes,
    segments: tile.segments.map(rotateSegment90),
  };
}

// Rotates the tile clockwise.
export function rotateTile(tile: Tile, rotation: Rotation): Tile {
  let rotated = tile;
  for (let step = 0; step < STEPS_OF_90[rotation]; step++) {
    rotated = rotateTile90(rotated);
  }
  return rotated;
}
