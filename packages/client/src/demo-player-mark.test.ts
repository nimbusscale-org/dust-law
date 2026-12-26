// @vitest-environment jsdom
import { emptyBoard, layTile } from "@dust-law/engine/src/board.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { openPage, takeActionOnPage } from "./demo-page-play.test-helper.js";
import { DemoPage } from "./demo-page.js";
import {
  DEMO_SETUP,
  findGame,
  garrisonActionsIn,
  type Strategy,
} from "./demo-playthrough.test-helper.js";
import { findOne } from "./page-queries.test-helper.js";

const CSS_COLORS = new Map([
  ["Red", "rgb(214, 39, 40)"],
  ["Blue", "rgb(31, 119, 180)"],
  ["Green", "rgb(44, 160, 44)"],
]);
const STRATEGY: Strategy = {
  segmentsToTry: (deployable) => deployable,
  chooseGarrison: ({ enforcerSegments }) => enforcerSegments[0],
  rankTurn: ({ after }) => after.deployedEnforcers.length,
};

// The places a name has to have shown in before the test ends. Every name on the page is checked,
// wherever it is.
const PLACES = [
  "[data-player]",
  ".step-choice",
  "[data-garrison-asked]",
  "[data-garrison-decision]",
  "[data-scored-feature]",
  "[data-last-claimed-bounty]",
  "[data-bounty-claimed-by]",
  "[data-stuck-hand]",
  "[data-last-discard]",
  "[data-winner]",
  "[data-player-count]",
  "[data-final-player]",
];

function findNames(): { name: string; element: Element }[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const names: { name: string; element: Element }[] = [];
  while (walker.nextNode() !== null) {
    const { textContent, parentElement } = walker.currentNode;
    const name = textContent?.trim() ?? "";
    if (CSS_COLORS.has(name) && parentElement !== null) {
      names.push({ name, element: parentElement });
    }
  }
  return names;
}

function markColorsBeside(element: Element): string[] {
  const marks =
    element
      .closest("[data-player-name]")
      ?.querySelectorAll("[data-player-mark]") ?? [];
  return [...marks].map((mark) => getComputedStyle(mark).backgroundColor);
}

function placesWithNames(): string[] {
  const names = findNames();
  return PLACES.filter((place) =>
    names.some(({ element }) => element.closest(place) !== null),
  );
}

function expectMarkedNames(): void {
  const names = findNames();
  // FR-111-4, FR-111-3: each name is in the page's text color, since a light player color wouldn't
  // have enough contrast.
  expect(
    names.map(({ name, element }) => ({
      name,
      markColors: markColorsBeside(element),
      textColor: getComputedStyle(element).color,
    })),
  ).toEqual(
    names.map(({ name }) => ({
      name,
      markColors: [CSS_COLORS.get(name)],
      textColor: getComputedStyle(document.body).color,
    })),
  );
}

// Red's hand is stuck, and it holds the game's last tile.
function stuckOnLastTurn(): GameState {
  const [full, open] = ["full", "open"].map((shapeId) =>
    shapeCatalog.shapes.find(({ id }) => id === shapeId),
  );
  if (full === undefined || open === undefined) {
    throw new Error("The shape catalog doesn't have the shapes.");
  }
  const newGame = startGame(DEMO_SETUP, createRandomNumberGenerator(1));
  return {
    ...newGame,
    board: layTile(emptyBoard, { x: 0, y: 0 }, full.tile, 0),
    players: newGame.players.map((player) => ({
      ...player,
      hand: player.id === "Red" ? [open.tile] : [],
    })),
    tileSupply: 0,
    currentPlayerId: "Red",
    step: { name: "discard" },
  };
}

afterEach(cleanup);

it("each name on the page is in the page's text color, beside a mark in the player color", () => {
  const { seed, turns } = findGame(
    108,
    STRATEGY,
    ({ claims }, previousTurns) =>
      claims.length > 0 &&
      previousTurns.some((turn) => garrisonActionsIn(turn).length > 0),
  );
  openPage(seed);
  const placesSeen = new Set(placesWithNames());
  expectMarkedNames();

  for (const { action } of turns.flatMap(({ takenActions }) => takenActions)) {
    takeActionOnPage(action);
    expectMarkedNames();
    placesWithNames().forEach((place) => placesSeen.add(place));
  }

  cleanup();
  render(
    createElement(DemoPage, { seed, openingGameState: stuckOnLastTurn() }),
  );
  expectMarkedNames();
  placesWithNames().forEach((place) => placesSeen.add(place));
  fireEvent.click(findOne('[data-hand-tile="0"]'));
  expectMarkedNames();
  placesWithNames().forEach((place) => placesSeen.add(place));

  // FR-111-4: the games above showed a name in each of these places.
  expect(PLACES.filter((place) => !placesSeen.has(place))).toEqual([]);
});
