import { adjacentSpaces, spaceKey, tileAt } from "./board.js";
import type { Board, Space } from "./board.js";
import { OPPOSITE_EDGE } from "./placement.js";
import type { BorderPosition, Edge, Tile } from "./tile.js";

const FEATURE_TYPES = ["bastion", "road", "wasteland"] as const;

export type FeatureType = (typeof FEATURE_TYPES)[number];

export interface LaidSegment {
  readonly space: Space;
  readonly type: FeatureType;
  // The segment's place, from 0, in the laid tile's list of segments of that type.
  readonly index: number;
}

export interface Feature {
  readonly type: FeatureType;
  readonly segments: readonly LaidSegment[];
  readonly hostileCount: number;
}

function borderPositionEdge(position: BorderPosition): Edge {
  switch (position) {
    case "NW":
    case "NE":
      return "north";
    case "EN":
    case "ES":
      return "east";
    case "SE":
    case "SW":
      return "south";
    case "WS":
    case "WN":
      return "west";
  }
}

function facingBorderPosition(position: BorderPosition): BorderPosition {
  switch (position) {
    case "NE":
      return "SE";
    case "NW":
      return "SW";
    case "EN":
      return "WN";
    case "ES":
      return "WS";
    case "SE":
      return "NE";
    case "SW":
      return "NW";
    case "WN":
      return "EN";
    case "WS":
      return "ES";
  }
}

function spaceAcross(space: Space, edge: Edge): Space {
  const adjacent = adjacentSpaces(space).find(
    (candidate) => candidate.edge === edge,
  );
  if (adjacent === undefined) {
    throw new Error(`No space is across the ${edge} edge.`);
  }
  return adjacent.space;
}

function edgeSegmentsOf(
  tile: Tile,
  type: "bastion" | "road",
): readonly { readonly edges: readonly Edge[] }[] {
  return type === "bastion" ? tile.bastionSegments : tile.roadSegments;
}

export function segmentEdges(
  tile: Tile,
  { type, index }: Pick<LaidSegment, "type" | "index">,
): readonly Edge[] {
  return type === "wasteland"
    ? (tile.wastelandSegments[index]?.borderPositions ?? []).map(
        borderPositionEdge,
      )
    : (edgeSegmentsOf(tile, type)[index]?.edges ?? []);
}

function segmentCount(tile: Tile, type: FeatureType): number {
  switch (type) {
    case "bastion":
      return tile.bastionSegments.length;
    case "road":
      return tile.roadSegments.length;
    case "wasteland":
      return tile.wastelandSegments.length;
  }
}

// Leaves out an outpost.
export function segmentsOnTile(
  tile: Tile,
  space: Space,
): readonly LaidSegment[] {
  return FEATURE_TYPES.flatMap((type) =>
    Array.from({ length: segmentCount(tile, type) }, (unused, index) => ({
      space,
      type,
      index,
    })),
  );
}

interface ComparableSegment {
  readonly space: Space;
  readonly type: FeatureType | "outpost";
  readonly index: number;
}

export function isSameSegment(
  a: ComparableSegment,
  b: ComparableSegment,
): boolean {
  return (
    a.space.x === b.space.x &&
    a.space.y === b.space.y &&
    a.type === b.type &&
    a.index === b.index
  );
}

// Meets FR-28 and FR-30.
function joinsAcrossEdges(
  board: Board,
  space: Space,
  type: "bastion" | "road",
  edges: readonly Edge[],
): readonly LaidSegment[] {
  const joined: LaidSegment[] = [];
  for (const edge of edges) {
    const across = spaceAcross(space, edge);
    const tile = tileAt(board, across);
    if (tile === undefined) {
      continue;
    }
    const facingEdge = OPPOSITE_EDGE[edge];
    const index = edgeSegmentsOf(tile, type).findIndex((segment) =>
      segment.edges.includes(facingEdge),
    );
    if (index !== -1) {
      joined.push({ space: across, type, index });
    }
  }
  return joined;
}

// Meets FR-29.
function joinsAcrossBorderPositions(
  board: Board,
  space: Space,
  positions: readonly BorderPosition[],
): readonly LaidSegment[] {
  const joined: LaidSegment[] = [];
  for (const position of positions) {
    const across = spaceAcross(space, borderPositionEdge(position));
    const tile = tileAt(board, across);
    if (tile === undefined) {
      continue;
    }
    const facing = facingBorderPosition(position);
    const index = tile.wastelandSegments.findIndex((segment) =>
      segment.borderPositions.includes(facing),
    );
    if (index !== -1) {
      joined.push({ space: across, type: "wasteland", index });
    }
  }
  return joined;
}

function joinedSegments(
  board: Board,
  { space, type, index }: LaidSegment,
): readonly LaidSegment[] {
  const tile = tileAt(board, space);
  if (tile === undefined) {
    return [];
  }
  if (type === "wasteland") {
    return joinsAcrossBorderPositions(
      board,
      space,
      tile.wastelandSegments[index]?.borderPositions ?? [],
    );
  }
  return joinsAcrossEdges(
    board,
    space,
    type,
    segmentEdges(tile, { type, index }),
  );
}

export function laidSegmentKey({ space, type, index }: LaidSegment): string {
  return `${spaceKey(space)}/${type}/${String(index)}`;
}

function carriesHostile(board: Board, segment: LaidSegment): boolean {
  const hostile = tileAt(board, segment.space)?.hostileSegment;
  return hostile?.type === segment.type && hostile.index === segment.index;
}

// Works the feature out from the laid tiles on each call, so the feature it returns can't disagree
// with them.
export function featureOf(
  board: Board,
  segment: LaidSegment,
): Feature | undefined {
  const startTile = tileAt(board, segment.space);
  if (
    startTile === undefined ||
    !Number.isInteger(segment.index) ||
    segment.index < 0 ||
    segment.index >= segmentCount(startTile, segment.type)
  ) {
    return undefined;
  }
  const found = new Map<string, LaidSegment>([
    [laidSegmentKey(segment), segment],
  ]);
  const toVisit: LaidSegment[] = [segment];
  for (let next = toVisit.pop(); next !== undefined; next = toVisit.pop()) {
    for (const joined of joinedSegments(board, next)) {
      const key = laidSegmentKey(joined);
      if (!found.has(key)) {
        found.set(key, joined);
        toVisit.push(joined);
      }
    }
  }
  const segments = [...found.values()];
  return {
    type: segment.type,
    segments,
    // Meets FR-31.
    hostileCount: segments.filter((laid) => carriesHostile(board, laid)).length,
  };
}

// Meets FR-62.
export function countTiles({
  segments,
}: {
  readonly segments: readonly { readonly space: Space }[];
}): number {
  return new Set(segments.map(({ space }) => spaceKey(space))).size;
}
