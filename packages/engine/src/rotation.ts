import type { BorderPosition, Edge, EdgeType, Tile } from "./tile.js";

export type Rotation = 0 | 90 | 180 | 270;

const EDGES: readonly Edge[] = ["north", "east", "south", "west"];

// Where a 90° clockwise rotation moves each edge.
function turnEdge(edge: Edge): Edge {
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

// Where a 90° clockwise rotation moves each border position.
function turnBorderPosition(position: BorderPosition): BorderPosition {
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

// Each list keeps its order, so the returned tile's hostileSegment points at the same segment as
// the given tile's (FR-27).
function rotateQuarterTurn(tile: Tile): Tile {
  const edges: Record<Edge, EdgeType> = { ...tile.edges };
  for (const edge of EDGES) {
    edges[turnEdge(edge)] = tile.edges[edge];
  }
  return {
    ...tile,
    edges,
    bastionSegments: tile.bastionSegments.map((segment) => ({
      ...segment,
      edges: segment.edges.map(turnEdge),
    })),
    roadSegments: tile.roadSegments.map((segment) => ({
      ...segment,
      edges: segment.edges.map(turnEdge),
    })),
    wastelandSegments: tile.wastelandSegments.map((segment) => ({
      ...segment,
      borderPositions: segment.borderPositions.map(turnBorderPosition),
    })),
  };
}

// Turns the tile clockwise by the rotation, and returns a new tile.
export function rotateTile(tile: Tile, rotation: Rotation): Tile {
  let rotated: Tile = { ...tile };
  for (let turn = 0; turn < rotation / 90; turn += 1) {
    rotated = rotateQuarterTurn(rotated);
  }
  return rotated;
}
