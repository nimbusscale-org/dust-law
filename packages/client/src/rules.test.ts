// @vitest-environment jsdom
import { BOUNTIES } from "@dust-law/engine/src/bounty.js";
import { startGame } from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { makePlayerView } from "@dust-law/server/src/player-view.js";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DemoPage } from "./demo-page.js";
import { HostPage } from "./host-page.js";
import { findButton, findOne, valuesOf } from "./page-queries.test-helper.js";
import { PlayerPage } from "./player-page.js";
import type { PlayerLinkHandlers } from "./server-connection.js";

const SETUP_PLAYERS = [
  { displayName: "Ada", playerColor: "red" as const },
  { displayName: "Bo", playerColor: "blue" as const },
];

const NEW_GAME = startGame(
  {
    playerIds: SETUP_PLAYERS.map(({ displayName }) => displayName),
    tilesPerPlayer: 10,
  },
  createRandomNumberGenerator(1),
);
const ENDED_GAME: GameState = {
  ...NEW_GAME,
  players: NEW_GAME.players.map((player) => ({ ...player, hand: [] })),
  tileSupply: 0,
  step: { name: "ended", winnerIds: ["Ada"] },
};
const CURRENT_PLAYER = NEW_GAME.currentPlayerId;
const OTHER_PLAYER = CURRENT_PLAYER === "Ada" ? "Bo" : "Ada";

afterEach(cleanup);

function openSetupScreen(): void {
  render(
    createElement(HostPage, {
      appAddress: "http://dust.test/",
      startGameOnServer: () => Promise.resolve({ isStarted: false } as const),
    }),
  );
}

// Gives a function that sends the page another game state.
function openPlayerPage(
  playerId: string,
  gameState: GameState,
): (gameState: GameState) => void {
  const opened: PlayerLinkHandlers[] = [];
  render(
    createElement(PlayerPage, {
      linkCode: "a link",
      openPlayerLink: (linkCode: string, handlers: PlayerLinkHandlers) => {
        opened.push(handlers);
        return { act: () => undefined, close: () => undefined };
      },
    }),
  );
  const sendView = (sent: GameState): void => {
    act(() => {
      opened
        .at(-1)
        ?.onPlayerView(makePlayerView(sent, playerId, SETUP_PLAYERS), false);
    });
  };
  sendView(gameState);
  return sendView;
}

function openDemo(openingGameState: GameState): void {
  render(createElement(DemoPage, { seed: 1, openingGameState }));
}

function openRules(): void {
  fireEvent.click(findButton("Rules"));
}

function closeRules(): void {
  fireEvent.click(findButton("Close"));
}

// Reads one text at a time, since the element's whole text can join two words into one.
function textsIn(element: Element): string[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const texts: string[] = [];
  while (walker.nextNode() !== null) {
    texts.push(walker.currentNode.textContent?.trim() ?? "");
  }
  return texts.filter((text) => /\w/.test(text));
}

describe("the button that opens the rules", () => {
  it.each([
    { screen: "the setup screen", open: openSetupScreen },
    {
      screen: "the current player's game screen",
      open: () => openPlayerPage(CURRENT_PLAYER, NEW_GAME),
    },
    {
      screen: "another player's game screen",
      open: () => openPlayerPage(OTHER_PLAYER, NEW_GAME),
    },
    {
      screen: "a player's game screen once the game has ended",
      open: () => openPlayerPage("Bo", ENDED_GAME),
    },
    {
      screen: "the demo",
      open: () => {
        openDemo(startDemoState());
      },
    },
  ])("is on $screen", ({ open }) => {
    open();
    expect(valuesOf("data-rules")).toEqual([]);

    openRules();
    // FR-122-1.
    expect(findOne("[data-rules]").textContent.trim()).not.toBe("");
    closeRules();
    // FR-122-3.
    expect(valuesOf("data-rules")).toEqual([]);
  });
});

function startDemoState(): GameState {
  return startGame(
    { playerIds: ["Red", "Blue", "Green"], tilesPerPlayer: 10 },
    createRandomNumberGenerator(1),
  );
}

describe("the rules", () => {
  it.each([
    { part: "goal", words: [/points/i] },
    {
      part: "turn",
      words: [
        /\bla(y|id)/i,
        /deploy/i,
        /garrison/i,
        /scor/i,
        /bount/i,
        /draw/i,
      ],
    },
    {
      part: "laying",
      words: [/bastion/i, /road/i, /outpost/i, /wasteland/i],
    },
    {
      part: "enforcers",
      words: [/enforcer/i, /judge/i, /rider/i, /warden/i, /ranger/i],
    },
    {
      part: "features",
      words: [/bastion/i, /road/i, /outpost/i, /wasteland/i, /point/i],
    },
    { part: "control", words: [/control/i, /hostile/i] },
    { part: "garrisons", words: [/garrison/i, /bastion/i, /outpost/i] },
    { part: "bounties", words: [/bount/i] },
    { part: "end", words: [/tile/i] },
  ])("have a part with a heading on: $part", ({ part, words }) => {
    openSetupScreen();
    openRules();

    const shown = findOne(`[data-rules] [data-rules-part="${part}"]`);
    // FR-122-2.
    expect(
      shown.querySelector("h1, h2, h3, h4")?.textContent.trim(),
    ).toBeTruthy();
    for (const word of words) {
      // FR-122-2.
      expect(textsIn(shown).join(" ")).toMatch(word);
    }
  });

  it("say next to a dead zone's picture that no tile can ever be laid there", () => {
    openSetupScreen();
    openRules();

    // FR-133-3.
    expect(findOne("[data-rules] [data-rules-dead-zone]").textContent).toMatch(
      /no tile can ever be laid there/i,
    );
  });

  it("give every bounty's name, points and goal, as the game shows them", () => {
    openDemo({
      ...startDemoState(),
      bountiesInPlay: BOUNTIES.map(({ name }) => name),
    });
    const shownInGame = BOUNTIES.map(({ name }) => ({
      name,
      texts: textsIn(findOne(`[data-bounty="${name}"]`)),
    }));
    cleanup();
    openSetupScreen();
    openRules();

    for (const { name, texts } of shownInGame) {
      const bounty = findOne(
        `[data-rules-part="bounties"] [data-rules-bounty="${name}"]`,
      );
      // FR-122-5.
      for (const text of texts) {
        expect(bounty.textContent).toContain(text);
      }
    }
  });
});

describe("closing the rules", () => {
  it("shows the setup screen with the game setup as it was filled in", () => {
    openSetupScreen();
    fireEvent.click(findButton("Add player"));
    ["Ada", "Bo"].forEach((displayName, place) => {
      fireEvent.change(
        findOne(`[data-setup-player="${String(place)}"] [data-display-name]`),
        { target: { value: displayName } },
      );
    });
    fireEvent.click(
      findOne('[data-setup-player="1"] [data-color-choice="teal"]'),
    );
    fireEvent.change(findOne("[data-tiles-per-player]"), {
      target: { value: "33" },
    });

    openRules();
    // FR-122-2: the rules are over the screen, not in place of it.
    expect(valuesOf("data-setup-player")).toEqual(["0", "1"]);
    closeRules();
    // FR-122-3.
    expect(
      [...document.querySelectorAll("input")].map(({ value }) => value),
    ).toEqual(["Ada", "Bo", "33"]);
    expect(
      findOne(
        '[data-setup-player="1"] [data-color-choice][aria-pressed="true"]',
      ).getAttribute("data-color-choice"),
    ).toBe("teal");
  });

  it("shows the game screen with the tile the player picked and rotated", () => {
    openPlayerPage(CURRENT_PLAYER, NEW_GAME);
    fireEvent.click(findOne('[data-hand-tile="1"]'));
    fireEvent.click(findButton("Rotate"));
    fireEvent.click(findButton("Scoring log"));
    const picked = findOne("[data-picked-tile]").innerHTML;
    const spaces = valuesOf("data-highlighted-space");

    openRules();
    closeRules();
    // FR-122-3.
    expect(
      findOne('[data-hand-tile][aria-pressed="true"]').getAttribute(
        "data-hand-tile",
      ),
    ).toBe("1");
    expect(findOne("[data-picked-tile]").innerHTML).toBe(picked);
    expect(valuesOf("data-highlighted-space")).toEqual(spaces);
    expect(valuesOf("data-scoring-log")).toHaveLength(1);
  });

  it("shows what another player did while the rules were open", () => {
    const sendView = openPlayerPage(OTHER_PLAYER, NEW_GAME);
    openRules();
    sendView({ ...NEW_GAME, currentPlayerId: OTHER_PLAYER });

    // FR-122-4.
    expect(valuesOf("data-rules")).toHaveLength(1);
    closeRules();
    // FR-4.
    expect(findOne("[data-player][aria-current]")).toBe(
      findOne(`[data-player="${OTHER_PLAYER}"]`),
    );
  });
});
