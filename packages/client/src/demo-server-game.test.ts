// @vitest-environment jsdom
import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { PlayerView } from "@dust-law/server/src/messages.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import {
  expectedDecisions,
  shownDecisions,
} from "./demo-page-play.test-helper.js";
import { DEMO_PLAYERS } from "./demo-players.js";
import {
  findGame,
  garrisonActionsIn,
  type Strategy,
} from "./demo-playthrough.test-helper.js";
import { DemoServerGamePage } from "./demo-server-game-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";
import type { PlayerLinkHandlers } from "./server-connection.js";

const STRATEGY: Strategy = {
  segmentsToTry: (deployable) => deployable,
  chooseGarrison: ({ judgeSegments }, choiceIndex) =>
    choiceIndex === 0 ? judgeSegments[0] : undefined,
  rankTurn: ({ after }) => after.deployedEnforcers.length,
};

afterEach(cleanup);

function viewFor(playerId: string, gameState: GameState): PlayerView {
  const { board, players, ...others } = gameState;
  return {
    ...others,
    playerId,
    hand: players.find(({ id }) => id === playerId)?.hand ?? [],
    laidTiles: [...board.laidTiles.values()],
    players: players.map(({ hand, ...player }) => ({
      ...player,
      playerColor:
        DEMO_PLAYERS.find(({ id }) => id === player.id)?.playerColor ?? "brown",
      handCount: hand.length,
    })),
  };
}

// Gives a function that sends the page a player view, as the server would.
function openLinkPage(): (playerView: PlayerView) => void {
  const opened: PlayerLinkHandlers[] = [];
  render(
    createElement(DemoServerGamePage, {
      linkCode: "a link",
      openPlayerLink: (linkCode, handlers) => {
        opened.push(handlers);
        return { act: () => undefined, close: () => undefined };
      },
    }),
  );
  return (playerView) => {
    act(() => {
      opened.at(-1)?.onPlayerView(playerView);
    });
  };
}

function findGarrisonGame() {
  return findGame(
    3,
    STRATEGY,
    (turn) =>
      garrisonActionsIn(turn).length > 0 && turn.scoredFeatures.length > 0,
  );
}

it("a player view of the same step leaves the picked tile and its rotation", () => {
  const [firstTurn] = findGarrisonGame().turns;
  const before = firstTurn?.takenActions[0]?.before;
  if (before === undefined) {
    throw new Error("The game has no turn.");
  }
  const sendView = openLinkPage();
  sendView(viewFor(before.currentPlayerId, before));
  fireEvent.click(findOne('[data-hand-tile="2"]'));
  fireEvent.click(findButton("Rotate"));
  const picked = findOne("[data-picked-tile]").innerHTML;
  const spaces = valuesOf("data-highlighted-space");

  sendView(viewFor(before.currentPlayerId, structuredClone(before)));
  // FR-40: the tile the player picked and rotated is still the one they lay.
  expect(findOne('[aria-pressed="true"]').getAttribute("data-hand-tile")).toBe(
    "2",
  );
  expect(findOne("[data-picked-tile]").innerHTML).toBe(picked);
  expect(valuesOf("data-highlighted-space")).toEqual(spaces);
});

it("every player's page shows what the turn's last action scored, and its garrison decisions", () => {
  const { lastTurn } = findGarrisonGame();
  const [first] = lastTurn.takenActions;
  if (first === undefined) {
    throw new Error("The turn has no action.");
  }

  for (const { id } of DEMO_PLAYERS) {
    const sendView = openLinkPage();
    sendView(viewFor(id, first.before));
    for (const { after } of lastTurn.takenActions) {
      sendView(viewFor(id, after));
    }
    // FR-73.
    expect(shownDecisions()).toEqual(
      expectedDecisions(garrisonActionsIn(lastTurn)),
    );
    // FR-102.
    expect(valuesOf("data-scored-feature")).toEqual(
      lastTurn.scoredFeatures.map(({ type }) => type).toSorted(),
    );
    cleanup();
  }
});
