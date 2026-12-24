// @vitest-environment jsdom
import {
  emptyBoard,
  layTile,
  spaceKey,
  tileAt,
  type Space,
} from "@dust-law/engine/src/board.js";
import { BOUNTIES, checkBounties } from "@dust-law/engine/src/bounty.js";
import {
  deployEnforcer,
  findDeployableSegments,
} from "@dust-law/engine/src/deploy.js";
import { segmentsOnTile } from "@dust-law/engine/src/feature.js";
import type {
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import { findGarrisonChoices } from "@dust-law/engine/src/garrison.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import type { Rotation } from "@dust-law/engine/src/rotation.js";
import { scoreLaidTile } from "@dust-law/engine/src/score.js";
import { shapeCatalog } from "@dust-law/engine/src/shape-catalog.js";
import { drawTile } from "@dust-law/engine/src/tile-generator.js";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import {
  findButton,
  findButtons,
  findOne,
  valuesOf,
} from "./page-queries.test-helper.js";

const PLAYERS = [
  { name: "Red", color: "#d62728" },
  { name: "Blue", color: "#1f77b4" },
  { name: "Green", color: "#2ca02c" },
];
const NAMES = PLAYERS.map(({ name }) => name);
const SEEDS_TO_TRY = 500;
const MOST_TURNS = 40;

interface Turn {
  readonly playerName: string;
  readonly nextPlayerName: string | undefined;
  readonly space: Space;
  readonly rotation: Rotation;
  readonly laid: GameState;
  readonly deployable: readonly EnforcerSegment[];
  // Left out when the player skips, or has nothing to deploy on.
  readonly chosen: EnforcerSegment | undefined;
  // Each one is answered with "No garrison".
  readonly garrisonChoiceCount: number;
  readonly after: GameState;
  readonly nextHighlightedKeys: readonly string[];
}

type ChooseSegment = (
  deployable: readonly EnforcerSegment[],
) => EnforcerSegment | undefined;

interface Game {
  readonly seed: number;
  readonly turns: readonly Turn[];
  readonly lastTurn: Turn;
}

const deployOnFirst: ChooseSegment = ([first]) => first;
const alwaysSkip: ChooseSegment = () => undefined;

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

// Plays the demo's turns with the engine alone. Each tile is laid where it finishes nothing,
// when it can be, so enforcers stay on the board.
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
          scoreLaidTile(laid, space).scoredFeatures.length === 0,
      ) ?? layings[0];
    const playerName = NAMES[turnIndex % NAMES.length];
    if (laying === undefined || playerName === undefined) {
      throw new Error("The drawn tile fits nowhere on the board.");
    }
    const { space, rotation, laid } = laying;
    const deployable = findDeployableSegments(laid, playerName, space);
    const chosen = chooseSegment(deployable);
    const deployed =
      (chosen &&
        deployEnforcer(laid, {
          playerId: playerName,
          laidSpace: space,
          segment: chosen,
        })) ??
      laid;
    const garrisonChoices = findGarrisonChoices(deployed, playerName, space);
    const scoring = scoreLaidTile(deployed, space);
    state = checkBounties(scoring.gameState, playerName).gameState;
    tile = drawTile(state.board, generator);
    yield {
      playerName,
      nextPlayerName: NAMES[(turnIndex + 1) % NAMES.length],
      space,
      rotation,
      laid,
      deployable,
      chosen,
      garrisonChoiceCount: garrisonChoices.length,
      after: state,
      nextHighlightedKeys: findPlacements(state.board, tile)
        .filter((next) => next.rotation === 0)
        .map((next) => spaceKey(next.space))
        .toSorted(),
    };
  }
}

// A game is searched for, not written out, so a change to the shape catalog doesn't leave a test
// with draws that can't show what it checks. The game ends with the turn that's wanted.
function findGame(
  chooseSegment: ChooseSegment,
  isWanted: (turn: Turn) => boolean,
): Game {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed += 1) {
    const turns: Turn[] = [];
    for (const turn of playTurns(seed, chooseSegment)) {
      turns.push(turn);
      if (isWanted(turn)) {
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

function leaveNoGarrisonsOnPage({ garrisonChoiceCount }: Turn): void {
  for (let asked = 0; asked < garrisonChoiceCount; asked += 1) {
    fireEvent.click(findButton("No garrison"));
  }
}

function playOnPage(turns: readonly Turn[]): void {
  for (const turn of turns) {
    layTileOnPage(turn);
    finishDeployStepOnPage(turn);
    leaveNoGarrisonsOnPage(turn);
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

// Each enforcer on the board, with the names of the players whose color it's drawn in.
function shownEnforcers(): string[] {
  return [...document.querySelectorAll("[data-enforcer]")]
    .map((enforcer) => {
      const owners = PLAYERS.filter(
        ({ color }) => enforcer.querySelector(`[fill="${color}"]`) !== null,
      ).map(({ name }) => name);
      return `${enforcer.getAttribute("data-enforcer") ?? ""}: ${owners.join()}`;
    })
    .toSorted();
}

function expectedEnforcers({ deployedEnforcers }: GameState): string[] {
  return deployedEnforcers
    .map(({ playerId, segment }) => `${segmentName(segment)}: ${playerId}`)
    .toSorted();
}

// Opens the demo and plays the game up to its last turn.
function openBeforeLastTurn({ seed, turns }: Game): void {
  openPage(seed);
  playOnPage(turns.slice(0, -1));
}

afterEach(cleanup);

it("the deploy step marks the segments the player may deploy on, with a choice to skip", () => {
  const game = findGame(deployOnFirst, ({ deployable, laid, space }) => {
    const tile = tileAt(laid.board, space);
    return (
      tile !== undefined &&
      deployable.length > 0 &&
      !tile.hasOutpost &&
      deployable.length < segmentsOnTile(tile, space).length
    );
  });
  openBeforeLastTurn(game);
  layTileOnPage(game.lastTurn);

  // FR-99: a segment of a feature that already has an enforcer isn't marked.
  expect(valuesOf("data-deployable-segment")).toEqual(
    game.lastTurn.deployable.map(segmentName).toSorted(),
  );
  // FR-99.
  expect(findButtons("Skip")).toHaveLength(1);
});

it("the deploy step offers nothing else until the player skips, and then deploys nothing", () => {
  const game = findGame(alwaysSkip, ({ deployable }) => deployable.length > 0);
  openBeforeLastTurn(game);
  layTileOnPage(game.lastTurn);

  // FR-121: the turn goes on until its last choice is made.
  expect(shownCurrentPlayers()).toEqual([game.lastTurn.playerName]);
  // FR-97: no tile is picked, so no space is highlighted.
  expect(valuesOf("data-highlighted-space")).toEqual([]);
  // FR-97: no tile is picked.
  expect(valuesOf("data-picked-tile")).toEqual([]);
  // FR-97: there's no picked tile to rotate or replace.
  expect(findButton("Rotate").disabled).toBe(true);
  expect(findButton("Draw another tile").disabled).toBe(true);

  finishDeployStepOnPage(game.lastTurn);
  // FR-99.
  expect(shownEnforcers()).toEqual([]);
  // FR-100.
  expect(shownPlayers()).toEqual(expectedPlayers(game.lastTurn.after));
  // FR-121.
  expect(shownCurrentPlayers()).toEqual([game.lastTurn.nextPlayerName]);
  // FR-97: the next tile is picked.
  expect(valuesOf("data-highlighted-space")).toEqual(
    game.lastTurn.nextHighlightedKeys,
  );
});

it("the deploy step puts an enforcer in the player's color on each segment chosen", () => {
  const { seed, turns } = findGame(
    deployOnFirst,
    ({ after }) => after.deployedEnforcers.length === NAMES.length,
  );
  openPage(seed);

  for (const turn of turns) {
    playOnPage([turn]);
    // FR-127.
    expect(shownEnforcers()).toEqual(expectedEnforcers(turn.after));
    // FR-100.
    expect(shownPlayers()).toEqual(expectedPlayers(turn.after));
    // FR-121.
    expect(shownCurrentPlayers()).toEqual([turn.nextPlayerName]);
    // FR-97: the next tile is picked.
    expect(valuesOf("data-highlighted-space")).toEqual(
      turn.nextHighlightedKeys,
    );
    expect(findButton("Rotate").disabled).toBe(false);
    expect(findButton("Draw another tile").disabled).toBe(false);
    // FR-99: the choice is made.
    expect(findButtons("Skip")).toHaveLength(0);
    expect(valuesOf("data-deployable-segment")).toEqual([]);
  }
});

it.each([
  {
    reason: "every feature on the tile has an enforcer",
    isSupplyEmpty: false,
  },
  { reason: "the player's enforcer supply is empty", isSupplyEmpty: true },
])("the deploy step is skipped when $reason", ({ isSupplyEmpty }) => {
  const game = findGame(deployOnFirst, ({ playerName, laid, deployable }) => {
    const player = laid.players.find(({ id }) => id === playerName);
    return (
      deployable.length === 0 &&
      (player?.enforcerSupply === 0) === isSupplyEmpty
    );
  });
  openBeforeLastTurn(game);
  layTileOnPage(game.lastTurn);

  // FR-54, FR-121.
  expect(shownCurrentPlayers()).toEqual([game.lastTurn.nextPlayerName]);
  // FR-54.
  expect(findButtons("Skip")).toHaveLength(0);
  // FR-97: the next tile is picked.
  expect(valuesOf("data-highlighted-space")).toEqual(
    game.lastTurn.nextHighlightedKeys,
  );
});
