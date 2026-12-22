import { adjacentSpaces, surroundingSpaces, tileAt } from "./board.js";
import type { Board, Space } from "./board.js";
import { featureOf } from "./feature.js";
import type { Feature, LaidSegment } from "./feature.js";
import { OPPOSITE_EDGE } from "./placement.js";
import type { Edge, Tile } from "./tile.js";

export interface Finished {
  readonly features: readonly Feature[];
  readonly outposts: readonly Space[];
}

function segmentEdges(tile: Tile, segment: LaidSegment): readonly Edge[] {
  switch (segment.type) {
    case "bastion":
      return tile.bastionSegments[segment.index]?.edges ?? [];
    case "road":
      return tile.roadSegments[segment.index]?.edges ?? [];
    case "wasteland":
      return [];
  }
}

// Meets FR-56 and FR-57. A wasteland is never finished (F-SEC-9).
export function isFeatureFinished(board: Board, feature: Feature): boolean {
  if (feature.type === "wasteland") {
    return false;
  }
  return feature.segments.every((segment) => {
    const tile = tileAt(board, segment.space);
    if (tile === undefined) {
      return false;
    }
    const edges = segmentEdges(tile, segment);
    return adjacentSpaces(segment.space).every(
      ({ space, edge }) =>
        !edges.includes(edge) || tileAt(board, space) !== undefined,
    );
  });
}

// Meets FR-58.
export function isOutpostFinished(board: Board, space: Space): boolean {
  if (tileAt(board, space)?.hasOutpost !== true) {
    return false;
  }
  return surroundingSpaces(space).every(
    (surrounding) => tileAt(board, surrounding) !== undefined,
  );
}

function bastionAndRoadSegments(tile: Tile, space: Space): LaidSegment[] {
  const segments: LaidSegment[] = [];
  for (let index = 0; index < tile.bastionSegments.length; index += 1) {
    segments.push({ space, type: "bastion", index });
  }
  for (let index = 0; index < tile.roadSegments.length; index += 1) {
    segments.push({ space, type: "road", index });
  }
  return segments;
}

function segmentsFacing(board: Board, space: Space): LaidSegment[] {
  const facing: LaidSegment[] = [];
  for (const { space: adjacent, edge } of adjacentSpaces(space)) {
    const tile = tileAt(board, adjacent);
    if (tile === undefined) {
      continue;
    }
    const sharedEdge = OPPOSITE_EDGE[edge];
    facing.push(
      ...bastionAndRoadSegments(tile, adjacent).filter((segment) =>
        segmentEdges(tile, segment).includes(sharedEdge),
      ),
    );
  }
  return facing;
}

function isSameSegment(a: LaidSegment, b: LaidSegment): boolean {
  return (
    a.space.x === b.space.x &&
    a.space.y === b.space.y &&
    a.type === b.type &&
    a.index === b.index
  );
}

// Each feature this checks is on the laid tile or has an edge on the laid tile's space. Each outpost
// it checks is on the laid tile or in one of the space's eight surrounding spaces. So each one
// touched an empty space before the tile was laid, and none of them was finished then.
export function findFinished(board: Board, space: Space): Finished {
  const laidTile = tileAt(board, space);
  if (laidTile === undefined) {
    return { features: [], outposts: [] };
  }
  const features: Feature[] = [];
  // A road can end at an outpost (FR-30), so a laid outpost tile can finish a road it has no
  // segment of.
  const candidates = [
    ...bastionAndRoadSegments(laidTile, space),
    ...segmentsFacing(board, space),
  ];
  for (const candidate of candidates) {
    const alreadyListed = features.some((feature) =>
      feature.segments.some((segment) => isSameSegment(segment, candidate)),
    );
    if (alreadyListed) {
      continue;
    }
    const feature = featureOf(board, candidate);
    if (feature !== undefined && isFeatureFinished(board, feature)) {
      features.push(feature);
    }
  }
  const outposts = [space, ...surroundingSpaces(space)].filter((candidate) =>
    isOutpostFinished(board, candidate),
  );
  return { features, outposts };
}
