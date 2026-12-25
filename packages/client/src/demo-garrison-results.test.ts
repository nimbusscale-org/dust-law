// @vitest-environment jsdom
import type { ScoredFeature } from "@dust-law/engine/src/score.js";
import { cleanup, fireEvent } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import {
  expectedDecisions,
  expectedPlayers,
  openAndPlay,
  shownDecisions,
  shownPlayers,
  takeActionOnPage,
} from "./demo-page-play.test-helper.js";
import {
  findGame,
  garrisonActionsIn,
  layingsOf,
  type Strategy,
} from "./demo-playthrough.test-helper.js";
import { findButton, findOne } from "./page-queries.test-helper.js";

// Garrisons and enforcers on roads lead to bonuses and cancelled hostiles.
const STRATEGY: Strategy = {
  segmentsToTry: (deployable) => [...deployable, undefined],
  chooseGarrison: ({ judgeSegments }) => judgeSegments[0],
  rankTurn: ({ after: { deployedEnforcers } }) =>
    2 * deployedEnforcers.filter(({ isGarrison }) => isGarrison).length +
    deployedEnforcers.filter(({ segment }) => segment.type === "road").length,
};

afterEach(cleanup);

function isRoad({ type }: ScoredFeature): boolean {
  return type === "road";
}

it.each([
  {
    shown: "garrison bonuses beside the road's own points",
    firstSeed: 15,
    isWantedRoad: ({ garrisonBonuses, awards }: ScoredFeature) =>
      garrisonBonuses.length > 0 && awards.length > 0,
  },
  {
    shown: "garrison bonuses for a road whose own points go to no one",
    firstSeed: 3,
    isWantedRoad: ({ garrisonBonuses, awards }: ScoredFeature) =>
      garrisonBonuses.length > 0 && awards.length === 0,
  },
  {
    shown: "how many hostiles the garrisons cancelled",
    firstSeed: 5052,
    isWantedRoad: ({ cancelledHostileCount }: ScoredFeature) =>
      cancelledHostileCount > 0,
  },
  {
    shown: "neither for a road that ends at no garrison",
    firstSeed: 5,
    isWantedRoad: ({ garrisonBonuses }: ScoredFeature) =>
      garrisonBonuses.length === 0,
  },
])("the last scoring shows $shown", ({ firstSeed, isWantedRoad }) => {
  const game = findGame(firstSeed, STRATEGY, ({ scoredFeatures }) => {
    const [road, ...otherRoads] = scoredFeatures.filter(isRoad);
    return road !== undefined && otherRoads.length === 0 && isWantedRoad(road);
  });
  const road = game.lastTurn.scoredFeatures.find(isRoad);
  openAndPlay(game);

  const shownRoad = findOne('[data-scored-feature="road"]');
  const bonuses = [...shownRoad.querySelectorAll("[data-garrison-bonus]")];
  // FR-102: each garrison bonus shows its owner and its points.
  expect(
    bonuses
      .map(
        (bonus) =>
          `${bonus.getAttribute("data-garrison-bonus") ?? ""} ${/\d+/.exec(bonus.textContent)?.[0] ?? ""}`,
      )
      .toSorted(),
  ).toEqual(
    road?.garrisonBonuses
      .map(({ playerId, points }) => `${playerId} ${String(points)}`)
      .toSorted(),
  );
  // FR-102: a bonus isn't one of the road's own points.
  expect(/no one/i.test(shownRoad.textContent)).toBe(road?.awards.length === 0);
  // FR-102: what was scored says how many hostiles the garrisons cancelled.
  expect(
    [...shownRoad.querySelectorAll("[data-cancelled-hostiles]")].map(
      (cancelled) => cancelled.textContent.trim(),
    ),
  ).toEqual(
    [road?.cancelledHostileCount].filter((count) => count !== 0).map(String),
  );
  // FR-76, FR-100: each bonus is in its owner's points total.
  expect(shownPlayers()).toEqual(expectedPlayers(game.lastTurn.after));
});

it("the garrison decisions show until the next tile is laid", () => {
  const game = findGame(
    3,
    STRATEGY,
    (turn) => garrisonActionsIn(turn).length > 0,
  );
  openAndPlay(game);
  fireEvent.click(findOne('[data-hand-tile="1"]'));
  fireEvent.click(findButton("Rotate"));

  // FR-73.
  expect(shownDecisions()).toEqual(
    expectedDecisions(garrisonActionsIn(game.lastTurn)),
  );

  const [laying] = layingsOf(game.lastTurn.after);
  if (laying === undefined) {
    throw new Error("No tile in the hand can be laid.");
  }
  takeActionOnPage(laying);
  // FR-73: the new turn has no decision yet.
  expect(shownDecisions()).toEqual([]);
});
