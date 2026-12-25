// @vitest-environment jsdom
import { spaceKey, tileAt } from "@dust-law/engine/src/board.js";
import { segmentsOnTile } from "@dust-law/engine/src/feature.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import {
  expectedPlayers,
  openAndPlay,
  openBeforeLastTurn,
  openPage,
  playOnPage,
  segmentName,
  shownCurrentPlayers,
  shownPlayers,
  takeActionOnPage,
} from "./demo-page-play.test-helper.js";
import {
  deployableIn,
  findGame,
  layActionOf,
  layingsOf,
  type Strategy,
} from "./demo-playthrough.test-helper.js";
import {
  findButton,
  findButtons,
  valuesOf,
} from "./page-queries.test-helper.js";

const PLAYERS = [
  { name: "Red", color: "#d62728" },
  { name: "Blue", color: "#1f77b4" },
  { name: "Green", color: "#2ca02c" },
];

// Enforcers stay on the board when a tile finishes nothing.
const DEPLOY_ON_FIRST: Strategy = {
  segmentsToTry: ([first]) => [first],
  chooseGarrison: () => undefined,
  rankTurn: ({ after }) => after.deployedEnforcers.length,
};
const ALWAYS_SKIP: Strategy = {
  ...DEPLOY_ON_FIRST,
  segmentsToTry: () => [undefined],
};

// The spaces highlighted for the first tile in the hand, as a lay step starts.
function expectedHighlights(gameState: GameState): string[] {
  return layingsOf(gameState)
    .filter(({ handIndex, rotation }) => handIndex === 0 && rotation === 0)
    .map(({ space }) => spaceKey(space))
    .toSorted();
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

afterEach(cleanup);

it("the deploy step marks the segments the player may deploy on, with a choice to skip", () => {
  const game = findGame(1, DEPLOY_ON_FIRST, (turn) => {
    const { after, laidSpace } = layActionOf(turn);
    const tile = tileAt(after.board, laidSpace);
    const deployable = deployableIn(after);
    return (
      tile !== undefined &&
      deployable.length > 0 &&
      !tile.hasOutpost &&
      deployable.length < segmentsOnTile(tile, laidSpace).length
    );
  });
  const lay = layActionOf(game.lastTurn);
  openBeforeLastTurn(game);
  takeActionOnPage(lay.action);

  // FR-99: a segment of a feature that already has an enforcer isn't marked.
  expect(valuesOf("data-deployable-segment")).toEqual(
    deployableIn(lay.after).map(segmentName).toSorted(),
  );
  // FR-99.
  expect(findButtons("Skip")).toHaveLength(1);
});

it("the deploy step offers nothing else until the player skips, and then deploys nothing", () => {
  const game = findGame(
    1,
    ALWAYS_SKIP,
    ({ takenActions }) => takenActions.length > 1,
  );
  const { after } = game.lastTurn;
  const [lay, ...laterActions] = game.lastTurn.takenActions;
  openBeforeLastTurn(game);
  takeActionOnPage(layActionOf(game.lastTurn).action);

  // FR-121: the turn goes on until its last choice is made.
  expect(shownCurrentPlayers()).toEqual([lay?.action.playerId]);
  // FR-97: no tile is picked, so no space is highlighted.
  expect(valuesOf("data-highlighted-space")).toEqual([]);
  // FR-97: no tile is picked.
  expect(valuesOf("data-picked-tile")).toEqual([]);
  // FR-97: there's no picked tile to rotate.
  expect(findButton("Rotate").disabled).toBe(true);

  laterActions.forEach(({ action }) => {
    takeActionOnPage(action);
  });
  // FR-99.
  expect(shownEnforcers()).toEqual([]);
  // FR-100.
  expect(shownPlayers()).toEqual(expectedPlayers(after));
  // FR-121.
  expect(shownCurrentPlayers()).toEqual([after.currentPlayerId]);
  // FR-97: the next player's first tile is picked.
  expect(valuesOf("data-highlighted-space")).toEqual(expectedHighlights(after));
});

it("the deploy step puts an enforcer in the player's color on each segment chosen", () => {
  const { seed, turns } = findGame(
    1,
    DEPLOY_ON_FIRST,
    ({ after }) => after.deployedEnforcers.length === PLAYERS.length,
  );
  openPage(seed);

  for (const turn of turns) {
    playOnPage([turn]);
    // FR-111-4.
    expect(shownEnforcers()).toEqual(expectedEnforcers(turn.after));
    // FR-100.
    expect(shownPlayers()).toEqual(expectedPlayers(turn.after));
    // FR-121.
    expect(shownCurrentPlayers()).toEqual([turn.after.currentPlayerId]);
    // FR-97: the next player's first tile is picked.
    expect(valuesOf("data-highlighted-space")).toEqual(
      expectedHighlights(turn.after),
    );
    expect(findButton("Rotate").disabled).toBe(false);
    // FR-99: the choice is made.
    expect(findButtons("Skip")).toHaveLength(0);
    expect(valuesOf("data-deployable-segment")).toEqual([]);
  }
});

it.each([
  {
    reason: "every feature on the tile has an enforcer",
    firstSeed: 20,
    isSupplyEmpty: false,
  },
  {
    reason: "the player's enforcer supply is empty",
    firstSeed: 1,
    isSupplyEmpty: true,
  },
])(
  "the deploy step is skipped when $reason",
  ({ firstSeed, isSupplyEmpty }) => {
    const game = findGame(firstSeed, DEPLOY_ON_FIRST, ({ takenActions }) => {
      const [lay, next] = takenActions;
      const player = lay?.before.players.find(
        ({ id }) => id === lay.action.playerId,
      );
      return (
        next === undefined && (player?.enforcerSupply === 0) === isSupplyEmpty
      );
    });
    const { after } = game.lastTurn;
    openAndPlay(game);

    // FR-54, FR-110-1.
    expect(shownCurrentPlayers()).toEqual([after.currentPlayerId]);
    expect(findButtons("Skip")).toHaveLength(0);
    // FR-97: the next player's first tile is picked.
    expect(valuesOf("data-highlighted-space")).toEqual(
      expectedHighlights(after),
    );
  },
);
