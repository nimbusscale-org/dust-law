import { describe, expect, it } from "vitest";
import { rotateTile } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function rotateClockwise(tile: Tile, times: number): Tile {
  let rotated = tile;
  for (let turn = 0; turn < times; turn += 1) {
    rotated = rotateTile(rotated, 90);
  }
  return rotated;
}

// The expected tiles are worked out by hand, so they don't come from the rotation code.
describe("rotateTile", () => {
  it("moves the edges, the segments and the hostile of wall-gate together", () => {
    const tile: Tile = {
      ...tileOfShape("wall-gate"),
      hostileSegment: { type: "road", index: 0 },
    };

    // FR-27.
    expect(rotateTile(tile, 90)).toEqual({
      edges: {
        north: "wasteland",
        east: "bastion",
        south: "wasteland",
        west: "road",
      },
      bastionSegments: [{ id: "b0", edges: ["east"] }],
      roadSegments: [
        {
          edges: ["west"],
          endsAt: { type: "gate", bastionSegmentId: "b0" },
        },
      ],
      wastelandSegments: [
        {
          borderPositions: ["WN", "NW", "NE"],
          borderedBastionSegmentIds: ["b0"],
        },
        {
          borderPositions: ["WS", "SW", "SE"],
          borderedBastionSegmentIds: ["b0"],
        },
      ],
      hasOutpost: false,
      hostileSegment: { type: "road", index: 0 },
    });
  });

  // road-straight has wasteland on all eight border positions, and wall-gate has none on NW or NE.
  it("moves every border position of road-straight", () => {
    // FR-27.
    expect(rotateTile(tileOfShape("road-straight"), 90)).toEqual({
      edges: {
        north: "wasteland",
        east: "road",
        south: "wasteland",
        west: "road",
      },
      bastionSegments: [],
      roadSegments: [{ edges: ["east", "west"] }],
      wastelandSegments: [
        {
          borderPositions: ["ES", "SE", "SW", "WS"],
          borderedBastionSegmentIds: [],
        },
        {
          borderPositions: ["WN", "NW", "NE", "EN"],
          borderedBastionSegmentIds: [],
        },
      ],
      hasOutpost: false,
    });
  });

  it.each(shapeCatalog.shapes)(
    "gives back $id after four 90° rotations",
    ({ tile }) => {
      // FR-27.
      expect(rotateClockwise(tile, 4)).toEqual(tile);
    },
  );

  it.each(shapeCatalog.shapes)(
    "rotates $id by 180° and 270° as two and three 90° rotations",
    ({ tile }) => {
      // FR-27: 180° and 270° move everything as two and three 90° rotations do.
      expect(rotateTile(tile, 180)).toEqual(rotateClockwise(tile, 2));
      expect(rotateTile(tile, 270)).toEqual(rotateClockwise(tile, 3));
    },
  );
});
