// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Space,
} from "@dust-law/engine/src/board.js";
import {
  BOUNTIES,
  checkBounties,
  type BountyClaim,
} from "@dust-law/engine/src/bounty.js";
import {
  deployEnforcer,
  findDeployableSegments,
} from "@dust-law/engine/src/deploy.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import {
  findGarrisonChoices,
  leaveGarrison,
} from "@dust-law/engine/src/garrison.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import {
  scoreLaidTile,
  type ScoredFeature,
} from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import type { Tile } from "@dust-law/engine/src/tile.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";

const NAMES = ["Red", "Blue", "Green"];
const SEEDS_TO_TRY = 200;
const MOST_TURNS = 40;

interface Turn {
  readonly playerName: string;
  readonly space: Space;
  readonly rotation: Rotation;
  readonly deployable: readonly EnforcerSegment[];
  // Left out when the player skips, or has nothing to deploy on.
  readonly chosen: EnforcerSegment | undefined;
  // The judge each asked player leaves as a garrison.
  readonly garrisons: readonly EnforcerSegment[];
  readonly after: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly claims: readonly BountyClaim[];
}

interface Game {
  readonly seed: number;
  readonly turns: readonly Turn[];
  readonly lastTurn: Turn;
}

function startState(): GameState {
  const shape = shapeCatalog.shapes.find(({ id }) => id === "open");
  if (shape === undefined) {
    throw new Error('The shape catalog has no shape "open".');
  }
  return {
    board: layTile(emptyBoard, { x: 0, y: 0 }, shape.tile, 0),
    players: NAMES.map((id) => ({ id, enforcerSupply: 7, pointsTotal: 0 })),
    deployedEnforcers: [],
    scoredFeatures: [],
    bountiesInPlay: BOUNTIES.map(({ name }) => name),
    bountyClaims: [],
  };
}

function finishTurn(
  deployed: GameState,
  playerName: string,
  space: Space,
): Pick<Turn, "garrisons" | "after" | "scoredFeatures" | "claims"> {
  const garrisons: EnforcerSegment[] = [];
  let decided = deployed;
  const choices = findGarrisonChoices(deployed, playerName, space);
  for (const { playerId, judgeSegments } of choices) {
    const [segment] = judgeSegments;
    const left =
      segment &&
      leaveGarrison(decided, { playerId, laidSpace: space, segment });
    if (segment === undefined || left === undefined) {
      throw new Error("The engine refused a judge it listed as a choice.");
    }
    garrisons.push(segment);
    decided = left;
  }
  const scoring = scoreLaidTile(decided, space);
  const step = checkBounties(scoring.gameState, playerName);
  return {
    garrisons,
    after: step.gameState,
    scoredFeatures: scoring.scoredFeatures,
    claims: step.claims,
  };
}

// Each way the turn could go, played with the engine alone.
function* possibleTurns(
  state: GameState,
  tile: Tile,
  playerName: string,
): Generator<Turn, void> {
  for (const { space, rotation } of findPlacements(state.board, tile)) {
    const board = layTile(state.board, space, tile, rotation);
    const laid = { ...state, board };
    const deployable = findDeployableSegments(laid, playerName, space);
    for (const chosen of [...deployable, undefined]) {
      const enforcer = { playerId: playerName, laidSpace: space };
      const deployed =
        (chosen && deployEnforcer(laid, { ...enforcer, segment: chosen })) ??
        laid;
      yield {
        playerName,
        space,
        rotation,
        deployable,
        chosen,
        ...finishTurn(deployed, playerName, space),
      };
    }
  }
}

// Players with many enforcers on the board, and with garrisons, claim bounties soon.
function rankTurn({ after: { deployedEnforcers } }: Turn): number {
  const garrisons = deployedEnforcers.filter(({ isGarrison }) => isGarrison);
  return deployedEnforcers.length + 2 * garrisons.length;
}

// A game is searched for, not written out, so a change to the shape catalog doesn't leave a test
// with draws that can't show what it checks. The game ends with the turn that's wanted.
function findGame(isWanted: (turn: Turn) => boolean): Game {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed += 1) {
    const generator = createRandomNumberGenerator(seed);
    let state = startState();
    const turns: Turn[] = [];
    while (turns.length < MOST_TURNS) {
      const tile = drawTile(state.board, generator);
      const playerName = NAMES[turns.length % NAMES.length] ?? "";
      const options = [...possibleTurns(state, tile, playerName)];
      const wanted = options.find(isWanted);
      if (wanted !== undefined) {
        return { seed, turns: [...turns, wanted], lastTurn: wanted };
      }
      const best = options.reduce((one, other) =>
        rankTurn(other) > rankTurn(one) ? other : one,
      );
      turns.push(best);
      state = best.after;
    }
  }
  throw new Error("No seed gives the game this test needs.");
}

function segmentName({ space, type, index }: EnforcerSegment): string {
  const place = type === "outpost" ? type : `${type}-${String(index)}`;
  return `${spaceKey(space)} ${place}`;
}

function openAndPlay({ seed, turns }: Game): void {
  render(createElement(DemoPage, { seed }));
  for (const { space, rotation, deployable, chosen, garrisons } of turns) {
    for (let turned = 0; turned < rotation; turned += 90) {
      fireEvent.click(findButton("Rotate"));
    }
    fireEvent.click(findOne(`[data-highlighted-space="${spaceKey(space)}"]`));
    if (chosen !== undefined) {
      fireEvent.click(
        findOne(`[data-deployable-segment="${segmentName(chosen)}"]`),
      );
    } else if (deployable.length > 0) {
      fireEvent.click(findButton("Skip"));
    }
    for (const garrison of garrisons) {
      fireEvent.click(
        findOne(`[data-garrison-choice="${segmentName(garrison)}"]`),
      );
    }
  }
}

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

function shownPointsTotals(): string[] {
  return NAMES.map((name) =>
    findOne(`[data-player="${name}"] [data-points-total]`).textContent.trim(),
  );
}

afterEach(cleanup);

it("the bounties' list shows all eight bounties, with no claims yet", () => {
  render(createElement(DemoPage, { seed: 1 }));

  const shown = shownBounties();
  // FR-101.
  expect(shown.map((bounty) => bounty.getAttribute("data-bounty"))).toEqual(
    BOUNTIES.map(({ name }) => name),
  );
  BOUNTIES.forEach(({ name, points }, index) => {
    const text = shown[index]?.textContent ?? "";
    // FR-101: each bounty shows its name, its points and what a player has to do.
    expect(text).toContain(name);
    expect(numbersIn(text)).toContain(points);
    expect(text.replace(name, "").replace(/points?/i, "")).toMatch(/[a-z]{3}/i);
  });
  // FR-101.
  expect(shownClaims()).toEqual([]);
  // FR-102.
  expect(valuesOf("data-last-claimed-bounty")).toEqual([]);
});

describe("a claimed bounty", () => {
  it.each<{ title: string; isWanted: (turn: Turn) => boolean }>([
    {
      title: "claimed by a player who isn't the current one",
      isWanted: ({ claims, playerName }) =>
        claims.length === 1 &&
        claims[0]?.awards.length === 1 &&
        claims[0].awards[0]?.playerId !== playerName,
    },
    {
      title: "split between two players",
      isWanted: ({ claims }) =>
        claims.some(({ awards }) => awards.length === 2),
    },
    {
      title: "claimed in the same turn as another one",
      isWanted: ({ claims }) => claims.length === 2,
    },
    {
      title: "claimed by the current player when the tile finished no feature",
      isWanted: ({ claims, scoredFeatures }) =>
        claims.length === 1 && scoredFeatures.length === 0,
    },
  ])("shows who got its points when it's $title", ({ isWanted }) => {
    const game = findGame(isWanted);
    const { after, claims } = game.lastTurn;
    openAndPlay(game);

    // FR-101: a claimed bounty stays in the list.
    expect(shownBounties()).toHaveLength(BOUNTIES.length);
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
    expect(shownPointsTotals()).toEqual(
      after.players.map(({ pointsTotal }) => String(pointsTotal)),
    );
  });

  it("stays in the last scoring until the next tile is laid", () => {
    const game = findGame(({ claims }) => claims.length > 0);
    const claimed = claimedNames(game.lastTurn);
    openAndPlay(game);
    fireEvent.click(findButton("Draw another tile"));
    for (
      let turned = 0;
      turned < 360 &&
      document.querySelector("[data-highlighted-space]") === null;
      turned += 90
    ) {
      fireEvent.click(findButton("Rotate"));
    }

    // FR-102.
    expect(valuesOf("data-last-claimed-bounty")).toEqual(claimed);

    const [space] = document.querySelectorAll("[data-highlighted-space]");
    if (space === undefined) {
      throw new Error("The drawn tile fits nowhere on the board.");
    }
    fireEvent.click(space);
    const shown = valuesOf("data-last-claimed-bounty");
    // FR-102: the claim was made in the turn before.
    expect(claimed.filter((name) => shown.includes(name))).toEqual([]);
    // FR-101.
    expect(shownClaims()).toEqual(
      expect.arrayContaining(expectedClaims(game.lastTurn.after)),
    );
  });
});
