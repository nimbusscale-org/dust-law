// @vitest-environment jsdom
import { layTile } from "@dust-law/engine/src/board.js";
import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { ScoredFeature } from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { makePlayerView } from "@dust-law/server/src/player-view.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  findButton,
  findButtons,
  findOne,
  valuesOf,
} from "./page-queries.test-helper.js";
import { PlayerPage } from "./player-page.js";
import type { PlayerLinkHandlers } from "./server-connection.js";

const SETUP_PLAYERS = [
  { displayName: "Ada", playerColor: "red" as const },
  { displayName: "Bo", playerColor: "blue" as const },
  { displayName: "Cy", playerColor: "green" as const },
];

const NEW_GAME = startGame(
  {
    playerIds: SETUP_PLAYERS.map(({ displayName }) => displayName),
    tilesPerPlayer: 10,
  },
  createRandomNumberGenerator(1),
);

function feature(
  type: ScoredFeature["type"],
  turnNumber: number,
  others: Partial<ScoredFeature>,
): ScoredFeature {
  return {
    type,
    // A space of its own for each one, since a segment is scored only once.
    segments: [{ space: { x: turnNumber, y: 0 }, type, index: 0 }],
    points: 0,
    awards: [],
    garrisonBonuses: [],
    hostileCount: 0,
    cancelledHostileCount: 0,
    playerCounts: [],
    turnNumber,
    ...others,
  };
}

// The hostile side ties with Ada once Bo's garrison cancels one of its hostiles.
const ROAD = feature("road", 4, {
  points: 7,
  awards: [{ playerId: "Ada", points: 3 }],
  garrisonBonuses: [
    {
      playerId: "Bo",
      garrisonSegment: { space: { x: 9, y: 9 }, type: "bastion", index: 0 },
      points: 2,
    },
  ],
  hostileCount: 3,
  cancelledHostileCount: 1,
  playerCounts: [
    { playerId: "Ada", count: 2 },
    { playerId: "Bo", count: 1 },
  ],
});
const OUTPOST = feature("outpost", 6, {
  points: 9,
  awards: [{ playerId: "Cy", points: 9 }],
  playerCounts: [{ playerId: "Cy", count: 1 }],
});
const BASTION = feature("bastion", 11, { points: 4 });
const CLAIM: BountyClaim = {
  bountyName: "Clear the Road",
  awards: [{ playerId: "Ada", points: 4 }],
  turnNumber: 4,
};

afterEach(cleanup);

// Gives a function that sends the page a player view, and the handlers the page listens with.
function openPlayerPage(playerId = "Ada") {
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
  return {
    sendView: (gameState: GameState) => {
      act(() => {
        opened
          .at(-1)
          ?.onPlayerView(
            makePlayerView(gameState, playerId, SETUP_PLAYERS),
            false,
          );
      });
    },
    rejectAction: () => {
      act(() => {
        opened.at(-1)?.onActionRejected();
      });
    },
  };
}

// The game after another player's turn, with one more tile on the board.
function withAnotherTile(
  gameState: GameState,
  changes: Partial<GameState>,
): GameState {
  const open = shapeCatalog.shapes.find(({ id }) => id === "open");
  if (open === undefined) {
    throw new Error("The shape catalog has no open shape.");
  }
  const { size } = gameState.board.laidTiles;
  return {
    ...gameState,
    board: layTile(gameState.board, { x: 0, y: size }, open.tile, 0),
    ...changes,
  };
}

// Reads one text at a time, since the element's whole text can join two numbers into one.
function numbersIn(element: Element): number[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const numbers: number[] = [];
  while (walker.nextNode() !== null) {
    const text = walker.currentNode.textContent ?? "";
    numbers.push(...(text.match(/\d+/g) ?? []).map(Number));
  }
  return numbers;
}

// Each side's count, after the player's name.
function countsIn(place: Element): string[] {
  return [
    ...place.querySelectorAll("[data-player-count], [data-hostile-count]"),
  ]
    .map((element) => {
      const side = element.getAttribute("data-player-count") ?? "hostile side";
      return `${side}: ${numbersIn(element).join()}`;
    })
    .toSorted();
}

function shownFeature(place: string, type: string): Element {
  return findOne(`${place} [data-scored-feature="${type}"]`);
}

describe("a scored feature on a player's page", () => {
  it("shows each side's count, less the hostiles that garrisons cancel", () => {
    const { sendView } = openPlayerPage();
    sendView(NEW_GAME);
    sendView(withAnotherTile(NEW_GAME, { scoredFeatures: [ROAD, OUTPOST] }));

    // FR-51-1.
    expect(countsIn(shownFeature("", "road"))).toEqual([
      "Ada: 2",
      "Bo: 1",
      "hostile side: 2",
    ]);
    // FR-51-1: the outpost held no hostile.
    expect(countsIn(shownFeature("", "outpost"))).toEqual(["Cy: 1"]);
  });

  it("shows a count of 0 for the hostile side when each hostile is cancelled", () => {
    const { sendView } = openPlayerPage();
    sendView(NEW_GAME);
    const cancelled = { ...ROAD, hostileCount: 1, playerCounts: [] };
    sendView(withAnotherTile(NEW_GAME, { scoredFeatures: [cancelled] }));

    // FR-51-1.
    expect(countsIn(shownFeature("", "road"))).toEqual(["hostile side: 0"]);
  });
});

describe("the scoring log", () => {
  const scoredGame = withAnotherTile(NEW_GAME, {
    scoredFeatures: [ROAD, OUTPOST, BASTION],
    bountyClaims: [CLAIM],
  });

  it("is there when the page has just loaded, and starts hidden", () => {
    const { sendView } = openPlayerPage("Cy");
    sendView(scoredGame);
    // FR-51-2: the log is hidden until the player asks for it.
    expect(valuesOf("data-scoring-log")).toEqual([]);

    fireEvent.click(findButton("Scoring log"));
    const turns = [
      ...findOne("[data-scoring-log]").querySelectorAll("[data-scoring-turn]"),
    ];
    // FR-51-2: the newest turn is first.
    expect(turns.map((turn) => turn.getAttribute("data-scoring-turn"))).toEqual(
      ["11", "6", "4"],
    );
    for (const turn of turns) {
      // FR-51-2: the text says which turn it is.
      expect(numbersIn(turn)).toContain(
        Number(turn.getAttribute("data-scoring-turn")),
      );
    }

    fireEvent.click(findButton("Scoring log"));
    // FR-51-2: the same button hides the log.
    expect(valuesOf("data-scoring-log")).toEqual([]);
  });

  it("shows everything that was scored on each turn", () => {
    const { sendView } = openPlayerPage("Cy");
    sendView(scoredGame);
    fireEvent.click(findButton("Scoring log"));

    const road = shownFeature('[data-scoring-turn="4"]', "road");
    // FR-51-2, FR-102.
    expect(numbersIn(road)).toEqual(expect.arrayContaining([7, 3]));
    expect(road.textContent).toContain("Ada");
    expect(
      numbersIn(findOne('[data-scoring-turn="4"] [data-garrison-bonus="Bo"]')),
    ).toContain(2);
    const claim = findOne(
      '[data-scoring-turn="4"] [data-last-claimed-bounty="Clear the Road"]',
    );
    expect(claim.textContent).toContain("Ada");
    expect(numbersIn(claim)).toContain(4);
    // FR-51-2, FR-51-1.
    expect(countsIn(road)).toEqual(["Ada: 2", "Bo: 1", "hostile side: 2"]);
    // FR-51-2, FR-102.
    expect(
      numbersIn(shownFeature('[data-scoring-turn="6"]', "outpost")),
    ).toContain(9);
    expect(
      shownFeature('[data-scoring-turn="11"]', "bastion").textContent,
    ).toMatch(/no one/i);
  });

  it("gets what the next turn scores while it's open", () => {
    const { sendView } = openPlayerPage();
    sendView(withAnotherTile(NEW_GAME, { scoredFeatures: [ROAD] }));
    fireEvent.click(findButton("Scoring log"));
    sendView(withAnotherTile(scoredGame, { scoredFeatures: [ROAD, OUTPOST] }));

    // FR-51-2.
    expect(
      [
        ...findOne("[data-scoring-log]").querySelectorAll(
          "[data-scored-feature]",
        ),
      ].map((shown) => shown.getAttribute("data-scored-feature")),
    ).toEqual(["outpost", "road"]);
  });
});

it("a rejected choice can be made again", () => {
  const { sendView, rejectAction } = openPlayerPage(NEW_GAME.currentPlayerId);
  sendView(NEW_GAME);
  const spaces = valuesOf("data-highlighted-space");
  expect(spaces).not.toEqual([]);
  expect(valuesOf("data-rejected-choice")).toEqual([]);

  rejectAction();
  // FR-129.
  expect(findOne("[data-rejected-choice]").textContent.trim()).not.toBe("");
  expect(valuesOf("data-highlighted-space")).toEqual(spaces);
  expect(findButtons("Rotate").map(({ disabled }) => disabled)).toEqual([
    false,
  ]);

  sendView(withAnotherTile(NEW_GAME, {}));
  // FR-129: the message goes away once a choice is applied.
  expect(valuesOf("data-rejected-choice")).toEqual([]);
});
