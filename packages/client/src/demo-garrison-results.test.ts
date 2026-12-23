// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  type Space,
} from "@dust-law/engine/src/board.js";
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
  type GarrisonChoice,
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
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";

const NAMES = ["Red", "Blue", "Green"];
const SEEDS_TO_TRY = 200;
const MOST_TURNS = 40;

interface Decision {
  readonly choice: GarrisonChoice;
  readonly left: EnforcerSegment | undefined;
}

interface Turn {
  readonly space: Space;
  readonly rotation: Rotation;
  readonly deployable: readonly EnforcerSegment[];
  // Left out when the player skips, or has nothing to deploy on.
  readonly chosen: EnforcerSegment | undefined;
  readonly decisions: readonly Decision[];
  readonly after: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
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
  };
}

function nameAt(turnIndex: number): string {
  return NAMES[turnIndex % NAMES.length] ?? "";
}

// Each way the turn could go, played with the engine alone.
function* possibleTurns(
  state: GameState,
  tile: Tile,
  turnIndex: number,
): Generator<Turn, void> {
  const playerName = nameAt(turnIndex);
  for (const { space, rotation } of findPlacements(state.board, tile)) {
    const board = layTile(state.board, space, tile, rotation);
    const laid = { ...state, board };
    const deployable = findDeployableSegments(laid, playerName, space);
    for (const chosen of [...deployable, undefined]) {
      const deployment = chosen && {
        playerId: playerName,
        laidSpace: space,
        segment: chosen,
      };
      const deployed = (deployment && deployEnforcer(laid, deployment)) ?? laid;
      const decisions = findGarrisonChoices(deployed, playerName, space).map(
        (choice) => ({ choice, left: choice.judgeSegments[0] }),
      );
      const decided = decisions.reduce<GameState>(
        (current, { choice: { playerId }, left }) =>
          (left &&
            leaveGarrison(current, {
              playerId,
              laidSpace: space,
              segment: left,
            })) ??
          current,
        deployed,
      );
      const { gameState, scoredFeatures } = scoreLaidTile(decided, space);
      yield {
        space,
        rotation,
        deployable,
        chosen,
        decisions,
        after: gameState,
        scoredFeatures,
      };
    }
  }
}

// Garrisons and enforcers on roads lead to bonuses and cancelled hostiles.
function rankTurn({ after: { deployedEnforcers } }: Turn): number {
  const garrisons = deployedEnforcers.filter(({ isGarrison }) => isGarrison);
  const onRoads = deployedEnforcers.filter(
    ({ segment }) => segment.type === "road",
  );
  return 2 * garrisons.length + onRoads.length;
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
      const options = [...possibleTurns(state, tile, turns.length)];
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

function findButton(name: string): HTMLButtonElement {
  const button = [...document.querySelectorAll("button")].find(
    (candidate) => candidate.textContent.trim() === name,
  );
  if (button === undefined) {
    throw new Error(`The page has no button named "${name}".`);
  }
  return button;
}

function findOne(selector: string): Element {
  const [element, ...others] = document.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(`Expected exactly one ${selector}.`);
  }
  return element;
}

function layAndDeployOnPage(turn: Turn): void {
  const { space, rotation, deployable, chosen } = turn;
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
}

function decideOnPage({ left }: Decision): void {
  fireEvent.click(
    left === undefined
      ? findButton("No garrison")
      : findOne(`[data-garrison-choice="${segmentName(left)}"]`),
  );
}

function playOnPage(turns: readonly Turn[]): void {
  for (const turn of turns) {
    layAndDeployOnPage(turn);
    turn.decisions.forEach(decideOnPage);
  }
}

// Opens the demo and plays the game up to its last turn.
function openBeforeLastTurn({ seed, turns }: Game): void {
  render(createElement(DemoPage, { seed }));
  playOnPage(turns.slice(0, -1));
}

// Each player's enforcer supply, then their points total.
function shownPlayers(): string[] {
  return NAMES.map((name) => {
    const [supply, points] = ["data-enforcer-supply", "data-points-total"].map(
      (attribute) => findOne(`[data-player="${name}"] [${attribute}]`),
    );
    return `${name}: ${supply?.textContent.trim() ?? ""}, ${points?.textContent.trim() ?? ""}`;
  });
}

function expectedPlayers({ players }: GameState): string[] {
  return players.map(
    ({ id, enforcerSupply, pointsTotal }) =>
      `${id}: ${String(enforcerSupply)}, ${String(pointsTotal)}`,
  );
}

function shownDecisions(): string[] {
  return [...document.querySelectorAll("[data-garrison-decision]")]
    .map((decision) => {
      const words = /left (a|no) garrison/i.exec(decision.textContent);
      const name = decision.getAttribute("data-garrison-decision") ?? "";
      return `${name} ${words?.[0].toLowerCase() ?? ""}`;
    })
    .toSorted();
}

function expectedDecisions(decisions: readonly Decision[]): string[] {
  return decisions
    .map(
      ({ choice, left }) =>
        `${choice.playerId} left ${left === undefined ? "no" : "a"} garrison`,
    )
    .toSorted();
}

afterEach(cleanup);

function isRoad({ type }: ScoredFeature): boolean {
  return type === "road";
}

it.each([
  {
    shown: "garrison bonuses beside the road's own points",
    isWantedRoad: ({ garrisonBonuses, awards }: ScoredFeature) =>
      garrisonBonuses.length > 0 && awards.length > 0,
  },
  {
    shown: "garrison bonuses for a road whose own points go to no one",
    isWantedRoad: ({ garrisonBonuses, awards }: ScoredFeature) =>
      garrisonBonuses.length > 0 && awards.length === 0,
  },
  {
    shown: "how many hostiles the garrisons cancelled",
    isWantedRoad: ({ cancelledHostileCount }: ScoredFeature) =>
      cancelledHostileCount > 0,
  },
  {
    shown: "neither for a road that ends at no garrison",
    isWantedRoad: ({ garrisonBonuses }: ScoredFeature) =>
      garrisonBonuses.length === 0,
  },
])("the last scoring shows $shown", ({ isWantedRoad }) => {
  const game = findGame(({ scoredFeatures }) => {
    const [road, ...otherRoads] = scoredFeatures.filter(isRoad);
    return road !== undefined && otherRoads.length === 0 && isWantedRoad(road);
  });
  const road = game.lastTurn.scoredFeatures.find(isRoad);
  openBeforeLastTurn(game);
  playOnPage([game.lastTurn]);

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
  const game = findGame(({ decisions }) => decisions.length > 0);
  const decisions = expectedDecisions(game.lastTurn.decisions);
  openBeforeLastTurn(game);
  playOnPage([game.lastTurn]);
  fireEvent.click(findButton("Draw another tile"));
  for (
    let turned = 0;
    turned < 360 && document.querySelector("[data-highlighted-space]") === null;
    turned += 90
  ) {
    fireEvent.click(findButton("Rotate"));
  }

  // FR-73.
  expect(shownDecisions()).toEqual(decisions);

  const [space] = document.querySelectorAll("[data-highlighted-space]");
  if (space === undefined) {
    throw new Error("The drawn tile fits nowhere on the board.");
  }
  fireEvent.click(space);
  // FR-73: the new turn has no decision yet.
  expect(shownDecisions()).toEqual([]);
});
