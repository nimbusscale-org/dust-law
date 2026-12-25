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

const START_TILE = shapeTile("open");

// Blue's turn, with Green and Red after.
function openingState(changes: Partial<GameState> = {}): GameState {
  const player = { enforcerSupply: 7, pointsTotal: 0 };
  return {
    board: layTile(emptyBoard, { x: 0, y: 0 }, START_TILE, 0),
    players: [
      {
        ...player,
        id: "Blue",
        // On the start tile, only a side with wasteland can touch. So each of these has other
        // highlighted spaces, and the road has others again once it's turned by 90°.
        hand: [
          shapeTile("wall"),
          shapeTile("road-straight"),
          shapeTile("outpost"),
        ],
      },
      { ...player, id: "Green", hand: [shapeTile("outpost")] },
      { ...player, id: "Red", hand: [START_TILE, START_TILE] },
    ],
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 5,
    currentPlayerId: "Blue",
    discards: [],
    step: { name: "lay" },
    ...changes,
  };
}

function open(openingGameState: GameState): void {
  render(createElement(DemoPage, { seed: 1, openingGameState }));
}

function handButtons(): HTMLButtonElement[] {
  return [
    ...document.querySelectorAll<HTMLButtonElement>("button[data-hand-tile]"),
  ];
}

function pressedTiles(): (string | null)[] {
  return handButtons()
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.getAttribute("data-hand-tile"));
}

function segmentsIn(element: Element): string[] {
  return [...element.querySelectorAll("[data-segment]")].map(
    (segment) => segment.getAttribute("data-segment") ?? "",
  );
}

function handCounts(): string[] {
  return ["Blue", "Green", "Red"].map((name) =>
    findOne(`[data-player="${name}"] [data-hand-count]`).textContent.trim(),
  );
}

const WALL_SPACES = ["-1,0", "0,-1", "1,0"];
const ROAD_SPACES = ["-1,0", "1,0"];
const TURNED_ROAD_SPACES = ["0,-1", "0,1"];

afterEach(cleanup);

it("a tap picks a tile from the hand, in its reference orientation", () => {
  open(openingState());

  // FR-95: the current player's tiles, in sequence.
  expect(handButtons().map(segmentsIn)).toEqual([
    ["bastion-0"],
    ["road-0"],
    ["outpost"],
  ]);
  // FR-40: the first tile is picked when the step starts.
  expect(pressedTiles()).toEqual(["0"]);
  // FR-97.
  expect(valuesOf("data-highlighted-space")).toEqual(WALL_SPACES);

  fireEvent.click(findOne('[data-hand-tile="1"]'));
  // FR-40.
  expect(pressedTiles()).toEqual(["1"]);
  expect(segmentsIn(findOne("[data-picked-tile]"))).toEqual(["road-0"]);
  expect(valuesOf("data-highlighted-space")).toEqual(ROAD_SPACES);

  fireEvent.click(findButton("Rotate"));
  // FR-40, FR-97.
  expect(valuesOf("data-highlighted-space")).toEqual(TURNED_ROAD_SPACES);

  fireEvent.click(findOne('[data-hand-tile="0"]'));
  // FR-40: the wall isn't turned, though the road was.
  expect(valuesOf("data-highlighted-space")).toEqual(WALL_SPACES);

  fireEvent.click(findOne('[data-hand-tile="1"]'));
  // FR-40: the road isn't turned any more.
  expect(valuesOf("data-highlighted-space")).toEqual(ROAD_SPACES);
});

it("the picked tile leaves the hand, and the turn's end draws another", () => {
  open(openingState());
  fireEvent.click(findOne('[data-hand-tile="1"]'));
  fireEvent.click(findButton("Rotate"));
  fireEvent.click(findOne('[data-highlighted-space="0,1"]'));

  // FR-40: the tile that was picked is on the board.
  expect(segmentsIn(findOne('[data-space="0,1"]'))).toEqual(["road-0"]);
  // FR-40, FR-95: the hand has the tiles that are left.
  expect(handButtons().map(segmentsIn)).toEqual([["bastion-0"], ["outpost"]]);
  // FR-45: there's no tile to pick in the deploy step.
  expect(handButtons().map(({ disabled }) => disabled)).toEqual([true, true]);
  // FR-45, FR-100: the draw comes at the end of the turn.
  expect(handCounts()).toEqual(["2", "1", "2"]);
  expect(findOne("[data-tile-supply]").textContent.trim()).toBe("5");

  fireEvent.click(findButton("Skip"));
  // FR-38, FR-45, FR-100.
  expect(handCounts()).toEqual(["3", "1", "2"]);
  expect(findOne("[data-tile-supply]").textContent.trim()).toBe("4");
  // FR-51, FR-95: the hand is the next player's.
  expect(
    findOne("[data-player][aria-current]").getAttribute("data-player"),
  ).toBe("Green");
  expect(handButtons().map(segmentsIn)).toEqual([["outpost"]]);
  // FR-40.
  expect(pressedTiles()).toEqual(["0"]);
});

it("the players are listed in turn order", () => {
  open(openingState());

  // FR-21, FR-100.
  expect(
    [...document.querySelectorAll("[data-player]")].map((player) =>
      player.getAttribute("data-player"),
    ),
  ).toEqual(["Blue", "Green", "Red"]);
});

it("the bounties' list holds the game's bounties, claimed or not, and no other", () => {
  open(
    openingState({
      bountiesInPlay: ["All Hands", "Big Walls"],
      bountyClaims: [
        {
          bountyName: "Frontier",
          awards: [{ playerId: "Red", points: 5 }],
          turnNumber: 1,
        },
      ],
    }),
  );

  const bounties = [...document.querySelectorAll("[data-bounty]")];
  // FR-19, FR-101: they're in the sequence of FR-80's table.
  expect(bounties.map((bounty) => bounty.getAttribute("data-bounty"))).toEqual([
    "Big Walls",
    "Frontier",
    "All Hands",
  ]);
  // FR-101.
  expect(
    findOne('[data-bounty="Frontier"] [data-bounty-claimed-by]').getAttribute(
      "data-bounty-claimed-by",
    ),
  ).toBe("Red");
});
