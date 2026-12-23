// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import {
  createRandomNumberGenerator,
  type RandomNumberGenerator,
} from "@dust-law/engine/src/random-number-generator.js";
import { rotateTile, type Rotation } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement, Fragment, StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { TileDrawing } from "./tile-drawing.js";

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const START_SPACE: Space = { x: 0, y: 0 };
const SEEDS_TO_TRY = 5000;

function layStartTile(): Board {
  const shape = shapeCatalog.shapes.find(({ id }) => id === "open");
  if (shape === undefined) {
    throw new Error('The shape catalog has no shape "open".');
  }
  return layTile(emptyBoard, START_SPACE, shape.tile, 0);
}

const START_BOARD = layStartTile();

function placementSpaces(
  board: Board,
  tile: Tile,
  rotation: Rotation,
): Space[] {
  return findPlacements(board, tile)
    .filter((placement) => placement.rotation === rotation)
    .map(({ space }) => space);
}

function placementKeys(board: Board, tile: Tile, rotation: Rotation): string[] {
  return placementSpaces(board, tile, rotation).map(spaceKey).toSorted();
}

// The parts of a tile's drawing that don't depend on its seed, which the page picks.
function drawnParts(element: Element): string[] {
  return [...element.querySelectorAll("[data-segment], [data-hostile]")].map(
    (part) => part.outerHTML,
  );
}

function expectedParts(tile: Tile, rotation: Rotation = 0): string[] {
  const drawing = createElement(TileDrawing, {
    tile: rotateTile(tile, rotation),
    seed: 0,
  });
  const holder = document.createElement("div");
  holder.innerHTML = `<svg>${renderToStaticMarkup(drawing)}</svg>`;
  return drawnParts(holder);
}

function looksDifferent(one: string[], other: string[]): boolean {
  return one.join() !== other.join();
}

function looksTurned(tile: Tile): boolean {
  return looksDifferent(expectedParts(tile), expectedParts(tile, 90));
}

// A seed is searched for, not written out, so a change to the shape catalog doesn't leave a test
// with draws that can't show what it checks.
function findSeed(
  isUseful: (firstTile: Tile, generator: RandomNumberGenerator) => boolean,
): number {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed += 1) {
    const generator = createRandomNumberGenerator(seed);
    if (isUseful(drawTile(START_BOARD, generator), generator)) {
      return seed;
    }
  }
  throw new Error("No seed gives the draws this test needs.");
}

function startDraws(seed: number): {
  generator: RandomNumberGenerator;
  firstTile: Tile;
} {
  const generator = createRandomNumberGenerator(seed);
  return { generator, firstTile: drawTile(START_BOARD, generator) };
}

function openPage(seed: number): void {
  render(createElement(DemoPage, { seed }));
}

function press(name: string): void {
  const [button, ...others] = [...document.querySelectorAll("button")].filter(
    (element) =>
      (element.getAttribute("aria-label") ?? element.textContent).trim() ===
      name,
  );
  if (button === undefined || others.length > 0) {
    throw new Error(`Expected exactly one button named "${name}".`);
  }
  fireEvent.click(button);
}

function findOne(selector: string): Element {
  const [element, ...others] = document.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(`Expected exactly one ${selector}.`);
  }
  return element;
}

function boardKeys(attribute: string): (string | null)[] {
  return [...findOne("svg[data-board]").querySelectorAll(`[${attribute}]`)]
    .map((element) => element.getAttribute(attribute))
    .toSorted();
}

function highlightedKeys(): (string | null)[] {
  return boardKeys("data-highlighted-space");
}

function laidKeys(): (string | null)[] {
  return boardKeys("data-space");
}

function pickedParts(): string[] {
  return drawnParts(findOne("[data-picked-tile]"));
}

function laidParts(space: Space): string[] {
  return drawnParts(findOne(`[data-space="${spaceKey(space)}"]`));
}

function choose(space: Space): void {
  fireEvent.click(findOne(`[data-highlighted-space="${spaceKey(space)}"]`));
}

function firstSpace(board: Board, tile: Tile, rotation: Rotation): Space {
  const [space] = placementSpaces(board, tile, rotation);
  if (space === undefined) {
    throw new Error("The tile fits nowhere in this rotation.");
  }
  return space;
}

function firstFittingRotation(board: Board, tile: Tile): Rotation {
  const [placement] = findPlacements(board, tile);
  if (placement === undefined) {
    throw new Error("The tile fits nowhere on the board.");
  }
  return placement.rotation;
}

function turnTo(rotation: Rotation): void {
  for (let turn = 0; turn < rotation / 90; turn += 1) {
    press("Rotate");
  }
}

afterEach(cleanup);

describe("the demo page when it opens", () => {
  it.each([1, 2, 3, 4, 5])(
    "has the start tile laid and a drawn tile picked, from seed %i",
    (seed) => {
      const { firstTile } = startDraws(seed);
      openPage(seed);

      // FR-15.
      expect(laidKeys()).toEqual(["0,0"]);
      // FR-97: the picked tile is the first one drawn, in its reference orientation.
      expect(pickedParts()).toEqual(expectedParts(firstTile));
      // FR-97.
      expect(highlightedKeys()).toEqual(
        placementKeys(START_BOARD, firstTile, 0),
      );
    },
  );

  it("shows the hostile in the segment it was drawn in", () => {
    const seed = findSeed(
      ({ hostileSegment }) =>
        hostileSegment !== undefined && hostileSegment.index > 0,
    );
    openPage(seed);

    // FR-26.
    expect(pickedParts()).toEqual(expectedParts(startDraws(seed).firstTile));
  });
});

describe("the Rotate button", () => {
  it("turns the picked tile, and the highlighted spaces follow", () => {
    const seed = findSeed(
      (tile) =>
        tile.hostileSegment !== undefined &&
        looksTurned(tile) &&
        placementKeys(START_BOARD, tile, 0).join() !==
          placementKeys(START_BOARD, tile, 90).join(),
    );
    const { firstTile } = startDraws(seed);
    openPage(seed);

    for (const rotation of [...ROTATIONS, 0] as const) {
      // FR-97.
      expect(highlightedKeys()).toEqual(
        placementKeys(START_BOARD, firstTile, rotation),
      );
      // FR-27.
      expect(pickedParts()).toEqual(expectedParts(firstTile, rotation));
      press("Rotate");
    }
  });
});

describe("choosing a space", () => {
  it("lays the picked tile there, and the next one is drawn after the deploy step", () => {
    const seed = findSeed((tile, generator) => {
      const [space] = placementSpaces(START_BOARD, tile, 90);
      return (
        space !== undefined &&
        tile.hostileSegment !== undefined &&
        looksTurned(tile) &&
        looksTurned(drawTile(layTile(START_BOARD, space, tile, 90), generator))
      );
    });
    const { generator, firstTile } = startDraws(seed);
    const space = firstSpace(START_BOARD, firstTile, 90);
    openPage(seed);
    press("Rotate");
    choose(space);

    // FR-98.
    expect(laidKeys()).toEqual(["0,0", spaceKey(space)].toSorted());
    // FR-98, FR-128.
    expect(laidParts(space)).toEqual(expectedParts(firstTile, 90));

    press("Skip");
    const board = layTile(START_BOARD, space, firstTile, 90);
    const nextTile = drawTile(board, generator);
    // FR-97: the next tile is picked, in its reference orientation.
    expect(pickedParts()).toEqual(expectedParts(nextTile));
    // FR-97.
    expect(highlightedKeys()).toEqual(placementKeys(board, nextTile, 0));
  });

  it("lays nothing when the space isn't highlighted", () => {
    const seed = findSeed(looksTurned);
    const { firstTile } = startDraws(seed);
    openPage(seed);
    fireEvent.click(findOne('[data-space="0,0"]'));
    fireEvent.click(findOne("svg[data-board]"));

    // FR-98.
    expect(laidKeys()).toEqual(["0,0"]);
    // FR-98: the same tile is still picked.
    expect(pickedParts()).toEqual(expectedParts(firstTile));
  });
});

describe("the Draw another tile button", () => {
  it("replaces the picked tile, and leaves the board as it was", () => {
    const seed = findSeed((tile, generator) => {
      const secondTile = drawTile(START_BOARD, generator);
      return (
        looksTurned(secondTile) &&
        looksDifferent(expectedParts(tile), expectedParts(secondTile))
      );
    });
    const { generator } = startDraws(seed);
    const secondTile = drawTile(START_BOARD, generator);
    openPage(seed);
    press("Rotate");
    press("Draw another tile");

    // FR-97: the new tile is picked, in its reference orientation.
    expect(pickedParts()).toEqual(expectedParts(secondTile));
    // FR-97.
    expect(highlightedKeys()).toEqual(
      placementKeys(START_BOARD, secondTile, 0),
    );
    // FR-98: only choosing a highlighted space lays a tile.
    expect(laidKeys()).toEqual(["0,0"]);
  });
});

describe.each([
  { mode: "on its own", wrapper: Fragment },
  { mode: "in StrictMode", wrapper: StrictMode },
])("the demo page $mode", ({ wrapper }) => {
  it.each([11, 12, 13])("takes every draw from seed %i", (seed) => {
    const { generator } = startDraws(seed);
    let board = START_BOARD;
    render(createElement(wrapper, null, createElement(DemoPage, { seed })));

    for (let round = 0; round < 6; round += 1) {
      press("Draw another tile");
      const tile = drawTile(board, generator);
      // TR-2.
      expect(pickedParts()).toEqual(expectedParts(tile));

      const rotation = firstFittingRotation(board, tile);
      const space = firstSpace(board, tile, rotation);
      turnTo(rotation);
      choose(space);
      press("Skip");
      board = layTile(board, space, tile, rotation);
      const nextTile = drawTile(board, generator);
      // TR-2.
      expect(pickedParts()).toEqual(expectedParts(nextTile));
      // FR-97.
      expect(highlightedKeys()).toEqual(placementKeys(board, nextTile, 0));
      // FR-98.
      expect(laidKeys()).toEqual([...board.laidTiles.keys()].toSorted());
    }
  });
});
