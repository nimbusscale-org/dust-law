// @vitest-environment jsdom
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement, Fragment, StrictMode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  expectedPlayers,
  openAndPlay,
  playOnPage,
  segmentName,
  shownCurrentPlayers,
  shownPlayers,
  takeActionOnPage,
} from "./demo-page-play.test-helper.js";
import { DemoPage } from "./demo-page.js";
import {
  DEMO_SETUP,
  findGame,
  layingsOf,
  takeAction,
  type Strategy,
  type Turn,
} from "./demo-playthrough.test-helper.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";

const NAMES = ["Red", "Blue", "Green"];

// Each tile is laid where it finishes a feature, when it can be.
const DEPLOY_ON_FIRST: Strategy = {
  segmentsToTry: ([first]) => [first],
  chooseGarrison: () => undefined,
  rankTurn: ({ scoredFeatures }) => (scoredFeatures.length > 0 ? 1 : 0),
};
const ALWAYS_SKIP: Strategy = {
  ...DEPLOY_ON_FIRST,
  segmentsToTry: () => [undefined],
};
// Enforcers of several players on the board soon share a feature.
const DEPLOY_ANYWHERE: Strategy = {
  segmentsToTry: (deployable) => deployable,
  chooseGarrison: () => undefined,
  rankTurn: ({ after }) => after.deployedEnforcers.length,
};
const SKIP_EVERY_FOURTH: Strategy = {
  ...DEPLOY_ON_FIRST,
  segmentsToTry: ([first], turnIndex) => [
    turnIndex % 4 === 3 ? undefined : first,
  ],
};

function skipsDeploy({ takenActions }: Turn): boolean {
  return takenActions.some(({ action }) => action.type === "skipDeploy");
}

function expectedEnforcers({ deployedEnforcers }: GameState): string[] {
  return deployedEnforcers
    .map(({ segment }) => segmentName(segment))
    .toSorted();
}

function typesOf({ scoredFeatures }: Turn): string[] {
  return scoredFeatures.map(({ type }) => type).toSorted();
}

function namesIn(text: string): string[] {
  return NAMES.filter((name) => text.includes(name));
}

afterEach(cleanup);

describe("the last scoring", () => {
  it.each([
    {
      outcome: "one player, whose enforcers go back",
      firstSeed: 1,
      strategy: DEPLOY_ON_FIRST,
      awardCount: 1,
    },
    {
      outcome: "two players",
      firstSeed: 6,
      strategy: DEPLOY_ANYWHERE,
      awardCount: 2,
    },
    {
      outcome: "no one",
      firstSeed: 1,
      strategy: ALWAYS_SKIP,
      awardCount: 0,
    },
  ])(
    "shows points that go to $outcome",
    ({ firstSeed, strategy, awardCount }) => {
      const game = findGame(
        firstSeed,
        strategy,
        ({ scoredFeatures: [feature, ...others] }) =>
          feature?.awards.length === awardCount && others.length === 0,
      );
      openAndPlay(game);

      const [feature] = game.lastTurn.scoredFeatures;
      const shown = findOne("[data-scored-feature]");
      const text = shown.textContent;
      const awards = [...shown.querySelectorAll(".awards")].map(
        (list) => list.textContent,
      );
      // FR-102.
      expect(shown.getAttribute("data-scored-feature")).toBe(feature?.type);
      // FR-102.
      expect(namesIn(awards.join()).toSorted()).toEqual(
        feature?.awards.map(({ playerId }) => playerId).toSorted(),
      );
      // FR-102.
      expect((text.match(/\d+/g) ?? []).map(Number)).toEqual(
        expect.arrayContaining([
          feature?.points,
          ...(feature?.awards.map(({ points }) => points) ?? []),
        ]),
      );
      // FR-102: it says so when no one got points.
      expect(/no one/i.test(text)).toBe(awardCount === 0);
      // FR-100.
      expect(shownPlayers()).toEqual(expectedPlayers(game.lastTurn.after));
      // FR-69.
      expect(valuesOf("data-enforcer")).toEqual(
        expectedEnforcers(game.lastTurn.after),
      );
    },
  );

  it("shows each feature that one tile finished", () => {
    const game = findGame(
      23,
      DEPLOY_ON_FIRST,
      ({ scoredFeatures }) => scoredFeatures.length > 1,
    );
    openAndPlay(game);

    // FR-102.
    expect(valuesOf("data-scored-feature")).toEqual(typesOf(game.lastTurn));
  });

  it("stays until the next tile is laid", () => {
    const game = findGame(
      1,
      DEPLOY_ON_FIRST,
      ({ scoredFeatures }) => scoredFeatures.length > 0,
    );
    openAndPlay(game);
    fireEvent.click(findOne('[data-hand-tile="1"]'));
    fireEvent.click(findButton("Rotate"));

    // FR-102.
    expect(valuesOf("data-scored-feature")).toEqual(typesOf(game.lastTurn));

    const { after } = game.lastTurn;
    const laying = layingsOf(after).find(
      (action) =>
        takeAction(after, action, createRandomNumberGenerator(0)).after.step
          .name === "deploy",
    );
    if (laying === undefined) {
      throw new Error("No tile in the hand leads to a deploy step.");
    }
    takeActionOnPage(laying);
    // FR-102: the last laid tile isn't scored yet.
    expect(valuesOf("data-scored-feature")).toEqual([]);
  });
});

describe.each([
  { mode: "on its own", wrapper: Fragment },
  { mode: "in StrictMode", wrapper: StrictMode },
])("a game in the demo $mode", ({ wrapper }) => {
  it("keeps each player's points total and enforcers up to date", () => {
    const { seed, turns } = findGame(
      3,
      SKIP_EVERY_FOURTH,
      (turn, previousTurns) =>
        [...previousTurns, turn].some(skipsDeploy) &&
        turn.after.players.filter(({ pointsTotal }) => pointsTotal > 0).length >
          1,
    );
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

    for (const turn of turns) {
      playOnPage([turn]);
      // FR-100.
      expect(shownPlayers()).toEqual(expectedPlayers(turn.after));
      // FR-100, FR-121.
      expect(shownCurrentPlayers()).toEqual([turn.after.currentPlayerId]);
      // FR-69, FR-128.
      expect(valuesOf("data-enforcer")).toEqual(expectedEnforcers(turn.after));
      // FR-102.
      expect(valuesOf("data-scored-feature")).toEqual(typesOf(turn));
    }
  });
});
