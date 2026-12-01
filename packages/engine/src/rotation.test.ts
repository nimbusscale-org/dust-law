import { expect, test } from "vitest";

import { rotateTile } from "./rotation.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

test.each(shapeCatalog.shapes)(
  "rotating $id four times gives back the original",
  (shape) => {
    const tile: Tile = { edgeTypes: shape.edgeTypes, segments: shape.segments };
    let rotated = tile;
    for (let turn = 0; turn < 4; turn++) {
      rotated = rotateTile(rotated, 90);
    }

    // FR-27.
    expect(rotated).toEqual(tile);
  },
);

test("one rotation moves wall-gate's edges, segments and raider camp together", () => {
  const tile: Tile = {
    edgeTypes: {
      north: "bastion",
      east: "wasteland",
      south: "road",
      west: "wasteland",
    },
    segments: [
      { kind: "bastion", id: "b0", edges: ["north"] },
      {
        kind: "road",
        edges: ["south"],
        endsAt: { kind: "gate", bastionSegmentId: "b0" },
      },
      {
        kind: "wasteland",
        borderPositions: ["SW", "WS", "WN"],
        borderedBastionSegmentIds: ["b0"],
      },
      {
        kind: "wasteland",
        borderPositions: ["SE", "ES", "EN"],
        borderedBastionSegmentIds: ["b0"],
      },
    ],
    hostile: { segmentIndex: 1 },
  };

  const rotated = rotateTile(tile, 90);

  // FR-27.
  expect(rotated).toEqual({
    edgeTypes: {
      north: "wasteland",
      east: "bastion",
      south: "wasteland",
      west: "road",
    },
    segments: [
      { kind: "bastion", id: "b0", edges: ["east"] },
      {
        kind: "road",
        edges: ["west"],
        endsAt: { kind: "gate", bastionSegmentId: "b0" },
      },
      {
        kind: "wasteland",
        borderPositions: ["WN", "NW", "NE"],
        borderedBastionSegmentIds: ["b0"],
      },
      {
        kind: "wasteland",
        borderPositions: ["WS", "SW", "SE"],
        borderedBastionSegmentIds: ["b0"],
      },
    ],
    hostile: { segmentIndex: 1 },
  });
});
