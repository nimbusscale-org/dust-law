// @vitest-environment jsdom
import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { Award, ScoredFeature } from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { makePlayerView } from "@dust-law/server/src/player-view.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";
import { PlayerPage } from "./player-page.js";
import type { PlayerLinkHandlers } from "./server-connection.js";

const CATEGORIES = [
  "bastions",
  "roads",
  "outposts",
  "garrison-bonuses",
  "bounties",
  "wastelands",
];

function award(playerId: string, points: number): Award {
  return { playerId, points };
}

function feature(
  type: ScoredFeature["type"],
  turnNumber: number,
  awards: readonly Award[],
  garrisonOwners: readonly string[] = [],
): ScoredFeature {
  return {
    type,
    segments: [{ space: { x: turnNumber, y: 0 }, type, index: 0 }],
    points: awards.reduce((sum, { points }) => sum + points, 0),
    awards,
    garrisonBonuses: garrisonOwners.map((playerId, index) => ({
      playerId,
      garrisonSegment: { space: { x: index, y: 9 }, type: "bastion", index: 0 },
      points: 2,
    })),
    hostileCount: 0,
    playerCounts: awards.map(({ playerId }) => ({
      playerId,
      count: 1,
      cancelledHostileCount: 0,
    })),
    turnNumber,
  };
}

const SCORED_FEATURES: readonly ScoredFeature[] = [
  feature("bastion", 2, [award("Red", 8)]),
  feature("road", 4, [], ["Blue", "Red"]),
  feature("outpost", 5, [award("Blue", 9)]),
  feature("road", 7, [award("Red", 2), award("Blue", 2)], ["Blue"]),
  feature("bastion", 8, [award("Red", 4)]),
  feature("wasteland", 30, [award("Green", 6)]),
];
const BOUNTY_CLAIMS: readonly BountyClaim[] = [
  { bountyName: "Long Haul", awards: [award("Blue", 5)], turnNumber: 5 },
  {
    bountyName: "All Hands",
    awards: [award("Red", 2), award("Blue", 2)],
    turnNumber: 7,
  },
];
const POINTS_TOTALS = new Map([
  ["Red", 18],
  ["Blue", 22],
  ["Green", 6],
]);
// Each row's cells are in the sequence of CATEGORIES.
const EXPECTED_TABLE = [
  "Red: 12 2 0 2 2 0",
  "Blue: 0 2 9 4 7 0",
  "Green: 0 0 0 0 0 6",
];

const NEW_GAME = startGame(
  { playerIds: ["Red", "Blue", "Green"], tilesPerPlayer: 10 },
  createRandomNumberGenerator(1),
);
const LAST_TURN: GameState = {
  ...NEW_GAME,
  players: NEW_GAME.players.map((player) => ({
    ...player,
    pointsTotal: POINTS_TOTALS.get(player.id) ?? 0,
    hand: [],
  })),
  scoredFeatures: SCORED_FEATURES,
  bountiesInPlay: ["Lockdown"],
  bountyClaims: BOUNTY_CLAIMS,
  tileSupply: 0,
};
const ENDED: GameState = {
  ...LAST_TURN,
  step: { name: "ended", winnerIds: ["Blue"] },
};

afterEach(cleanup);

function openPlayerPage(gameState: GameState): void {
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
  const playerView = makePlayerView(gameState, "Green", [
    { displayName: "Red", playerColor: "red" },
    { displayName: "Blue", playerColor: "blue" },
    { displayName: "Green", playerColor: "green" },
  ]);
  act(() => {
    opened.at(-1)?.onPlayerView(playerView, false);
  });
}

function shownTable(): string[] {
  return ["Red", "Blue", "Green"].map((name) => {
    const cells = CATEGORIES.map((category) =>
      findOne(
        `[data-end-screen] [data-final-player="${name}"] [data-category-points="${category}"]`,
      ).textContent.trim(),
    );
    return `${name}: ${cells.join(" ")}`;
  });
}

function shownWinners(): (string | null)[] {
  return [...document.querySelectorAll("[data-end-screen] [data-winner]")].map(
    (winner) => winner.getAttribute("data-winner"),
  );
}

it("a player's page shows the end screen as soon as it opens a game that has ended", () => {
  openPlayerPage(ENDED);

  // FR-103, FR-118.
  expect(shownWinners()).toEqual(["Blue"]);
  expect(shownTable()).toEqual(EXPECTED_TABLE);
  // FR-119.
  expect(valuesOf("data-space")).toEqual(["0,0"]);
  // FR-130.
  expect(document.body.textContent).not.toMatch(/\bhost\b/i);

  fireEvent.click(findButton("Scoring log"));
  // FR-102: final scoring is in the log, which the end screen keeps.
  expect(
    findOne(
      '[data-scoring-log] [data-scoring-turn="30"] [data-scored-feature="wasteland"]',
    ).textContent,
  ).toContain("Green");
});

it("a player's page shows no end screen while the game hasn't ended", () => {
  openPlayerPage(LAST_TURN);

  // FR-103.
  expect(valuesOf("data-end-screen")).toEqual([]);
  expect(valuesOf("data-final-player")).toEqual([]);
});

it("the demo shows the end screen once the last tile is laid", () => {
  const open = shapeCatalog.shapes.find(({ id }) => id === "open");
  if (open === undefined) {
    throw new Error("The shape catalog has no open shape.");
  }
  const openingGameState: GameState = {
    ...LAST_TURN,
    players: LAST_TURN.players.map((player) => ({
      ...player,
      hand: player.id === LAST_TURN.currentPlayerId ? [open.tile] : [],
    })),
  };
  render(createElement(DemoPage, { seed: 1, openingGameState }));
  expect(valuesOf("data-end-screen")).toEqual([]);

  fireEvent.click(findOne('[data-highlighted-space="0,1"]'));
  // A tile with a wasteland asks where to deploy, and the last turn ends after the answer.
  const [skip] = [...document.querySelectorAll("button")].filter(
    (button) => button.textContent.trim() === "Skip",
  );
  if (skip !== undefined) {
    fireEvent.click(skip);
  }
  // FR-103.
  expect(shownWinners()).toEqual(["Blue"]);
  expect(shownTable()).toEqual(EXPECTED_TABLE);
  // FR-119.
  expect(valuesOf("data-space")).toEqual(["0,0", "0,1"]);
});
