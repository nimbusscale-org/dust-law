import { expect, test } from "vitest";

import {
  parseShapeCatalog,
  shapeCatalog,
  type Shape,
} from "./shape-catalog.js";
import {
  edgeSchema,
  type BorderPosition,
  type Edge,
  type EdgeType,
} from "./tile.js";

const { shapes } = shapeCatalog;

const BORDER_POSITIONS_ON_EDGE: Record<Edge, BorderPosition[]> = {
  north: ["NW", "NE"],
  east: ["EN", "ES"],
  south: ["SE", "SW"],
  west: ["WS", "WN"],
};

function edgeTypesOf(shape: Shape): EdgeType[] {
  return Object.values(shape.edgeTypes);
}

function wastelandSegmentsHolding(
  shape: Shape,
  position: BorderPosition,
): number {
  return shape.segments.filter(
    (segment) =>
      segment.kind === "wasteland" &&
      segment.borderPositions.includes(position),
  ).length;
}

function holdsOutpost(shape: Shape): boolean {
  return shape.segments.some((segment) => segment.kind === "outpost");
}

test("a shape that holds an outpost has outpost edges and no other segment", () => {
  const outpostShapes = shapes.filter(holdsOutpost);
  expect(outpostShapes).not.toHaveLength(0);

  // FR-23.
  for (const shape of outpostShapes) {
    expect(edgeTypesOf(shape), shape.id).toEqual([
      "outpost",
      "outpost",
      "outpost",
      "outpost",
    ]);
    expect(shape.segments, shape.id).toHaveLength(1);
  }
});

test("only a shape that holds an outpost has an outpost edge", () => {
  const shapesWithOutpostEdge = shapes.filter((shape) =>
    edgeTypesOf(shape).includes("outpost"),
  );
  expect(shapesWithOutpostEdge).not.toHaveLength(0);

  // FR-24.
  for (const shape of shapesWithOutpostEdge) {
    expect(holdsOutpost(shape), shape.id).toBe(true);
  }
});

test("a road segment that touches one edge ends at a junction or a gate", () => {
  let roadSegmentsWithOneEdge = 0;
  for (const shape of shapes) {
    const bastionSegmentIds = shape.segments.flatMap((segment) =>
      segment.kind === "bastion" ? [segment.id] : [],
    );
    for (const segment of shape.segments) {
      if (segment.kind !== "road" || segment.edges.length !== 1) {
        continue;
      }
      roadSegmentsWithOneEdge++;
      const endsAt = segment.endsAt;

      // FR-25.
      expect(endsAt, shape.id).toBeDefined();
      // FR-25: a gate's bastion segment is on the same tile.
      if (endsAt?.kind === "gate") {
        expect(bastionSegmentIds, shape.id).toContain(endsAt.bastionSegmentId);
      }
    }
  }
  expect(roadSegmentsWithOneEdge).toBeGreaterThan(0);
});

test("each border position on a road or wasteland edge is in exactly one wasteland segment", () => {
  for (const shape of shapes) {
    const expected: Partial<Record<BorderPosition, number>> = {};
    const actual: Partial<Record<BorderPosition, number>> = {};
    for (const edge of edgeSchema.options) {
      const edgeType = shape.edgeTypes[edge];
      if (edgeType === "outpost") {
        continue;
      }
      for (const position of BORDER_POSITIONS_ON_EDGE[edge]) {
        expected[position] = edgeType === "bastion" ? 0 : 1;
        actual[position] = wastelandSegmentsHolding(shape, position);
      }
    }

    // TR-5.
    expect(actual, shape.id).toEqual(expected);
  }
});

test("the catalog has a shape with each of a bastion, a road and a wasteland edge", () => {
  const edgeTypes = new Set(shapes.flatMap(edgeTypesOf));

  // TR-6.
  expect(edgeTypes).toContain("bastion");
  expect(edgeTypes).toContain("road");
  expect(edgeTypes).toContain("wasteland");
});

test("every shape weight is greater than zero, and the weights add up to 100", () => {
  // TR-7.
  expect(shapes.filter((shape) => !(shape.weight > 0))).toEqual([]);

  // TR-8.
  expect(shapes.reduce((sum, shape) => sum + shape.weight, 0)).toBe(100);
});

test.each([
  {
    name: "an unknown edge type",
    data: {
      hostileChancePercent: 15,
      shapes: [
        {
          id: "open",
          weight: 100,
          edgeTypes: {
            north: "lava",
            east: "wasteland",
            south: "wasteland",
            west: "wasteland",
          },
          segments: [],
        },
      ],
    },
  },
  {
    name: "a shape with no segments field",
    data: {
      hostileChancePercent: 15,
      shapes: [
        {
          id: "open",
          weight: 100,
          edgeTypes: {
            north: "wasteland",
            east: "wasteland",
            south: "wasteland",
            west: "wasteland",
          },
        },
      ],
    },
  },
  {
    name: "a hostile chance written as text",
    data: { hostileChancePercent: "15", shapes: [] },
  },
])("a data file with $name is refused", ({ data }) => {
  // CS-6.
  expect(() => parseShapeCatalog(data)).toThrow(
    "The shape catalog doesn't match its schema",
  );
});
