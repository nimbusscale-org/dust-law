// @vitest-environment jsdom
import { emptyBoard, layTile } from "@dust-law/engine/src/board.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

const OPEN = shapeTile("open");
const WALL = shapeTile("wall");
const FULL = shapeTile("full");

// Red's turn. Once Red finishes the only bastion, no space takes Blue's tiles, which have a bastion
// on all four edges.
function openingState(): GameState {
  const player = { enforcerSupply: 7, pointsTotal: 0 };
  const startBoard = layTile(emptyBoard, { x: 0, y: 0 }, OPEN, 0);
  return {
    board: layTile(startBoard, { x: 0, y: -1 }, WALL, 0),
    players: [
      { ...player, id: "Red", hand: [WALL] },
      {
        ...player,
        id: "Blue",
        // The stronghold tells the second tile apart from the first.
        hand: [
          FULL,
          { ...FULL, hostileSegment: { type: "bastion", index: 0 } },
        ],
      },
      { ...player, id: "Green", hand: [OPEN] },
    ],
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 6,
    currentPlayerId: "Red",
    discards: [],
    step: { name: "lay" },
  };
}

function goToStuckHand(): void {
  render(
    createElement(DemoPage, { seed: 1, openingGameState: openingState() }),
  );
  fireEvent.click(findButton("Rotate"));
  fireEvent.click(findButton("Rotate"));
  fireEvent.click(findOne('[data-highlighted-space="0,-2"]'));
  fireEvent.click(findOne('[data-deployable-segment="0,-2 bastion-0"]'));
  fireEvent.click(findOne('[data-garrison-choice="0,-2 bastion-0"]'));
}

function currentPlayer(): string | null {
  return findOne("[data-player][aria-current]").getAttribute("data-player");
}

function hostilesIn(selector: string): number {
  return findOne(selector).querySelectorAll("[data-hostile]").length;
}

afterEach(cleanup);

it("a stuck hand tells its player to discard, and nothing can be laid", () => {
  goToStuckHand();

  // FR-46.
  expect(currentPlayer()).toBe("Blue");
  const message = findOne("[data-stuck-hand]");
  expect(message.getAttribute("data-stuck-hand")).toBe("Blue");
  expect(message.textContent).toContain("Blue");
  expect(message.textContent).toMatch(/discard/i);
  // FR-47.
  expect(valuesOf("data-highlighted-space")).toEqual([]);
  expect(
    [
      ...document.querySelectorAll<HTMLButtonElement>("button[data-hand-tile]"),
    ].map(({ disabled }) => disabled),
  ).toEqual([false, false]);
  // FR-102: the turn before is still in the last scoring.
  expect(valuesOf("data-scored-feature")).toEqual(["bastion"]);
  expect(valuesOf("data-garrison-decision")).toEqual(["Red"]);
});

it("a tap discards the tile for all to see, draws another and ends the turn", () => {
  goToStuckHand();
  const tilesOnBoard = valuesOf("data-space");
  fireEvent.click(findOne('[data-hand-tile="1"]'));

  // FR-48: the tile with the stronghold is the one that was discarded.
  expect(valuesOf("data-last-discard")).toEqual(["Blue"]);
  expect(hostilesIn("[data-last-discard]")).toBe(1);
  // FR-49. Red drew a tile too.
  expect(
    findOne('[data-player="Blue"] [data-hand-count]').textContent.trim(),
  ).toBe("2");
  expect(findOne("[data-tile-supply]").textContent.trim()).toBe("4");
  // FR-50.
  expect(valuesOf("data-space")).toEqual(tilesOnBoard);
  expect(currentPlayer()).toBe("Green");
  expect(valuesOf("data-stuck-hand")).toEqual([]);
  // FR-102: the discard scored nothing.
  expect(valuesOf("data-scored-feature")).toEqual([]);
  expect(valuesOf("data-garrison-decision")).toEqual([]);
});

it("a discarded tile shows until the next tile is laid", () => {
  goToStuckHand();
  fireEvent.click(findOne('[data-hand-tile="1"]'));
  // FR-48.
  expect(valuesOf("data-last-discard")).toEqual(["Blue"]);

  fireEvent.click(findOne('[data-highlighted-space="1,0"]'));
  // FR-48.
  expect(valuesOf("data-last-discard")).toEqual([]);
});
