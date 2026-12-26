// @vitest-environment jsdom
import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { PlayerView } from "@dust-law/server/src/messages.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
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
import { PlayerPage } from "./player-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";
import {
  openPlayerLink,
  type OpenPlayerLink,
  type PlayerLinkHandlers,
} from "./server-connection.js";

const fakeSocket = vi.hoisted(() => {
  const listeners = new Map<string, (content?: unknown) => void>();
  return {
    receive: (name: string, content?: unknown) =>
      listeners.get(name)?.(content),
    on: (name: string, listener: (content?: unknown) => void) => {
      listeners.set(name, listener);
    },
    disconnect: () => undefined,
  };
});

vi.mock("socket.io-client", () => ({ io: () => fakeSocket }));

const STRATEGY: Strategy = {
  segmentsToTry: (deployable) => deployable,
  chooseGarrison: ({ enforcerSegments }, choiceIndex) =>
    choiceIndex === 0 ? enforcerSegments[0] : undefined,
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

function renderPage(open: OpenPlayerLink): void {
  render(
    createElement(PlayerPage, {
      linkCode: "a link",
      openPlayerLink: open,
    }),
  );
}

// Gives a function that sends the page a player view.
function openLinkPage(): (playerView: PlayerView) => void {
  const opened: PlayerLinkHandlers[] = [];
  renderPage((linkCode, handlers) => {
    opened.push(handlers);
    return { act: () => undefined, close: () => undefined };
  });
  return (playerView) => {
    act(() => {
      opened.at(-1)?.onPlayerView(playerView, false);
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

it("a page that lost its connection doesn't show an older turn's events as the last ones", () => {
  const { lastTurn } = findGarrisonGame();
  const asked = garrisonActionsIn(lastTurn)[0]?.before;
  if (asked === undefined) {
    throw new Error("The turn asks about no garrison.");
  }
  renderPage(openPlayerLink);
  act(() => {
    fakeSocket.receive("playerView", viewFor("Red", asked));
  });

  act(() => {
    fakeSocket.receive("disconnect");
    fakeSocket.receive("playerView", viewFor("Red", lastTurn.after));
  });
  // Bug: a page that connected again showed every action it had missed as the last one.
  expect(shownDecisions()).toEqual([]);
  expect(valuesOf("data-scored-feature")).toEqual([]);
  expect(valuesOf("data-space")).toHaveLength(
    lastTurn.after.board.laidTiles.size,
  );
});

it("a tap that comes before a new player view is rendered doesn't undo it", () => {
  const lay = findGarrisonGame().turns[0]?.takenActions[0];
  if (lay === undefined) {
    throw new Error("The game has no turn.");
  }
  const sendView = openLinkPage();
  const viewerId = lay.before.currentPlayerId;
  sendView(viewFor(viewerId, lay.before));

  act(() => {
    sendView(viewFor(viewerId, lay.after));
    fireEvent.click(findButton("Rotate"));
  });
  // Bug: the tap put back the game from before the player view, and the page stayed on it.
  expect(valuesOf("data-space")).toHaveLength(2);
});

it("a choice in a game the server has removed shows that the game isn't available", () => {
  const opened: PlayerLinkHandlers[] = [];
  renderPage((linkCode, handlers) => {
    opened.push(handlers);
    return { act: () => undefined, close: () => undefined };
  });
  const lay = findGarrisonGame().turns[0]?.takenActions[0];
  if (lay === undefined) {
    throw new Error("The game has no turn.");
  }
  act(() => {
    opened
      .at(-1)
      ?.onPlayerView(viewFor(lay.before.currentPlayerId, lay.before), false);
  });

  act(() => {
    opened.at(-1)?.onGameNotAvailable();
    opened.at(-1)?.onActionRejected();
  });
  // FR-119-2.
  expect(document.body.textContent).toContain("no longer available");
  expect(valuesOf("data-rejected-choice")).toEqual([]);
});
