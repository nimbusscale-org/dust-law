// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Space,
} from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import {
  shapeCatalog,
  type Shape,
} from "@dust-law/engine/src/shape-catalog.js";
import type {
  Edge,
  HostileSegment,
  RoadSegment,
} from "@dust-law/engine/src/tile.js";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardView } from "./board-view.js";
import {
  distanceBetween,
  distanceToNearest,
  isInsidePolygon,
  quadraticCurve,
  samplePoints,
  turnPointsClockwise,
  type Curve,
  type Point,
} from "./tile-geometry.js";

type Segment = Pick<EnforcerSegment, "type" | "index">;

interface LaidShape {
  readonly shape: Shape;
  readonly segment: Segment;
  readonly hostileSegment?: HostileSegment;
}

interface Spot {
  readonly laidShape: LaidShape;
  // On the shape's tile in its reference orientation, whatever rotation it was laid in.
  readonly enforcer: Point;
  readonly hostile?: Point;
}

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const EDGES: Edge[] = ["north", "east", "south", "west"];
const CENTER: Point = [50, 50];
const LANDING_PAD_RADIUS = 24;
const HALF_ROAD_WIDTH = 5.25;

// An enforcer is about a quarter of a tile wide, and at least 60% of that. This is a little under
// half the smallest one's width.
const LEAST_DISTANCE_TO_TILE_EDGE = 6;

const EDGE_MIDDLES: Readonly<Record<Edge, Point>> = {
  north: [50, 0],
  east: [100, 50],
  south: [50, 100],
  west: [0, 50],
};

const BORDER_POINTS = new Map<string, Point>([
  ["NW", [25, 0]],
  ["NE", [75, 0]],
  ["EN", [100, 25]],
  ["ES", [100, 75]],
  ["SE", [75, 100]],
  ["SW", [25, 100]],
  ["WS", [0, 75]],
  ["WN", [0, 25]],
]);

function wallPoints(...curve: Curve): Point[] {
  return samplePoints(curve);
}

// The outline of each bastion segment in the shape catalog, by the edges it covers in the reference
// orientation. A single edge's outline is given for north.
const NORTH_OUTLINE = wallPoints([0, 0], [28, 36], [72, 36], [100, 0]);
const SHALLOW_OUTLINE = wallPoints([0, 0], [30, 25], [70, 25], [100, 0]);
const OUTLINES: Readonly<Record<string, readonly Point[]>> = {
  "north east": [
    ...wallPoints([0, 0], [37, 29], [71, 63], [100, 100]),
    [100, 0],
  ],
  "north east west": [
    ...wallPoints([0, 100], [28, 64], [72, 64], [100, 100]),
    [100, 0],
    [0, 0],
  ],
  "north south": [
    ...wallPoints([100, 0], [64, 28], [64, 72], [100, 100]),
    ...wallPoints([0, 100], [36, 72], [36, 28], [0, 0]),
  ],
  "north east south west": [
    ...wallPoints([0, 0], [0, 0], [100, 0], [100, 0]),
    ...wallPoints([100, 100], [100, 100], [0, 100], [0, 100]),
  ],
};

function distanceToTileEdge([x, y]: Point): number {
  return Math.min(x, y, 100 - x, 100 - y);
}

function turnClockwise(
  points: readonly Point[],
  turns: number,
): readonly Point[] {
  return turns === 0
    ? points
    : turnClockwise(turnPointsClockwise(points), turns - 1);
}

function bastionOutline(edges: readonly Edge[], shapeId: string) {
  const [edge = "north"] = edges;
  const northOutline =
    shapeId === "twin-corner" ? SHALLOW_OUTLINE : NORTH_OUTLINE;
  return (
    OUTLINES[edges.join(" ")] ??
    turnClockwise(northOutline, EDGES.indexOf(edge))
  );
}

// A road that ends at a gate is taken on past the tile's center here, to its bastion on any shape.
function roadPoints({ edges, endsAt }: RoadSegment): Point[] {
  const [start = CENTER, secondEdge] = edges.map((edge) => EDGE_MIDDLES[edge]);
  const [x, y] = start;
  const pastCenter: Point = [71 - 0.42 * x, 71 - 0.42 * y];
  const end = endsAt?.type === "gate" ? pastCenter : (secondEdge ?? CENTER);
  return samplePoints(quadraticCurve(start, CENTER, end));
}

// Every border position that can be reached from the point without crossing a road or a bastion.
function reachablePositions(
  start: Point,
  roads: readonly Point[][],
  bastions: readonly (readonly Point[])[],
): string {
  const reached = new Set<string>();
  const seen = new Set<string>();
  const waiting = [start];
  for (let point = waiting.pop(); point; point = waiting.pop()) {
    const [x, y] = point;
    const key = point.map((value) => value.toFixed(1)).join(" ");
    if (
      seen.has(key) ||
      distanceToTileEdge(point) <= 0 ||
      distanceToNearest(point, roads.flat()) < 3 ||
      bastions.some((outline) => isInsidePolygon([x, y], outline))
    ) {
      continue;
    }
    seen.add(key);
    for (const [position, borderPoint] of BORDER_POINTS) {
      if (distanceBetween(point, borderPoint) < 4) {
        reached.add(position);
      }
    }
    waiting.push([x + 3, y], [x - 3, y], [x, y + 3], [x, y - 3]);
  }
  return [...reached].toSorted().join(" ");
}

function segmentName({ type, index }: Segment): string {
  return type === "outpost" ? type : `${type}-${String(index)}`;
}

function indexOfRoadAt(point: Point, roads: readonly Point[][]): number {
  const distances = roads.map((road) => distanceToNearest(point, road));
  const nearest = Math.min(...distances);
  return nearest <= HALF_ROAD_WIDTH ? distances.indexOf(nearest) : -1;
}

function segmentAt({ id, tile }: Shape, point: Point): string {
  if (tile.hasOutpost) {
    return distanceBetween(point, CENTER) <= LANDING_PAD_RADIUS
      ? "outpost"
      : "off the landing pad";
  }
  const bastions = tile.bastionSegments.map(({ edges }) =>
    bastionOutline(edges, id),
  );
  const roads = tile.roadSegments.map((segment) =>
    roadPoints(segment).filter(
      (roadPoint) =>
        !bastions.some((outline) => isInsidePolygon(roadPoint, outline)),
    ),
  );
  const road = indexOfRoadAt(point, roads);
  if (road >= 0) {
    return `road-${String(road)}`;
  }
  const bastion = bastions.findIndex((outline) =>
    isInsidePolygon(point, outline),
  );
  if (bastion >= 0) {
    return `bastion-${String(bastion)}`;
  }
  const reached = reachablePositions(point, roads, bastions);
  const wasteland = tile.wastelandSegments.findIndex(
    ({ borderPositions }) => borderPositions.toSorted().join(" ") === reached,
  );
  return wasteland >= 0 ? `wasteland-${String(wasteland)}` : "no segment";
}

function hostileSegmentsOf({ tile }: Shape): HostileSegment[] {
  return (["bastion", "road", "wasteland"] as const).flatMap((type) =>
    Array.from(tile[`${type}Segments` as const].keys(), (index) => ({
      type,
      index,
    })),
  );
}

function segmentsOf(shape: Shape): Segment[] {
  return shape.tile.hasOutpost
    ? [{ type: "outpost", index: 0 }]
    : hostileSegmentsOf(shape);
}

// The shape once for each segment, with both a hostile and an enforcer on it.
function withHostileSegments(shape: Shape): LaidShape[] {
  return hostileSegmentsOf(shape).map((segment) => ({
    shape,
    segment,
    hostileSegment: segment,
  }));
}

function translationOf(selector: string): Point {
  const element = document.querySelector(selector);
  const transform = element?.getAttribute("transform") ?? "";
  const match = /^translate\(\s*([^\s,()]+)[\s,]+([^\s,()]+)\s*\)/.exec(
    transform,
  );
  if (match === null) {
    throw new Error(`"${transform}" on ${selector} has no translate first.`);
  }
  return [Number(match[1]), Number(match[2])];
}

// Lays each shape in a space of its own, with an enforcer on its segment, and gives where each
// enforcer and hostile is drawn.
function findSpots(
  laidShapes: readonly LaidShape[],
  rotation: Rotation,
): Spot[] {
  const turnBack = (point: Point): Point =>
    turnClockwise([point], (360 - rotation) / 90)[0] ?? point;
  const laid = laidShapes.map((laidShape, index) => {
    const space: Space = { x: (index % 10) - 5, y: Math.floor(index / 10) - 3 };
    return { laidShape, space };
  });
  const board = laid.reduce((current, { laidShape, space }) => {
    const { shape, hostileSegment } = laidShape;
    const tile = hostileSegment
      ? { ...shape.tile, hostileSegment }
      : shape.tile;
    return layTile(current, space, tile, rotation);
  }, emptyBoard);
  render(
    createElement(BoardView, {
      board,
      highlightedSpaces: [],
      onChooseSpace: () => undefined,
      enforcers: laid.map(({ laidShape, space }) => ({
        segment: { space, ...laidShape.segment },
        color: "#d62728",
      })),
    }),
  );
  return laid.map(({ laidShape, space }) => {
    const [x, y] = translationOf(
      `[data-enforcer="${spaceKey(space)} ${segmentName(laidShape.segment)}"]`,
    );
    const enforcer = turnBack([x - 100 * space.x, y - 100 * space.y]);
    if (laidShape.hostileSegment === undefined) {
      return { laidShape, enforcer };
    }
    const hostile = translationOf(
      `[data-space="${spaceKey(space)}"] [data-hostile]`,
    );
    return { laidShape, enforcer, hostile: turnBack(hostile) };
  });
}

function ownSegments(spots: readonly Spot[]): string[] {
  return spots.map(
    ({ laidShape: { shape, segment } }) =>
      `${shape.id} ${segmentName(segment)}`,
  );
}

function segmentsStoodIn(spots: readonly Spot[]): string[] {
  return spots.map(({ laidShape: { shape }, enforcer }) => {
    return distanceToTileEdge(enforcer) < LEAST_DISTANCE_TO_TILE_EDGE
      ? `${shape.id} at the tile's edge`
      : `${shape.id} ${segmentAt(shape, enforcer)}`;
  });
}

// Each test draws up to 76 tiles, which can take a slow computer longer than Vitest's 5 seconds.
vi.setConfig({ testTimeout: 30_000 });

afterEach(cleanup);

describe.each(ROTATIONS)("an enforcer on a tile laid at %i°", (rotation) => {
  it("stands in its own segment of every shape", () => {
    const laidShapes = shapeCatalog.shapes.flatMap((shape) =>
      segmentsOf(shape).map((segment) => ({ shape, segment })),
    );

    const spots = findSpots(laidShapes, rotation);

    // FR-128: each enforcer is drawn inside its tile, in the segment it's on, so a player can tell
    // which one that is.
    expect(segmentsStoodIn(spots)).toEqual(ownSegments(spots));
  });

  it("stands in a different spot from a hostile in its segment", () => {
    const laidShapes = shapeCatalog.shapes.flatMap(withHostileSegments);
    const spots = findSpots(laidShapes, rotation);

    // FR-128.
    expect(segmentsStoodIn(spots)).toEqual(ownSegments(spots));
    const hiding = spots.filter(
      ({ enforcer, hostile = enforcer }) =>
        distanceBetween(enforcer, hostile) < 4,
    );
    // FR-128: the enforcer doesn't hide the hostile.
    expect(ownSegments(hiding)).toEqual([]);
  });

  it("stands clear of a hostile when its segment has room for both", () => {
    const laidShapes = shapeCatalog.shapes
      .filter(({ id }) => ["open", "full", "road-straight"].includes(id))
      .flatMap(withHostileSegments);
    const spots = findSpots(laidShapes, rotation);

    expect(spots).toHaveLength(5);
    for (const { enforcer, hostile = enforcer } of spots) {
      // FR-128: a hostile reaches 16 from its middle, and an enforcer about 12.
      expect(distanceBetween(enforcer, hostile)).toBeGreaterThanOrEqual(22);
    }
  });
});
