// @vitest-environment jsdom
import { emptyBoard, layTile } from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { BoardView } from "./board-view.js";

afterEach(cleanup);

it("draws a road's marker below the others, whatever their sequence", () => {
  const space = { x: 0, y: 0 };
  const shape = shapeCatalog.shapes.find(({ id }) => id === "wall-bend");
  if (shape === undefined) {
    throw new Error('The shape catalog has no shape "wall-bend".');
  }
  const deployableSegments: EnforcerSegment[] = [
    { space, type: "wasteland", index: 0 },
    { space, type: "road", index: 0 },
  ];

  render(
    createElement(BoardView, {
      board: layTile(emptyBoard, space, shape.tile, 0),
      highlightedSpaces: [],
      onChooseSpace: () => undefined,
      deployableSegments,
    }),
  );

  const names = [...document.querySelectorAll("[data-deployable-segment]")].map(
    (marker) => marker.getAttribute("data-deployable-segment"),
  );
  // Bug: a road's marker listed last covered the middle of a wasteland's marker, so a tap there
  // chose the road.
  expect(names).toEqual(["0,0 road-0", "0,0 wasteland-0"]);
});
