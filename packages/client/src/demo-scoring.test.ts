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
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import {
  scoreLaidTile,
  type ScoredFeature,
} from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement, Fragment, StrictMode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";

const NAMES = ["Red", "Blue", "Green"];
const SEEDS_TO_TRY = 500;
const MOST_TURNS = 40;

interface Turn {
  readonly nextPlayerName: string | undefined;
  readonly space: Space;
  readonly rotation: Rotation;
  readonly deployable: readonly EnforcerSegment[];
  // Left out when the player skips, or has nothing to deploy on.
  readonly chosen: EnforcerSegment | undefined;
  readonly after: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
}

type ChooseSegment = (
  deployable: readonly EnforcerSegment[],
  turnIndex: number,
) => EnforcerSegment | undefined;

interface Game {
  readonly seed: number;
  readonly turns: readonly Turn[];
  readonly lastTurn: Turn;
}

const deployOnFirst: ChooseSegment = ([first]) => first;
const deployOnLast: ChooseSegment = (deployable) => deployable.at(-1);
const alwaysSkip: ChooseSegment = () => undefined;
const skipEveryFourth: ChooseSegment = (deployable, turnIndex) =>
  turnIndex % 4 === 3 ? undefined : deployable[0];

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

// Plays the demo's turns with the engine alone. Each tile is laid where it finishes a feature, when
// it can be.
function* playTurns(
  seed: number,
  chooseSegment: ChooseSegment,
): Generator<Turn, void> {
  const generator = createRandomNumberGenerator(seed);
  let state = startState();
  let tile = drawTile(state.board, generator);
  for (let turnIndex = 0; turnIndex < MOST_TURNS; turnIndex += 1) {
    const layings = findPlacements(state.board, tile).map((placement) => {
      const { space, rotation } = placement;
      const board = layTile(state.board, space, tile, rotation);
      return { ...placement, laid: { ...state, board } };
    });
    const laying =
      layings.find(
        ({ laid, space }) =>
          scoreLaidTile(laid, space).scoredFeatures.length > 0,
      ) ?? layings[0];
    const playerName = NAMES[turnIndex % NAMES.length];
    if (laying === undefined || playerName === undefined) {
      throw new Error("The drawn tile fits nowhere on the board.");
    }
    const { space, rotation, laid } = laying;
    const deployable = findDeployableSegments(laid, playerName, space);
    const chosen = chooseSegment(deployable, turnIndex);
    const deployed =
      chosen &&
      deployEnforcer(laid, {
        playerId: playerName,
        laidSpace: space,
        segment: chosen,
      });
    const scoring = scoreLaidTile(deployed ?? laid, space);
    state = scoring.gameState;
    tile = drawTile(state.board, generator);
    yield {
      nextPlayerName: NAMES[(turnIndex + 1) % NAMES.length],
      space,
      rotation,
      deployable,
      chosen,
      after: state,
      scoredFeatures: scoring.scoredFeatures,
    };
  }
}

// A game is searched for, not written out, so a change to the shape catalog doesn't leave a test
// with draws that can't show what it checks. The game ends with the turn that's wanted.
function findGame(
  chooseSegment: ChooseSegment,
  isWanted: (turn: Turn, previousTurn: Turn | undefined) => boolean,
): Game {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed += 1) {
    const turns: Turn[] = [];
    for (const turn of playTurns(seed, chooseSegment)) {
      const previousTurn = turns.at(-1);
      turns.push(turn);
      if (isWanted(turn, previousTurn)) {
        return { seed, turns, lastTurn: turn };
      }
    }
  }
  throw new Error("No seed gives the game this test needs.");
}

function segmentName({ space, type, index }: EnforcerSegment): string {
  const place = type === "outpost" ? type : `${type}-${String(index)}`;
  return `${spaceKey(space)} ${place}`;
}

function openPage(seed: number): void {
  render(createElement(DemoPage, { seed }));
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

function valuesOf(attribute: string): (string | null)[] {
  return [...document.querySelectorAll(`[${attribute}]`)]
    .map((element) => element.getAttribute(attribute))
    .toSorted();
}

function layTileOnPage({ space, rotation }: Turn): void {
  for (let turned = 0; turned < rotation; turned += 90) {
    fireEvent.click(findButton("Rotate"));
  }
  fireEvent.click(findOne(`[data-highlighted-space="${spaceKey(space)}"]`));
}

function finishDeployStepOnPage({ deployable, chosen }: Turn): void {
  if (chosen !== undefined) {
    fireEvent.click(
      findOne(`[data-deployable-segment="${segmentName(chosen)}"]`),
    );
  } else if (deployable.length > 0) {
    fireEvent.click(findButton("Skip"));
  }
}

function playOnPage(turns: readonly Turn[]): void {
  for (const turn of turns) {
    layTileOnPage(turn);
    finishDeployStepOnPage(turn);
  }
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

function shownCurrentPlayers(): (string | null)[] {
  return [
    ...document.querySelectorAll('[data-player][aria-current="true"]'),
  ].map((element) => element.getAttribute("data-player"));
}

function expectedEnforcers({ deployedEnforcers }: GameState): string[] {
  return deployedEnforcers
    .map(({ segment }) => segmentName(segment))
    .toSorted();
}

function namesIn(text: string): string[] {
  return NAMES.filter((name) => text.includes(name));
}

// Opens the demo and plays the game up to its last turn.
function openBeforeLastTurn({ seed, turns }: Game): void {
  openPage(seed);
  playOnPage(turns.slice(0, -1));
}

afterEach(cleanup);

describe("the last scoring", () => {
  it.each([
    {
      outcome: "one player, whose enforcers go back",
      chooseSegment: deployOnFirst,
      awardCount: 1,
    },
    { outcome: "two players", chooseSegment: deployOnLast, awardCount: 2 },
    { outcome: "no one", chooseSegment: alwaysSkip, awardCount: 0 },
  ])("shows points that go to $outcome", ({ chooseSegment, awardCount }) => {
    const game = findGame(
      chooseSegment,
      ({ scoredFeatures: [feature, ...others] }) =>
        feature?.awards.length === awardCount && others.length === 0,
    );
    openBeforeLastTurn(game);
    playOnPage([game.lastTurn]);

    const [feature] = game.lastTurn.scoredFeatures;
    const shown = findOne("[data-scored-feature]");
    const text = shown.textContent;
    // FR-102.
    expect(shown.getAttribute("data-scored-feature")).toBe(feature?.type);
    // FR-102: it names only the players who got points.
    expect(namesIn(text).toSorted()).toEqual(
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
  });

  it("shows each feature that one tile finished, and stays on a new draw", () => {
    const game = findGame(
      deployOnFirst,
      ({ scoredFeatures }) => scoredFeatures.length > 1,
    );
    openBeforeLastTurn(game);
    playOnPage([game.lastTurn]);

    const finishedTypes = game.lastTurn.scoredFeatures
      .map(({ type }) => type)
      .toSorted();
    // FR-102.
    expect(valuesOf("data-scored-feature")).toEqual(finishedTypes);

    fireEvent.click(findButton("Draw another tile"));
    // FR-102.
    expect(valuesOf("data-scored-feature")).toEqual(finishedTypes);
  });

  it("stays until the next tile is laid", () => {
    const game = findGame(
      deployOnFirst,
      ({ deployable, scoredFeatures }, previousTurn) =>
        previousTurn?.scoredFeatures.length === 1 &&
        deployable.length > 0 &&
        scoredFeatures.length === 0,
    );
    const lastScoring = game.turns
      .at(-2)
      ?.scoredFeatures.map(({ type }) => type);
    openBeforeLastTurn(game);
    for (let turned = 0; turned < 360; turned += 90) {
      fireEvent.click(findButton("Rotate"));
    }

    // FR-102.
    expect(valuesOf("data-scored-feature")).toEqual(lastScoring);

    layTileOnPage(game.lastTurn);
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
      skipEveryFourth,
      ({ after }) =>
        after.players.filter(({ pointsTotal }) => pointsTotal > 0).length > 1,
    );
    render(createElement(wrapper, null, createElement(DemoPage, { seed })));

    for (const turn of turns) {
      playOnPage([turn]);
      // FR-100.
      expect(shownPlayers()).toEqual(expectedPlayers(turn.after));
      // FR-100, FR-121.
      expect(shownCurrentPlayers()).toEqual([turn.nextPlayerName]);
      // FR-69, FR-128.
      expect(valuesOf("data-enforcer")).toEqual(expectedEnforcers(turn.after));
      // FR-102.
      expect(valuesOf("data-scored-feature")).toEqual(
        turn.scoredFeatures.map(({ type }) => type).toSorted(),
      );
    }
  });
});
