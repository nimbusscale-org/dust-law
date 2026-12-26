// @vitest-environment jsdom
import { emptyBoard, layTile, type Board } from "@dust-law/engine/src/board.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import {
  segmentName,
  shownDecisions,
  takeActionOnPage,
} from "./demo-page-play.test-helper.js";
import { DemoPage } from "./demo-page.js";
import { findOne, valuesOf } from "./page-queries.test-helper.js";

const WARDEN: EnforcerSegment = {
  space: { x: 1, y: 0 },
  type: "outpost",
  index: 0,
};
const JUDGE: EnforcerSegment = {
  space: { x: 0, y: -1 },
  type: "bastion",
  index: 0,
};

// The wall-road tile fits at 0, 0. It finishes the bastion to its north and the outpost to its
// east.
const LAID_SHAPES: readonly (readonly [string, number, number, Rotation])[] = [
  ["wall", 0, -1, 180],
  ["open", 1, -1, 0],
  ["open", 2, -1, 0],
  ["open", 2, 0, 0],
  ["open", 2, 1, 0],
  ["open", 1, 1, 0],
  ["open", 0, 1, 0],
  ["outpost", 1, 0, 0],
];

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function openingState(): GameState {
  const newGame = startGame(
    { playerIds: ["Red", "Blue", "Green"], tilesPerPlayer: 10 },
    createRandomNumberGenerator(1),
  );
  return {
    ...newGame,
    board: LAID_SHAPES.reduce<Board>(
      (board, [shapeId, x, y, rotation]) =>
        layTile(board, { x, y }, shapeTile(shapeId), rotation),
      emptyBoard,
    ),
    players: ["Red", "Blue", "Green"].map((id) => ({
      id,
      enforcerSupply: 6,
      pointsTotal: 0,
      hand: [shapeTile("wall-road"), shapeTile("open")],
    })),
    deployedEnforcers: [
      { playerId: "Blue", segment: WARDEN },
      { playerId: "Green", segment: JUDGE },
    ],
    currentPlayerId: "Red",
    step: { name: "lay" },
  };
}

function shownPrompt(): string {
  return findOne("[data-garrison-asked]").textContent;
}

afterEach(cleanup);

it("the page asks for a warden on an outpost and a judge in a bastion, and marks the garrison", () => {
  render(
    createElement(DemoPage, { seed: 1, openingGameState: openingState() }),
  );
  takeActionOnPage({
    type: "lay",
    playerId: "Red",
    handIndex: 0,
    space: { x: 0, y: 0 },
    rotation: 0,
  });
  takeActionOnPage({ type: "skipDeploy", playerId: "Red" });

  // FR-121-1.
  expect(valuesOf("data-garrison-asked")).toEqual(["Blue"]);
  expect(shownPrompt()).toMatch(/tap a warden to leave/i);
  expect(valuesOf("data-garrison-choice")).toEqual([segmentName(WARDEN)]);

  takeActionOnPage({
    type: "leaveGarrison",
    playerId: "Blue",
    segment: WARDEN,
  });
  // FR-70.
  expect(valuesOf("data-garrison-asked")).toEqual(["Green"]);
  expect(shownPrompt()).toMatch(/tap a judge to leave/i);
  expect(valuesOf("data-garrison-choice")).toEqual([segmentName(JUDGE)]);

  takeActionOnPage({ type: "skipGarrison", playerId: "Green" });
  // FR-121-1, FR-128: the warden is the one enforcer still on the board, marked as a garrison.
  expect(valuesOf("data-enforcer")).toEqual([segmentName(WARDEN)]);
  expect(findOne("[data-enforcer]").hasAttribute("data-garrison")).toBe(true);
  // FR-73.
  expect(shownDecisions()).toEqual([
    "Blue left a garrison",
    "Green left no garrison",
  ]);
});
