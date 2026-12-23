import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { expect, it } from "vitest";
import { layOutTile } from "./tile-layout.js";
import { scatterOnTile } from "./tile-scatter.js";
import { ROCK_SHADOW_OFFSET, ROOFTOP_SHADOW_OFFSET } from "./tile-sizes.js";

it("keeps each rock, each rooftop and their shadows inside the tile", () => {
  const farthest = shapeCatalog.shapes.flatMap(({ tile }) => {
    const layout = layOutTile(tile);
    return Array.from(new Array<number>(50).keys(), (seed) => {
      const { rocks, rooftops } = scatterOnTile(layout, undefined, seed);
      return Math.max(
        0,
        ...rocks.flatMap(({ center, corners }) =>
          corners.flatMap(([x, y]) => [
            center[0] + x + ROCK_SHADOW_OFFSET[0],
            center[1] + y + ROCK_SHADOW_OFFSET[1],
          ]),
        ),
        ...rooftops.flatMap(({ center, width, roofDepth, frontHeight }) => [
          center[0] + width / 2 + ROOFTOP_SHADOW_OFFSET,
          center[1] + (roofDepth + frontHeight) / 2 + ROOFTOP_SHADOW_OFFSET,
        ]),
      );
    });
  });

  // Bug: the tile's edge cut off the shadow of a large rooftop near it.
  expect(Math.max(...farthest)).toBeLessThanOrEqual(100);
});
