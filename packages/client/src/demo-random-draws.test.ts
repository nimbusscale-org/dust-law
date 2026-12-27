// @vitest-environment jsdom
import { spaceKey, type Space } from "@dust-law/engine/src/board.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { rotateTile, type Rotation } from "@dust-law/engine/src/rotation.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement, Fragment, StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { openPage, takeActionOnPage } from "./demo-page-play.test-helper.js";
import { DemoPage } from "./demo-page.js";
import {
  currentHandOf,
  DEMO_SETUP,
  layingsOf,
  takeAction,
} from "./demo-playthrough.test-helper.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";
import { TileDrawing } from "./tile-drawing.js";

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const SEEDS_TO_TRY = 5000;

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

function looksTurned(tile: Tile): boolean {
  return expectedParts(tile).join() !== expectedParts(tile, 90).join();
}

function openingState(seed: number): GameState {
  return startGame(DEMO_SETUP, createRandomNumberGenerator(seed));
}

function firstTileOf(gameState: GameState): Tile {
  const [tile] = currentHandOf(gameState);
  if (tile === undefined) {
    throw new Error("The current player's hand is empty.");
  }
  return tile;
}

// Where the first tile in the hand can be laid in this rotation.
function spacesOf(gameState: GameState, rotation: Rotation): Space[] {
  return layingsOf(gameState)
    .filter((laying) => laying.handIndex === 0 && laying.rotation === rotation)
    .map(({ space }) => space);
}

function keysOf(spaces: readonly Space[]): string[] {
  return spaces.map(spaceKey).toSorted();
}

// A seed is searched for, not written out, so a change to the shape catalog doesn't leave a test
// with draws that can't show what it checks.
function findSeed(
  isUseful: (firstTile: Tile, opening: GameState) => boolean,
): number {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed += 1) {
    const opening = openingState(seed);
    if (isUseful(firstTileOf(opening), opening)) {
      return seed;
    }
  }
  throw new Error("No seed gives the draws this test needs.");
}

function pickedParts(): string[] {
  return drawnParts(findOne("[data-picked-tile]"));
}

function handParts(): string[][] {
  return [...document.querySelectorAll("[data-hand-tile]")].map(drawnParts);
}

afterEach(cleanup);

it("the hostile shows in the segment it was drawn in", () => {
  const seed = findSeed(
    ({ hostileSegment }) =>
      hostileSegment !== undefined && hostileSegment.index > 0,
  );
  openPage(seed);

  // FR-26.
  expect(pickedParts()).toEqual(expectedParts(firstTileOf(openingState(seed))));
});

it("the Rotate button turns the picked tile, and the highlighted spaces follow", () => {
  const seed = findSeed(
    (tile, opening) =>
      tile.hostileSegment !== undefined &&
      looksTurned(tile) &&
      keysOf(spacesOf(opening, 0)).join() !==
        keysOf(spacesOf(opening, 90)).join(),
  );
  const opening = openingState(seed);
  openPage(seed);

  for (const rotation of [...ROTATIONS, 0] as const) {
    // FR-97.
    expect(valuesOf("data-highlighted-space")).toEqual(
      keysOf(spacesOf(opening, rotation)),
    );
    // FR-27.
    expect(pickedParts()).toEqual(
      expectedParts(firstTileOf(opening), rotation),
    );
    fireEvent.click(findButton("Rotate"));
  }
});

describe("choosing a space", () => {
  it("lays the picked tile there, as it was rotated", () => {
    const seed = findSeed(
      (tile, opening) =>
        tile.hostileSegment !== undefined &&
        looksTurned(tile) &&
        spacesOf(opening, 90).length > 0,
    );
    const opening = openingState(seed);
    const laying = layingsOf(opening).find(
      ({ handIndex, rotation }) => handIndex === 0 && rotation === 90,
    );
    if (laying === undefined) {
      throw new Error("The tile fits nowhere in this rotation.");
    }
    const key = spaceKey(laying.space);
    openPage(seed);
    takeActionOnPage(laying);

    // FR-98.
    expect(valuesOf("data-space")).toEqual(["0,0", key].toSorted());
    // FR-98, FR-128.
    expect(drawnParts(findOne(`[data-space="${key}"]`))).toEqual(
      expectedParts(firstTileOf(opening), 90),
    );
  });

  it("lays nothing when the space isn't highlighted", () => {
    const seed = findSeed(looksTurned);
    openPage(seed);
    fireEvent.click(findOne('[data-space="0,0"]'));
    fireEvent.click(findOne("svg[data-board]"));

    // FR-98.
    expect(valuesOf("data-space")).toEqual(["0,0"]);
    // FR-98: the same tile is still picked.
    expect(pickedParts()).toEqual(
      expectedParts(firstTileOf(openingState(seed))),
    );
  });
});

describe.each([
  { mode: "on its own", wrapper: Fragment },
  { mode: "in StrictMode", wrapper: StrictMode },
])("the demo page $mode", ({ wrapper }) => {
  it.each([11, 12, 13])("takes every draw from seed %i", (seed) => {
    const generator = createRandomNumberGenerator(seed);
    let current = startGame(DEMO_SETUP, generator);
    render(
      createElement(
        wrapper,
        null,
        createElement(DemoPage, {
          seed,
          tilesPerPlayer: DEMO_SETUP.tilesPerPlayer,
        }),
      ),
    );

    // The seventh turn is the first player's third, so their hand has two tiles drawn in the game.
    for (let turn = 1; turn <= 7; turn += 1) {
      // TR-2.
      expect(handParts()).toEqual(
        currentHandOf(current).map((tile) => expectedParts(tile)),
      );
      // FR-40: the hand's first tile is picked when the step starts, and it isn't rotated yet.
      expect(pickedParts()).toEqual(expectedParts(firstTileOf(current)));
      // FR-97.
      expect(valuesOf("data-highlighted-space")).toEqual(
        keysOf(spacesOf(current, 0)),
      );

      const [laying] = layingsOf(current);
      if (laying === undefined) {
        throw new Error("No tile in the hand can be laid.");
      }
      const { currentPlayerId: playerId } = current;
      for (const action of [
        laying,
        { type: "skipDeploy", playerId },
      ] as const) {
        takeActionOnPage(action);
        current = takeAction(current, action, generator).after;
      }
      // FR-98.
      expect(valuesOf("data-space")).toEqual(
        [...current.board.laidTiles.keys()].toSorted(),
      );
    }
  });
});
