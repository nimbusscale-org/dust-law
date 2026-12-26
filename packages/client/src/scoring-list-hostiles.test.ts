// @vitest-environment jsdom
import { layTile } from "@dust-law/engine/src/board.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { ScoredFeature } from "@dust-law/engine/src/score.js";
import { makePlayerView } from "@dust-law/server/src/player-view.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { findButton, findOne } from "./page-queries.test-helper.js";
import { PlayerPage } from "./player-page.js";
import type { PlayerLinkHandlers } from "./server-connection.js";

const NAMES = ["Ada", "Bo", "Cy"];

const WASTELAND: ScoredFeature = {
  type: "wasteland",
  segments: [{ space: { x: 0, y: 0 }, type: "wasteland", index: 0 }],
  points: 12,
  awards: [{ playerId: "Cy", points: 12 }],
  garrisonBonuses: [],
  hostileCount: 7,
  playerCounts: [
    { playerId: "Ada", count: 2, cancelledHostileCount: 3 },
    { playerId: "Bo", count: 1, cancelledHostileCount: 0 },
    { playerId: "Cy", count: 5, cancelledHostileCount: 7 },
  ],
  turnNumber: 1,
};
const OUTPOST: ScoredFeature = {
  type: "outpost",
  segments: [{ space: { x: 5, y: 5 }, type: "outpost", index: 0 }],
  points: 9,
  awards: [{ playerId: "Ada", points: 9 }],
  garrisonBonuses: [],
  hostileCount: 0,
  playerCounts: [{ playerId: "Ada", count: 1, cancelledHostileCount: 0 }],
  turnNumber: 1,
};

afterEach(cleanup);

// The page gets the game before the scoring, then after it, with one more tile, so both the last scoring and the
// scoring log show the features.
function openScoredGame(): void {
  const opened: PlayerLinkHandlers[] = [];
  render(
    createElement(PlayerPage, {
      linkCode: "a link",
      openPlayerLink: (linkCode: string, handlers: PlayerLinkHandlers) => {
        opened.push(handlers);
        return { act: () => undefined, close: () => undefined };
      },
    }),
  );
  const before = startGame(
    { playerIds: NAMES, tilesPerPlayer: 10 },
    createRandomNumberGenerator(1),
  );
  const [openTile] = before.board.laidTiles.values();
  if (openTile === undefined) {
    throw new Error("The board has no start tile.");
  }
  const after = {
    ...before,
    board: layTile(before.board, { x: 0, y: 1 }, openTile.tile, 0),
    scoredFeatures: [WASTELAND, OUTPOST],
  };
  for (const gameState of [before, after]) {
    act(() => {
      opened.at(-1)?.onPlayerView(
        makePlayerView(gameState, "Bo", [
          { displayName: "Ada", playerColor: "red" },
          { displayName: "Bo", playerColor: "blue" },
          { displayName: "Cy", playerColor: "green" },
        ]),
        false,
      );
    });
  }
}

// Reads one text at a time, since the element's whole text can join two numbers into one.
function numbersIn(element: Element): string[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const numbers: string[] = [];
  while (walker.nextNode() !== null) {
    numbers.push(...(walker.currentNode.textContent?.match(/\d+/g) ?? []));
  }
  return numbers;
}

// The numbers in each element with the attribute, after the attribute's value.
function shownIn(place: Element, attribute: string): string[] {
  return [...place.querySelectorAll(`[${attribute}]`)].map(
    (element) =>
      `${element.getAttribute(attribute) ?? ""}: ${numbersIn(element).join()}`,
  );
}

it.each([
  { place: "the last scoring", isInLog: false },
  { place: "the scoring log", isInLog: true },
])("$place shows the hostiles each player faced", ({ isInLog }) => {
  openScoredGame();
  let place = "";
  if (isInLog) {
    fireEvent.click(findButton("Scoring log"));
    place = "[data-scoring-log] ";
  }

  const wasteland = findOne(`${place}[data-scored-feature="wasteland"]`);
  // FR-121-10: how many hostiles are on the feature, before any are cancelled.
  expect(
    numbersIn(
      findOne(`${place}[data-scored-feature="wasteland"] [data-hostile-count]`),
    ),
  ).toEqual(["7"]);
  // FR-121-10.
  expect(shownIn(wasteland, "data-hostiles-faced")).toEqual([
    "Ada: 4",
    "Bo: 7",
    "Cy: 0",
  ]);
  // FR-121-10: nothing was cancelled for Bo.
  expect(shownIn(wasteland, "data-cancelled-hostiles")).toEqual([
    "Ada: 3",
    "Cy: 7",
  ]);
  for (const { playerId, count } of WASTELAND.playerCounts) {
    const entry = findOne(
      `${place}[data-scored-feature="wasteland"] [data-player-count="${playerId}"]`,
    );
    // FR-121-10: a player's entry holds their count and the hostiles they face.
    expect(numbersIn(entry)).toContain(String(count));
    expect(shownIn(entry, "data-hostiles-faced")).toHaveLength(1);
  }

  const outpost = findOne(`${place}[data-scored-feature="outpost"]`);
  // FR-121-10: an outpost with no hostile shows only the players' counts.
  expect(shownIn(outpost, "data-player-count")).toEqual(["Ada: 1"]);
  expect(shownIn(outpost, "data-hostiles-faced")).toEqual([]);
  expect(shownIn(outpost, "data-cancelled-hostiles")).toEqual([]);
});
