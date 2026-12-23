import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegment, Tile } from "@dust-law/engine/src/tile.js";
import { describe, expect, it } from "vitest";
import { placeHostile } from "./hostile-placement.js";
import { layOutTile } from "./tile-layout.js";

const WALL_DEPTH = 27;

function centerOnShape(
  shapeId: string,
  hostileSegment: HostileSegment,
): { x: number; y: number } {
  const tile: Tile | undefined = shapeCatalog.shapes.find(
    ({ id }) => id === shapeId,
  )?.tile;
  if (tile === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  const { center } = placeHostile(hostileSegment, tile, layOutTile(tile));
  return { x: center[0], y: center[1] };
}

describe("placeHostile", () => {
  it("puts a mutant warren on its own side of a road", () => {
    const east = centerOnShape("road-straight", {
      type: "wasteland",
      index: 0,
    });
    const west = centerOnShape("road-straight", {
      type: "wasteland",
      index: 1,
    });

    // FR-26: the hostile is drawn inside the one segment it sits in.
    expect(east.x).toBeGreaterThan(50);
    expect(west.x).toBeLessThan(50);
  });

  it("puts a mutant warren in its own quarter of a gatehouse's wastelands", () => {
    const [northeast, southeast, southwest, northwest] = [0, 1, 2, 3].map(
      (index) => centerOnShape("gatehouse", { type: "wasteland", index }),
    );

    // FR-26: the hostile is drawn inside the one segment it sits in.
    expect(northeast?.x).toBeGreaterThan(100 - WALL_DEPTH);
    expect(northeast?.y).toBeLessThan(50);
    expect(southeast?.x).toBeGreaterThan(100 - WALL_DEPTH);
    expect(southeast?.y).toBeGreaterThan(50);
    expect(southwest?.x).toBeLessThan(WALL_DEPTH);
    expect(southwest?.y).toBeGreaterThan(50);
    expect(northwest?.x).toBeLessThan(WALL_DEPTH);
    expect(northwest?.y).toBeLessThan(50);
  });

  it("puts a gang stronghold in its own bastion segment", () => {
    const north = centerOnShape("twin-walls", { type: "bastion", index: 0 });
    const south = centerOnShape("twin-walls", { type: "bastion", index: 1 });

    // FR-26: the hostile is drawn inside the one segment it sits in.
    expect(north.y).toBeLessThan(WALL_DEPTH);
    expect(south.y).toBeGreaterThan(100 - WALL_DEPTH);
  });
});
