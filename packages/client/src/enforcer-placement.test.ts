import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import { rotateTile } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegment, Tile } from "@dust-law/engine/src/tile.js";
import { describe, expect, it } from "vitest";
import { placeEnforcer } from "./enforcer-placement.js";

const HOSTILE_SEGMENT_TYPES = ["bastion", "road", "wasteland"] as const;

function hostileSegmentsOf(tile: Tile): HostileSegment[] {
  return HOSTILE_SEGMENT_TYPES.flatMap((type) =>
    Array.from(tile[`${type}Segments` as const].keys(), (index) => ({
      type,
      index,
    })),
  );
}

// Each shape as it is, then once with a hostile on each of its segments.
const TILES = shapeCatalog.shapes.flatMap(({ id, tile }) => [
  { name: id, tile },
  ...hostileSegmentsOf(tile).map((hostileSegment) => ({
    name: `${id} with a hostile in ${hostileSegment.type} ${String(hostileSegment.index)}`,
    tile: { ...tile, hostileSegment },
  })),
]);

function segmentsOf(tile: Tile): EnforcerSegment[] {
  const space = { x: 0, y: 0 };
  return tile.hasOutpost
    ? [{ space, type: "outpost", index: 0 }]
    : hostileSegmentsOf(tile).map((segment) => ({ space, ...segment }));
}

describe("placeEnforcer", () => {
  it.each(TILES)("turns each enforcer with its tile on $name", ({ tile }) => {
    for (const segment of segmentsOf(tile)) {
      const placed = placeEnforcer(segment, tile);
      let [x, y] = placed.center;
      for (const rotation of [90, 180, 270] as const) {
        const turned = placeEnforcer(segment, rotateTile(tile, rotation));
        [x, y] = [100 - y, x];

        // Bug: rounding errors picked which end of a road an enforcer stood at, so it could change
        // ends when the tile was laid in another rotation.
        expect(turned.center[0]).toBeCloseTo(x);
        expect(turned.center[1]).toBeCloseTo(y);
        expect(turned.scale).toBeCloseTo(placed.scale);
      }
    }
  });
});
