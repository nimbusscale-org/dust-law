// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Board,
  type Space,
} from "@dust-law/engine/src/board.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { rotateTile, type Rotation } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegmentType, Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { TileDrawing } from "./tile-drawing.js";

const ROTATIONS: Rotation[] = [0, 90, 180, 270];

const HOSTILE_BUTTONS: { name: string; type: HostileSegmentType }[] = [
  { name: "Gang stronghold", type: "bastion" },
  { name: "Raider camp", type: "road" },
  { name: "Mutant warren", type: "wasteland" },
];

function shapeTile(id: string): Tile {
  const shape = shapeCatalog.shapes.find((candidate) => candidate.id === id);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape "${id}".`);
  }
  return shape.tile;
}

const START_TILE = shapeTile("open");
const START_BOARD = layTile(emptyBoard, { x: 0, y: 0 }, START_TILE, 0);

function hasSegment(tile: Tile, type: HostileSegmentType): boolean {
  switch (type) {
    case "bastion":
      return tile.bastionSegments.length > 0;
    case "road":
      return tile.roadSegments.length > 0;
    case "wasteland":
      return tile.wastelandSegments.length > 0;
  }
}

function withHostile(tile: Tile, type: HostileSegmentType): Tile {
  return { ...tile, hostileSegment: { type, index: 0 } };
}

// Testing Library's search by role takes over a minute in all here, since the page holds a drawing of
// every shape.
function button(name: string): Element {
  const [found, ...others] = [...document.querySelectorAll("button")].filter(
    (element) =>
      (element.getAttribute("aria-label") ?? element.textContent).trim() ===
      name,
  );
  if (found === undefined || others.length > 0) {
    throw new Error(
      `Expected one button named "${name}", and found ${String(found ? others.length + 1 : 0)}.`,
    );
  }
  return found;
}

function press(name: string): void {
  fireEvent.click(button(name));
}

function findOne(selector: string): Element {
  const [element, ...others] = document.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(
      `Expected one ${selector}, and found ${String(element ? others.length + 1 : 0)}.`,
    );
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

function placementKeys(board: Board, tile: Tile, rotation: Rotation): string[] {
  return findPlacements(board, tile)
    .filter((placement) => placement.rotation === rotation)
    .map(({ space }) => spaceKey(space))
    .toSorted();
}

function choose(space: Space): void {
  fireEvent.click(findOne(`[data-highlighted-space="${spaceKey(space)}"]`));
}

// The parts of a tile's drawing that don't depend on its seed, which the page picks.
function drawnParts(element: Element): string[] {
  return [...element.querySelectorAll("[data-segment], [data-hostile]")].map(
    (part) => part.outerHTML,
  );
}

function expectedParts(tile: Tile): string[] {
  const holder = document.createElement("div");
  holder.innerHTML = `<svg>${renderToStaticMarkup(createElement(TileDrawing, { tile, seed: 0 }))}</svg>`;
  return drawnParts(holder);
}

function pickedParts(): string[] {
  return drawnParts(findOne("[data-picked-tile]"));
}

function laidParts(space: Space): string[] {
  return drawnParts(findOne(`[data-space="${spaceKey(space)}"]`));
}

beforeEach(() => {
  render(createElement(DemoPage));
});

afterEach(cleanup);

describe("the demo page when it opens", () => {
  it("shows the start tile alone at space 0, 0", () => {
    // FR-15.
    expect(laidKeys()).toEqual(["0,0"]);
    // FR-15: the start tile is open wasteland with no hostile.
    expect(laidParts({ x: 0, y: 0 })).toEqual([]);
  });

  it("has no tile picked, so it highlights no space", () => {
    const pressedShapes = shapeCatalog.shapes.filter(
      ({ id }) => button(id).getAttribute("aria-pressed") === "true",
    );

    // FR-97.
    expect(pressedShapes).toEqual([]);
    // FR-97.
    expect(highlightedKeys()).toEqual([]);
  });
});

describe.each(shapeCatalog.shapes)("the shape $id", ({ id, tile }) => {
  it("can be picked, and is then the only shape picked", () => {
    press(id === "wall" ? "corner" : "wall");
    press(id);

    const pressedShapes = shapeCatalog.shapes
      .map((shape) => shape.id)
      .filter((name) => button(name).getAttribute("aria-pressed") === "true");
    // FR-97: the player can see which tile they picked.
    expect(pressedShapes).toEqual([id]);
    // FR-97: the picked tile starts in its reference orientation.
    expect(pickedParts()).toEqual(expectedParts(tile));
  });

  it("highlights the spaces where it fits in its current rotation", () => {
    press(id);
    for (const rotation of [...ROTATIONS, 0] as const) {
      // FR-97.
      expect(highlightedKeys()).toEqual(
        placementKeys(START_BOARD, tile, rotation),
      );
      // FR-27.
      expect(pickedParts()).toEqual(expectedParts(rotateTile(tile, rotation)));
      press("Rotate");
    }
  });

  it("can carry each hostile it has a segment for, and no other", () => {
    press(id);
    for (const { name, type } of HOSTILE_BUTTONS) {
      const canCarry = hasSegment(tile, type);
      // FR-26.
      expect(button(name).matches(":disabled")).toBe(!canCarry);
      if (canCarry) {
        press(name);
        // FR-26.
        expect(pickedParts()).toEqual(expectedParts(withHostile(tile, type)));
      }
    }

    press("No hostile");
    // FR-26: a tile can also carry no hostile.
    expect(pickedParts()).toEqual(expectedParts(tile));
  });
});

describe("a picked tile", () => {
  it("is highlighted on the sides that match as it's rotated", () => {
    press("wall-gate");
    // FR-97: only its east and west edges are wasteland, like the start tile's edges.
    expect(highlightedKeys()).toEqual(["-1,0", "1,0"]);

    press("Rotate");
    // FR-97: a turn of 90° puts its wasteland edges at north and south.
    expect(highlightedKeys()).toEqual(["0,-1", "0,1"]);
  });

  it("is turned with its hostile", () => {
    const tile = withHostile(shapeTile("wall-gate"), "road");
    press("wall-gate");
    press("Raider camp");
    press("Rotate");

    // FR-27.
    expect(pickedParts()).toEqual(expectedParts(rotateTile(tile, 90)));
  });

  it("starts again unturned and with no hostile when a shape is picked", () => {
    press("wall-gate");
    press("Raider camp");
    press("Rotate");
    press("wall-road");

    const tile = shapeTile("wall-road");
    // FR-97.
    expect(highlightedKeys()).toEqual(placementKeys(START_BOARD, tile, 0));
    // FR-97: the picked tile is in its reference orientation, with no hostile.
    expect(pickedParts()).toEqual(expectedParts(tile));
  });
});

describe("choosing a space", () => {
  it("lays the picked tile there, in its rotation and with its hostile", () => {
    const tile = withHostile(shapeTile("wall-gate"), "road");
    press("wall-gate");
    press("Rotate");
    press("Raider camp");
    choose({ x: 0, y: 1 });

    // FR-98.
    expect(laidKeys()).toEqual(["0,0", "0,1"]);
    // FR-98, FR-128.
    expect(laidParts({ x: 0, y: 1 })).toEqual(
      expectedParts(rotateTile(tile, 90)),
    );
  });

  it("keeps the tile picked, so it can be laid again", () => {
    const tile = withHostile(shapeTile("wall-gate"), "road");
    const turned = rotateTile(tile, 90);
    press("wall-gate");
    press("Rotate");
    press("Raider camp");
    choose({ x: 0, y: 1 });

    const board = layTile(START_BOARD, { x: 0, y: 1 }, tile, 90);
    // FR-97: the highlights follow the board as it grows.
    expect(highlightedKeys()).toEqual(placementKeys(board, tile, 90));
    // FR-97: the same tile is still picked.
    expect(pickedParts()).toEqual(expectedParts(turned));

    choose({ x: 0, y: -1 });
    // FR-98.
    expect(laidKeys()).toEqual(["0,-1", "0,0", "0,1"]);
    // FR-98, FR-128.
    expect(laidParts({ x: 0, y: -1 })).toEqual(expectedParts(turned));
  });

  it("lays nothing when the space isn't highlighted", () => {
    press("wall-gate");
    fireEvent.click(findOne('[data-space="0,0"]'));
    fireEvent.click(findOne("svg[data-board]"));

    // FR-98.
    expect(laidKeys()).toEqual(["0,0"]);
    // FR-98: the tile that was there stays.
    expect(laidParts({ x: 0, y: 0 })).toEqual(expectedParts(START_TILE));
  });
});
