import { describe, expect, it, vi } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { findPlacements } from "./placement.js";
import { createRandomNumberGenerator } from "./random-number-generator.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Shape } from "./shape-catalog.js";
import { drawTile } from "./tile-generator.js";
import type { HostileSegment, HostileSegmentType, Tile } from "./tile.js";

// The catalog gets values of its own here, so these tests still pass when the shipped ones change.
vi.mock(import("./shape-catalog.js"), async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    shapeCatalog: {
      hostileChance: 0.8,
      shapes: original.shapeCatalog.shapes.map((shape, index) => ({
        ...shape,
        weight: 1 + 4 * (index % 3),
      })),
    },
  };
});

const DRAW_COUNT = 2000;
const HOSTILE_SEGMENT_TYPES: readonly HostileSegmentType[] = [
  "bastion",
  "road",
  "wasteland",
];

interface Draw {
  readonly shape: Shape;
  readonly hostileSegment: HostileSegment | undefined;
}

interface HostileDraw {
  readonly shape: Shape;
  readonly hostileSegment: HostileSegment;
}

function boardWithOne(shapeId: string): Board {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0);
}

// Every shape fits next to a wall-road tile, which has bastion, road and wasteland edges.
const everyShapeFits = boardWithOne("wall-road");
// Only a shape with a road edge or an outpost edge fits next to a road-crossroads tile.
const onlySomeShapesFit = boardWithOne("road-crossroads");
const shapesThatFitRoads = shapeCatalog.shapes.filter(({ tile }) =>
  Object.values(tile.edges).some(
    (edgeType) => edgeType === "road" || edgeType === "outpost",
  ),
);

function withoutHostile(tile: Tile): Tile {
  return {
    edges: tile.edges,
    bastionSegments: tile.bastionSegments,
    roadSegments: tile.roadSegments,
    wastelandSegments: tile.wastelandSegments,
    hasOutpost: tile.hasOutpost,
  };
}

// The same text for two tiles only when they're the same shape in the same orientation.
function layoutText(tile: Tile): string {
  const { north, east, south, west } = tile.edges;
  return JSON.stringify([
    [north, east, south, west],
    tile.bastionSegments.map(({ edges }) => edges),
    tile.roadSegments.map(({ edges }) => edges),
    tile.wastelandSegments.map(({ borderPositions }) => borderPositions),
  ]);
}

function shapeOf(tile: Tile): Shape {
  const text = layoutText(tile);
  const shape = shapeCatalog.shapes.find(
    (candidate) => layoutText(candidate.tile) === text,
  );
  if (shape === undefined) {
    throw new Error(`No shape in the catalog is ${JSON.stringify(tile)}.`);
  }
  return shape;
}

function drawTiles(board: Board, seed: number): Tile[] {
  const randomNumberGenerator = createRandomNumberGenerator(seed);
  return Array.from({ length: DRAW_COUNT }, () =>
    drawTile(board, randomNumberGenerator),
  );
}

function drawMany(board: Board, seed: number): Draw[] {
  return drawTiles(board, seed).map((tile) => ({
    shape: shapeOf(tile),
    hostileSegment: tile.hostileSegment,
  }));
}

function drawHostiles(seed: number): HostileDraw[] {
  return drawMany(everyShapeFits, seed).flatMap(({ shape, hostileSegment }) =>
    hostileSegment === undefined ? [] : [{ shape, hostileSegment }],
  );
}

function segmentCount({ tile }: Shape, type: HostileSegmentType): number {
  switch (type) {
    case "bastion":
      return tile.bastionSegments.length;
    case "road":
      return tile.roadSegments.length;
    case "wasteland":
      return tile.wastelandSegments.length;
  }
}

function hostileKinds(shape: Shape): HostileSegmentType[] {
  return HOSTILE_SEGMENT_TYPES.filter((type) => segmentCount(shape, type) > 0);
}

// How far a count can be from its expected value: five standard deviations. A right generator goes
// past that for almost no seed.
function allowedDifference(total: number, chance: number): number {
  return 5 * Math.sqrt(total * chance * (1 - chance));
}

function differenceFromExpected(
  count: number,
  total: number,
  chance: number,
): number {
  return Math.abs(count - total * chance);
}

describe("the shape of a drawn tile", () => {
  it("is one from the shape catalog, in its reference orientation", () => {
    const shapeTiles = shapeCatalog.shapes.map(({ tile }) => tile);

    for (const tile of drawTiles(everyShapeFits, 1)) {
      // FR-22, FR-37.
      expect(shapeTiles).toContainEqual(withoutHostile(tile));
    }
  });

  it.each(["open", "outpost", "road-crossroads", "wall-road", "full"])(
    "fits the board at every step as the board grows from one %s tile",
    (shapeId) => {
      const randomNumberGenerator = createRandomNumberGenerator(2);
      let board = boardWithOne(shapeId);

      for (let step = 0; step < 25; step += 1) {
        const tile = drawTile(board, randomNumberGenerator);
        const placements = findPlacements(board, tile);
        // FR-32.
        expect(placements).not.toHaveLength(0);
        const placement = placements[(step * 7) % placements.length];
        if (placement !== undefined) {
          board = layTile(board, placement.space, tile, placement.rotation);
        }
      }
    },
  );

  it("is always one that fits, on a board that only some shapes fit", () => {
    const drawnIds = new Set(
      drawMany(onlySomeShapesFit, 3).map(({ shape }) => shape.id),
    );

    // FR-32.
    expect([...drawnIds].toSorted()).toEqual(
      shapesThatFitRoads.map(({ id }) => id).toSorted(),
    );
  });

  it.each([
    {
      fits: "every shape fits",
      board: everyShapeFits,
      shapes: shapeCatalog.shapes,
    },
    {
      fits: "only some shapes fit",
      board: onlySomeShapesFit,
      shapes: shapesThatFitRoads,
    },
  ])(
    "comes out in proportion to the shape weights when $fits",
    ({ board, shapes }) => {
      const draws = drawMany(board, 4);
      const totalWeight = shapes.reduce((sum, { weight }) => sum + weight, 0);

      for (const { id, weight } of shapes) {
        const count = draws.filter(({ shape }) => shape.id === id).length;
        const chance = weight / totalWeight;
        // FR-33.
        expect(
          differenceFromExpected(count, DRAW_COUNT, chance),
          `${id} was drawn ${String(count)} times`,
        ).toBeLessThanOrEqual(allowedDifference(DRAW_COUNT, chance));
      }
    },
  );
});

describe("the hostile on a drawn tile", () => {
  it("comes as often as the hostile chance on shapes that can carry one", () => {
    const draws = drawMany(everyShapeFits, 5).filter(
      ({ shape }) => !shape.tile.hasOutpost,
    );
    const count = draws.filter(
      ({ hostileSegment }) => hostileSegment !== undefined,
    ).length;
    const { hostileChance } = shapeCatalog;

    // FR-34.
    expect(
      differenceFromExpected(count, draws.length, hostileChance),
      `${String(count)} of ${String(draws.length)} tiles got a hostile`,
    ).toBeLessThanOrEqual(allowedDifference(draws.length, hostileChance));
  });

  it("never comes on an outpost", () => {
    const outposts = drawMany(everyShapeFits, 6).filter(
      ({ shape }) => shape.tile.hasOutpost,
    );

    expect(outposts).not.toHaveLength(0);
    for (const { hostileSegment } of outposts) {
      // FR-34.
      expect(hostileSegment).toBeUndefined();
    }
  });

  it("sits in a segment that the tile has", () => {
    for (const { shape, hostileSegment } of drawHostiles(7)) {
      const { type, index } = hostileSegment;
      const indexes = [...Array(segmentCount(shape, type)).keys()];
      // FR-26.
      expect(indexes, `${type} on ${shape.id}`).toContain(index);
    }
  });

  it("is each kind that its shape has a segment for equally often", () => {
    const hostilesByKinds = Map.groupBy(drawHostiles(8), ({ shape }) =>
      hostileKinds(shape).join(", "),
    );

    expect(hostilesByKinds.size).toBeGreaterThan(1);
    for (const [kinds, hostiles] of hostilesByKinds) {
      const chance = 1 / kinds.split(", ").length;
      for (const kind of kinds.split(", ")) {
        const count = hostiles.filter(
          ({ hostileSegment }) => hostileSegment.type === kind,
        ).length;
        // FR-35.
        expect(
          differenceFromExpected(count, hostiles.length, chance),
          `${kind} came ${String(count)} times on shapes with ${kinds}`,
        ).toBeLessThanOrEqual(allowedDifference(hostiles.length, chance));
      }
    }
  });

  it("is in each segment of its kind equally often", () => {
    const hostiles = drawHostiles(9);

    for (const type of HOSTILE_SEGMENT_TYPES) {
      const hostilesByCount = Map.groupBy(
        hostiles.filter(({ hostileSegment }) => hostileSegment.type === type),
        ({ shape }) => segmentCount(shape, type),
      );
      expect(hostilesByCount.size).toBeGreaterThan(1);
      for (const [segments, group] of hostilesByCount) {
        for (let place = 0; place < segments; place += 1) {
          const count = group.filter(
            ({ hostileSegment }) => hostileSegment.index === place,
          ).length;
          // FR-36.
          expect(
            differenceFromExpected(count, group.length, 1 / segments),
            `${type} ${String(place)} of ${String(segments)} came ${String(count)} times`,
          ).toBeLessThanOrEqual(allowedDifference(group.length, 1 / segments));
        }
      }
    }
  });
});

describe("drawing with a seed", () => {
  it("gives the same tiles for the same seed and the same boards", () => {
    const first = createRandomNumberGenerator(10);
    const second = createRandomNumberGenerator(10);
    let board = everyShapeFits;

    for (let step = 0; step < 25; step += 1) {
      const tile = drawTile(board, first);
      // TR-2.
      expect(drawTile(board, second)).toEqual(tile);
      const [placement] = findPlacements(board, tile);
      if (placement !== undefined) {
        board = layTile(board, placement.space, tile, placement.rotation);
      }
    }
  });
});
