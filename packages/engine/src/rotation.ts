import {
  edgeSchema,
  type BorderPosition,
  type Edge,
  type Segment,
  type Tile,
} from "./tile.js";

export type Rotation = 0 | 90 | 180 | 270;

// A quarter turn is a 90° clockwise rotation.
function edgeAfterQuarterTurn(edge: Edge): Edge {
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

function borderPositionAfterQuarterTurn(
  position: BorderPosition,
): BorderPosition {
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

const QUARTER_TURNS: Record<Rotation, number> = {
  0: 0,
  90: 1,
  180: 2,
  270: 3,
};

function rotateSegmentQuarterTurn(segment: Segment): Segment {
  switch (segment.kind) {
    case "bastion":
    case "road":
      return {
        ...segment,
        edges: segment.edges.map((edge) => edgeAfterQuarterTurn(edge)),
      };
    case "wasteland":
      return {
        ...segment,
        borderPositions: segment.borderPositions.map((position) =>
          borderPositionAfterQuarterTurn(position),
        ),
      };
    case "outpost":
      return segment;
  }
}

// The hostile keeps its segment index, so it moves with its segment (FR-27).
function rotateQuarterTurn(tile: Tile): Tile {
  const edgeTypes = { ...tile.edgeTypes };
  for (const edge of edgeSchema.options) {
    edgeTypes[edgeAfterQuarterTurn(edge)] = tile.edgeTypes[edge];
  }
  return {
    ...tile,
    edgeTypes,
    segments: tile.segments.map(rotateSegmentQuarterTurn),
  };
}

// Turns the tile clockwise.
export function rotateTile(tile: Tile, rotation: Rotation): Tile {
  let rotated = tile;
  for (let turn = 0; turn < QUARTER_TURNS[rotation]; turn++) {
    rotated = rotateQuarterTurn(rotated);
  }
  return rotated;
}
