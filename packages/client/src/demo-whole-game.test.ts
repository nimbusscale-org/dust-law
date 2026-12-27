// @vitest-environment jsdom
import { emptyBoard, layTile } from "@dust-law/engine/src/board.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import {
  findButton,
  findButtons,
  findOne,
  valuesOf,
} from "./page-queries.test-helper.js";

const NAMES = ["Blue", "Green", "Red"];
const TILES_PER_PLAYER = 10;
const TILE_COUNT = NAMES.length * TILES_PER_PLAYER;

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function countOf(selector: string): number {
  return document.querySelectorAll(selector).length;
}

function numberIn(element: Element): number {
  return Number(element.textContent.trim());
}

function numberFor(playerName: string, selector: string): number {
  return numberIn(findOne(`[data-player="${playerName}"] ${selector}`));
}

function sumOf(selector: string): number {
  return NAMES.reduce((sum, name) => sum + numberFor(name, selector), 0);
}

function turnOrder(): (string | null)[] {
  return [...document.querySelectorAll("[data-player]")].map((player) =>
    player.getAttribute("data-player"),
  );
}

function currentPlayer(): string | null {
  return findOne("[data-player][aria-current]").getAttribute("data-player");
}

function clickLast(selector: string): boolean {
  const element = [...document.querySelectorAll(selector)].at(-1);
  if (element !== undefined) {
    fireEvent.click(element);
  }
  return element !== undefined;
}

// Picks each tile in the hand and turns it, until it can be laid.
function layTileFromHand(): void {
  for (let index = countOf("[data-hand-tile]") - 1; index >= 0; index -= 1) {
    fireEvent.click(findOne(`[data-hand-tile="${String(index)}"]`));
    for (let turned = 0; turned < 360; turned += 90) {
      if (clickLast("[data-highlighted-space]")) {
        return;
      }
      fireEvent.click(findButton("Rotate"));
    }
  }
  throw new Error("No tile in the hand can be laid.");
}

function layOrDiscard(): void {
  if (countOf("[data-stuck-hand]") > 0) {
    fireEvent.click(findOne('[data-hand-tile="0"]'));
  } else {
    layTileFromHand();
  }
}

// Leaves every garrison, and deploys wherever the rules allow it.
function makeOtherChoices(): void {
  while (
    clickLast("[data-garrison-choice]") ||
    clickLast("[data-deployable-segment]")
  );
}

function countTiles(): number {
  // The start tile isn't one of the tiles to draw (FR-16).
  const laid = countOf("[data-space]") - 1;
  return (
    laid + sumOf("[data-hand-count]") + numberIn(findOne("[data-tile-supply]"))
  );
}

afterEach(cleanup);

it("a new game shows the start tile, the hands and 3 bounties", () => {
  render(
    createElement(DemoPage, { seed: 1, tilesPerPlayer: TILES_PER_PLAYER }),
  );

  // FR-15.
  expect(valuesOf("data-space")).toEqual(["0,0"]);
  // FR-124-1.
  expect(countOf("[data-hand-tile]")).toBe(2);
  // FR-14, FR-16, FR-38.
  expect(numberIn(findOne("[data-tile-supply]"))).toBe(TILE_COUNT - 6);
  expect(valuesOf("data-player")).toEqual(NAMES);
  for (const name of NAMES) {
    // FR-17, FR-18, FR-124-1, FR-100.
    expect({
      enforcerSupply: numberFor(name, "[data-enforcer-supply]"),
      pointsTotal: numberFor(name, "[data-points-total]"),
      handCount: numberFor(name, "[data-hand-count]"),
    }).toEqual({ enforcerSupply: 7, pointsTotal: 0, handCount: 2 });
  }
  // FR-21, FR-100.
  expect(currentPlayer()).toBe(turnOrder()[0]);
  // FR-19.
  expect(countOf("[data-bounty]")).toBe(3);
  expect(valuesOf("data-winner")).toEqual([]);
  expect(findButtons("Draw another tile")).toEqual([]);
});

it("a whole game goes from the start tile to the winners", () => {
  render(
    createElement(DemoPage, { seed: 1, tilesPerPlayer: TILES_PER_PLAYER }),
  );
  const order = turnOrder();
  const turnTakers: (string | null)[] = [];
  const tileCounts: number[] = [];
  let discards = 0;

  // One more turn than the game has, so a game that doesn't end fails below.
  while (countOf("[data-winner]") === 0 && turnTakers.length <= TILE_COUNT) {
    turnTakers.push(currentPlayer());
    discards += countOf("[data-stuck-hand]");
    layOrDiscard();
    makeOtherChoices();
    tileCounts.push(countTiles() + discards);
  }

  // FR-21, FR-51, FR-87, FR-121.
  expect(turnTakers).toEqual(
    Array.from({ length: TILES_PER_PLAYER }, () => order).flat(),
  );
  // FR-38: a draw takes its tile from the tile supply.
  expect(tileCounts).toEqual(tileCounts.map(() => TILE_COUNT));
  // FR-87.
  expect(sumOf("[data-hand-count]")).toBe(0);
  expect(countOf("[data-hand-tile]")).toBe(0);
  // FR-75, FR-88: only garrisons are still on the board.
  expect(countOf("[data-enforcer]")).toBe(countOf("[data-garrison]"));
  expect(sumOf("[data-enforcer-supply]") + countOf("[data-garrison]")).toBe(21);
  const highest = Math.max(
    ...NAMES.map((name) => numberFor(name, "[data-points-total]")),
  );
  // FR-91.
  expect(valuesOf("data-winner")).toEqual(
    NAMES.filter((name) => numberFor(name, "[data-points-total]") === highest),
  );
  // FR-100: it's no one's turn.
  expect(countOf("[data-player][aria-current]")).toBe(0);
});

// Red's ranger is in a wasteland that borders a finished bastion. Red holds the game's last tile.
function lastTurnState(): GameState {
  const laid: readonly (readonly [string, number, number, Rotation])[] = [
    ["wall", 0, 0, 0],
    ["wall", 0, -1, 180],
  ];
  return {
    board: laid.reduce(
      (board, [shapeId, x, y, rotation]) =>
        layTile(board, { x, y }, shapeTile(shapeId), rotation),
      emptyBoard,
    ),
    players: [
      {
        id: "Red",
        enforcerSupply: 6,
        pointsTotal: 2,
        hand: [shapeTile("open")],
      },
      { id: "Blue", enforcerSupply: 7, pointsTotal: 5, hand: [] },
      { id: "Green", enforcerSupply: 7, pointsTotal: 1, hand: [] },
    ],
    deployedEnforcers: [
      {
        playerId: "Red",
        segment: { space: { x: 0, y: 0 }, type: "wasteland", index: 0 },
      },
    ],
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 0,
    currentPlayerId: "Red",
    discards: [],
    step: { name: "lay" },
  };
}

it("the end of the game shows final scoring, and each player who shares the win", () => {
  render(
    createElement(DemoPage, { seed: 1, openingGameState: lastTurnState() }),
  );
  fireEvent.click(findOne('[data-highlighted-space="0,1"]'));

  const scored = findOne("[data-scored-feature]");
  // FR-89, FR-102.
  expect(scored.getAttribute("data-scored-feature")).toBe("wasteland");
  expect(scored.textContent).toContain("Red");
  // FR-89, FR-100.
  expect(numberFor("Red", "[data-points-total]")).toBe(5);
  expect(numberFor("Red", "[data-enforcer-supply]")).toBe(7);
  // FR-91.
  expect(valuesOf("data-winner")).toEqual(["Blue", "Red"]);
  expect(findOne('[data-winner="Blue"]').textContent).toContain("Blue");
  expect(findOne('[data-winner="Red"]').textContent).toContain("Red");
});
