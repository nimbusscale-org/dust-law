import type { BastionSegment, Edge, Tile } from "@dust-law/engine/src/tile.js";
import {
  curvePathFromStart,
  formatPoint,
  samplePoints,
  turnCurveClockwise,
  turnPointsClockwise,
  type Curve,
  type Point,
} from "./tile-geometry.js";

// The outline runs along each wall in turn, then through each corner, then back to its start. The
// lines that join them lie on the tile's edges.
export interface BastionOutline {
  readonly edges: readonly Edge[];
  readonly walls: readonly Curve[];
  readonly corners: readonly Point[];
}

const NEXT_EDGE_CLOCKWISE: Readonly<Record<Edge, Edge>> = {
  north: "east",
  east: "south",
  south: "west",
  west: "north",
};

const SHALLOW_OUTLINE: BastionOutline = {
  edges: ["north"],
  walls: [
    [
      [0, 0],
      [30, 25],
      [70, 25],
      [100, 0],
    ],
  ],
  corners: [],
};

const OUTLINES: readonly BastionOutline[] = [
  {
    edges: ["north"],
    walls: [
      [
        [0, 0],
        [28, 36],
        [72, 36],
        [100, 0],
      ],
    ],
    corners: [],
  },
  {
    edges: ["north", "east"],
    walls: [
      [
        [0, 0],
        [37, 29],
        [71, 63],
        [100, 100],
      ],
    ],
    corners: [[100, 0]],
  },
  {
    edges: ["north", "east", "west"],
    walls: [
      [
        [0, 100],
        [28, 64],
        [72, 64],
        [100, 100],
      ],
    ],
    corners: [
      [100, 0],
      [0, 0],
    ],
  },
  {
    edges: ["north", "south"],
    walls: [
      [
        [100, 0],
        [64, 28],
        [64, 72],
        [100, 100],
      ],
      [
        [0, 100],
        [36, 72],
        [36, 28],
        [0, 0],
      ],
    ],
    corners: [],
  },
  {
    edges: ["north", "east", "south", "west"],
    walls: [],
    corners: [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
  },
];

// This turns the outline's points, not the finished drawing, so shadows fall down and to the right on
// every tile, whichever way round it was laid.
function turnOutlineClockwise(outline: BastionOutline): BastionOutline {
  return {
    edges: outline.edges.map((edge) => NEXT_EDGE_CLOCKWISE[edge]),
    walls: outline.walls.map(turnCurveClockwise),
    corners: turnPointsClockwise(outline.corners),
  };
}

function inEveryRotation(outline: BastionOutline): BastionOutline[] {
  const quarter = turnOutlineClockwise(outline);
  const half = turnOutlineClockwise(quarter);
  return [outline, quarter, half, turnOutlineClockwise(half)];
}

const TURNED_OUTLINES = OUTLINES.flatMap(inEveryRotation);
const TURNED_SHALLOW_OUTLINES = inEveryRotation(SHALLOW_OUTLINE);

function areAdjacent(one: Edge, other: Edge): boolean {
  return (
    NEXT_EDGE_CLOCKWISE[one] === other || NEXT_EDGE_CLOCKWISE[other] === one
  );
}

function isBesideAnotherBastionSegment(
  segment: BastionSegment,
  tile: Tile,
): boolean {
  return tile.bastionSegments.some(
    (other) =>
      other.id !== segment.id &&
      other.edges.some((otherEdge) =>
        segment.edges.some((edge) => areAdjacent(edge, otherEdge)),
      ),
  );
}

export function outlineBastionSegment(
  segment: BastionSegment,
  tile: Tile,
): BastionOutline {
  const candidates = isBesideAnotherBastionSegment(segment, tile)
    ? [...TURNED_SHALLOW_OUTLINES, ...TURNED_OUTLINES]
    : TURNED_OUTLINES;
  const outline = candidates.find(
    ({ edges }) =>
      edges.length === segment.edges.length &&
      edges.every((edge) => segment.edges.includes(edge)),
  );
  if (outline === undefined) {
    throw new Error(
      `No bastion outline covers the edges ${segment.edges.join(", ")}.`,
    );
  }
  return outline;
}

export function outlinePath({ walls, corners }: BastionOutline): string {
  const parts = [
    ...walls.map((wall) => formatPoint(wall[0]) + curvePathFromStart(wall)),
    ...corners.map(formatPoint),
  ];
  return `M${parts.join("L")}Z`;
}

export function outlinePolygon({ walls, corners }: BastionOutline): Point[] {
  return [...walls.flatMap(samplePoints), ...corners];
}
