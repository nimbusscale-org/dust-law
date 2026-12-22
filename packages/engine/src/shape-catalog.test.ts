import { describe, expect, it } from "vitest";
import { parseShapeCatalog, shapeCatalog } from "./shape-catalog.js";
import type { BorderPosition, Edge } from "./tile.js";

const BORDER_POSITIONS: Record<Edge, BorderPosition[]> = {
  north: ["NW", "NE"],
  east: ["EN", "ES"],
  south: ["SE", "SW"],
  west: ["WS", "WN"],
};
const EDGES: Edge[] = ["north", "east", "south", "west"];

describe.each(shapeCatalog.shapes)("the shape $id", ({ tile, weight }) => {
  it("has outpost edges and no other segment only when it holds an outpost", () => {
    const outpostEdges = EDGES.filter((edge) => tile.edges[edge] === "outpost");
    const otherSegments = [
      ...tile.bastionSegments,
      ...tile.roadSegments,
      ...tile.wastelandSegments,
    ];

    // FR-23, FR-24.
    expect(outpostEdges).toEqual(tile.hasOutpost ? EDGES : []);
    // FR-23.
    expect(tile.hasOutpost && otherSegments.length > 0).toBe(false);
  });

  it("ends each road segment that touches one edge at a junction or a gate", () => {
    const ends = [
      { type: "junction" },
      ...tile.bastionSegments.map(({ id }) => ({
        type: "gate",
        bastionSegmentId: id,
      })),
    ];
    const oneEdgeSegments = tile.roadSegments.filter(
      ({ edges }) => edges.length === 1,
    );

    for (const segment of oneEdgeSegments) {
      // FR-25.
      expect(ends).toContainEqual(segment.endsAt);
    }
  });

  it("puts each border position in the wasteland segments its edge calls for", () => {
    const expected = EDGES.filter((edge) =>
      ["road", "wasteland"].includes(tile.edges[edge]),
    ).flatMap((edge) => BORDER_POSITIONS[edge]);
    const covered = tile.wastelandSegments.flatMap(
      ({ borderPositions }) => borderPositions,
    );

    // TR-5.
    expect(covered.toSorted()).toEqual(expected.toSorted());
  });

  it("has a weight greater than zero", () => {
    // TR-7.
    expect(weight).toBeGreaterThan(0);
  });
});

describe("the shape catalog", () => {
  it("has a shape with each edge type that tiles join on", () => {
    const edgeTypes = shapeCatalog.shapes.flatMap(({ tile }) =>
      EDGES.map((edge) => tile.edges[edge]),
    );

    // TR-6.
    expect(edgeTypes).toEqual(
      expect.arrayContaining(["bastion", "road", "wasteland"]),
    );
  });

  it("has weights that add up to 100", () => {
    const total = shapeCatalog.shapes.reduce(
      (sum, { weight }) => sum + weight,
      0,
    );

    // TR-8.
    expect(total).toBe(100);
  });
});

describe("parseShapeCatalog", () => {
  const { hostileChance, shapes } = shapeCatalog;

  it("accepts data that matches the schema", () => {
    // CS-6.
    expect(parseShapeCatalog({ hostileChance, shapes })).toEqual(shapeCatalog);
  });

  it.each([
    { problem: "no shapes", data: { hostileChance } },
    { problem: "no hostile chance", data: { shapes } },
    {
      problem: "a hostile chance that isn't a number",
      data: { hostileChance: "15%", shapes },
    },
    {
      problem: "shapes with no weight",
      data: {
        hostileChance,
        shapes: shapes.map(({ id, tile }) => ({ id, tile })),
      },
    },
    {
      problem: "an unknown edge type",
      data: {
        hostileChance,
        shapes: shapes.map((shape) => ({
          ...shape,
          tile: {
            ...shape.tile,
            edges: { ...shape.tile.edges, north: "river" },
          },
        })),
      },
    },
    {
      problem: "an unknown border position",
      data: {
        hostileChance,
        shapes: shapes.map((shape) => ({
          ...shape,
          tile: {
            ...shape.tile,
            wastelandSegments: [
              { borderPositions: ["NN"], borderedBastionSegmentIds: [] },
            ],
          },
        })),
      },
    },
  ])("refuses data with $problem", ({ data }) => {
    // CS-6.
    expect(() => parseShapeCatalog(data)).toThrow();
  });
});
