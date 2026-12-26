// @vitest-environment jsdom
import { BOUNTIES } from "@dust-law/engine/src/bounty.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { openAndPlay, takeActionOnPage } from "./demo-page-play.test-helper.js";
import { DemoPage } from "./demo-page.js";
import {
  DEMO_SETUP,
  findGame,
  layingsOf,
  type Strategy,
  type Turn,
} from "./demo-playthrough.test-helper.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";

const NAMES = ["Red", "Blue", "Green"];

// Players with many enforcers on the board, and with garrisons, claim bounties soon.
const STRATEGY: Strategy = {
  segmentsToTry: (deployable) => [...deployable, undefined],
  chooseGarrison: ({ enforcerSegments }) => enforcerSegments[0],
  rankTurn: ({ after: { deployedEnforcers } }) =>
    deployedEnforcers.length +
    2 * deployedEnforcers.filter(({ isGarrison }) => isGarrison).length,
};

function numbersIn(text: string): number[] {
  return (text.match(/\d+/g) ?? []).map(Number);
}

function shownBounties(): Element[] {
  return [...document.querySelectorAll("[data-bounty]")];
}

// Each claimed bounty in the bounties' list, with a player who claimed it and the points they got.
function shownClaims(): string[] {
  return shownBounties()
    .flatMap((bounty) =>
      [...bounty.querySelectorAll("[data-bounty-claimed-by]")].map((claim) => {
        const name = claim.getAttribute("data-bounty-claimed-by") ?? "";
        const text = claim.textContent;
        return `${bounty.getAttribute("data-bounty") ?? ""}: ${text.includes(name) ? name : "no name"} ${numbersIn(text).join()}`;
      }),
    )
    .toSorted();
}

function expectedClaims({ bountyClaims }: GameState): string[] {
  return bountyClaims
    .flatMap(({ bountyName, awards }) =>
      awards.map(
        ({ playerId, points }) =>
          `${bountyName}: ${playerId} ${String(points)}`,
      ),
    )
    .toSorted();
}

function claimedNames({ claims }: Turn): string[] {
  return claims.map(({ bountyName }) => bountyName).toSorted();
}

function shownPointsTotals(names: readonly string[]): string[] {
  return names.map((name) =>
    findOne(`[data-player="${name}"] [data-points-total]`).textContent.trim(),
  );
}

afterEach(cleanup);

it("the bounties' list shows what each bounty asks for, with no claims yet", () => {
  const openingGameState = {
    ...startGame(DEMO_SETUP, createRandomNumberGenerator(1)),
    bountiesInPlay: BOUNTIES.map(({ name }) => name),
  };
  render(createElement(DemoPage, { seed: 1, openingGameState }));

  for (const { name, points } of BOUNTIES) {
    const text = findOne(`[data-bounty="${name}"]`).textContent;
    // FR-101: each bounty shows its name, its points and what a player has to do.
    expect(text).toContain(name);
    expect(numbersIn(text)).toContain(points);
    expect(text.replace(name, "").replace(/points?/i, "")).toMatch(/[a-z]{3}/i);
  }
  // FR-101.
  expect(shownClaims()).toEqual([]);
  // FR-102.
  expect(valuesOf("data-last-claimed-bounty")).toEqual([]);
});

describe("a claimed bounty", () => {
  it.each<{
    title: string;
    firstSeed: number;
    isWanted: (turn: Turn) => boolean;
  }>([
    {
      title: "claimed by a player who isn't the current one",
      firstSeed: 218,
      isWanted: ({ claims, takenActions }) =>
        claims.length === 1 &&
        claims[0]?.awards.length === 1 &&
        claims[0].awards[0]?.playerId !== takenActions[0]?.action.playerId,
    },
    {
      title: "split between two players",
      firstSeed: 6003,
      isWanted: ({ claims }) =>
        claims.some(({ awards }) => awards.length === 2),
    },
    {
      title: "claimed in the same turn as another one",
      firstSeed: 4016,
      isWanted: ({ claims }) => claims.length === 2,
    },
    {
      title: "claimed by the current player when the tile finished no feature",
      firstSeed: 3,
      isWanted: ({ claims, scoredFeatures }) =>
        claims.length === 1 && scoredFeatures.length === 0,
    },
  ])("shows who got its points when it's $title", ({ firstSeed, isWanted }) => {
    const game = findGame(firstSeed, STRATEGY, isWanted);
    const { after, claims } = game.lastTurn;
    openAndPlay(game);

    // FR-101: a claimed bounty stays in the list.
    expect(shownBounties()).toHaveLength(3);
    // FR-101, FR-102.
    expect(shownClaims()).toEqual(expectedClaims(after));
    // FR-102.
    expect(valuesOf("data-last-claimed-bounty")).toEqual(
      claimedNames(game.lastTurn),
    );
    for (const { bountyName, awards } of claims) {
      const text = findOne(
        `[data-last-claimed-bounty="${bountyName}"]`,
      ).textContent;
      // FR-102: it names only the players who claimed the bounty.
      expect(text).toContain(bountyName);
      expect(NAMES.filter((name) => text.includes(name)).toSorted()).toEqual(
        awards.map(({ playerId }) => playerId).toSorted(),
      );
      expect(numbersIn(text)).toEqual(
        expect.arrayContaining(awards.map(({ points }) => points)),
      );
    }
    // FR-81, FR-82, FR-100: the points are in the players' points totals.
    expect(shownPointsTotals(after.players.map(({ id }) => id))).toEqual(
      after.players.map(({ pointsTotal }) => String(pointsTotal)),
    );
  });

  it("stays in the last scoring until the next tile is laid", () => {
    const game = findGame(149, STRATEGY, ({ claims }) => claims.length > 0);
    const claimed = claimedNames(game.lastTurn);
    openAndPlay(game);
    fireEvent.click(findOne('[data-hand-tile="1"]'));
    fireEvent.click(findButton("Rotate"));

    // FR-102.
    expect(valuesOf("data-last-claimed-bounty")).toEqual(claimed);

    const [laying] = layingsOf(game.lastTurn.after);
    if (laying === undefined) {
      throw new Error("No tile in the hand can be laid.");
    }
    takeActionOnPage(laying);
    const shown = valuesOf("data-last-claimed-bounty");
    // FR-102: the claim was made in the turn before.
    expect(claimed.filter((name) => shown.includes(name))).toEqual([]);
    // FR-101.
    expect(shownClaims()).toEqual(
      expect.arrayContaining(expectedClaims(game.lastTurn.after)),
    );
  });
});
