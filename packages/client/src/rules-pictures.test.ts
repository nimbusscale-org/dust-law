// @vitest-environment jsdom
import { emptyBoard, layTile, type Space } from "@dust-law/engine/src/board.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { HostileSegmentType, Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";

const RULES_HOSTILE = '[data-rules-part="control"] [data-rules-hostile]';
const RULES_DEAD_ZONE = '[data-rules-part="laying"] [data-rules-dead-zone]';

function shapeTile(shapeId: string, hostileType?: HostileSegmentType): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return hostileType === undefined
    ? shape.tile
    : { ...shape.tile, hostileSegment: { type: hostileType, index: 0 } };
}

// No shape fits at 2,-1. The bastion tile touches no other tile, so it changes nothing there.
const LAID_TILES: readonly { readonly space: Space; readonly tile: Tile }[] = [
  { space: { x: 2, y: -2 }, tile: shapeTile("road-straight", "road") },
  { space: { x: 3, y: -1 }, tile: shapeTile("open", "wasteland") },
  { space: { x: 2, y: 0 }, tile: shapeTile("open") },
  { space: { x: 1, y: -1 }, tile: shapeTile("open") },
  { space: { x: 3, y: 0 }, tile: shapeTile("outpost") },
  { space: { x: 9, y: 9 }, tile: shapeTile("full", "bastion") },
];

// Opens the rules over a board that shows each kind of hostile and a dead zone.
beforeEach(() => {
  const game = startGame(
    { playerIds: ["Red", "Blue", "Green"], tilesPerPlayer: 10 },
    createRandomNumberGenerator(1),
  );
  const board = LAID_TILES.reduce(
    (laid, { space, tile }) => layTile(laid, space, tile, 0),
    emptyBoard,
  );
  render(
    createElement(DemoPage, { seed: 1, openingGameState: { ...game, board } }),
  );
  fireEvent.click(findButton("Rules"));
});

afterEach(cleanup);

function picturesIn(element: Element): string[] {
  return [...element.querySelectorAll("svg")].map(({ innerHTML }) => innerHTML);
}

it("the rules show each kind of hostile once", () => {
  // FR-133-1.
  expect(
    [...document.querySelectorAll(RULES_HOSTILE)]
      .map((hostile) => hostile.getAttribute("data-rules-hostile"))
      .toSorted(),
  ).toEqual(["bastion", "road", "wasteland"]);
});

it.each([
  { type: "bastion", name: /gang stronghold/i, feature: /bastion/i },
  { type: "road", name: /raider camp/i, feature: /road/i },
  { type: "wasteland", name: /mutant warren/i, feature: /wasteland/i },
])(
  "the rules show the hostile of a $type as the board draws it, with its name",
  ({ type, name, feature }) => {
    const onBoard = findOne(`[data-board] [data-hostile="${type}"]`);
    const inRules = findOne(
      `[data-rules-part="control"] [data-rules-hostile="${type}"]`,
    );

    // FR-133-1.
    expect(picturesIn(inRules).join("\n")).toContain(onBoard.innerHTML);
    expect(inRules.textContent).toMatch(name);
    expect(inRules.textContent).toMatch(feature);
  },
);

it("the rules show a dead zone as the board draws it, with its name", () => {
  const onBoard = findOne('[data-board] [data-dead-zone="2,-1"]');
  const [boardDrawing = ""] = picturesIn(onBoard);
  const inRules = findOne(RULES_DEAD_ZONE);

  expect(boardDrawing).not.toBe("");
  // FR-133-2.
  expect(picturesIn(inRules).join("\n")).toContain(boardDrawing);
  expect(inRules.textContent).toMatch(/dead zone/i);
  // FR-123-1: only a space on the board is marked as a dead zone.
  expect(valuesOf("data-dead-zone")).toEqual(["2,-1"]);
});
