import { boardFromLaidTiles } from "@dust-law/engine/src/board.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import type {
  ActionMessage,
  PlayerView,
} from "@dust-law/server/src/messages.js";
import { startServer } from "@dust-law/server/src/server.js";
import { afterEach, expect, it, vi } from "vitest";
import {
  openPlayerLink,
  startGameOnServer,
  type PlayerLinkConnection,
} from "./server-connection.js";

const cleanUps: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).toReversed()) {
    await cleanUp();
  }
  vi.unstubAllGlobals();
});

// The client connects to the address its page is at, so this stands in for the page's address.
async function startTestServer(): Promise<void> {
  const { port, stop } = await startServer({
    port: 0,
    gameLifetimeMilliseconds: 3_600_000,
    clientFolder: ".",
    fixedSeed: 7,
  });
  cleanUps.push(stop);
  vi.stubGlobal("location", new URL(`http://127.0.0.1:${String(port)}/`));
}

interface OpenedLink {
  readonly connection: PlayerLinkConnection;
  readonly playerViews: readonly PlayerView[];
  readonly countRejections: () => number;
}

// Opens the link of the player whose turn is first, once their first player view has come.
async function openFirstPlayersLink(): Promise<OpenedLink> {
  const answer = await startGameOnServer({
    players: [
      { displayName: "Ada", playerColor: "red" },
      { displayName: "Bo", playerColor: "blue" },
    ],
    tilesPerPlayer: 10,
  });
  if (!answer.isStarted) {
    throw new Error("The server started no game.");
  }
  const links = answer.playerLinks.map(({ linkCode }): OpenedLink => {
    const playerViews: PlayerView[] = [];
    let rejections = 0;
    const connection = openPlayerLink(linkCode, {
      onPlayerView: (playerView) => {
        playerViews.push(playerView);
      },
      onOpenedSomewhereElse: () => undefined,
      onGameNotAvailable: () => undefined,
      onActionRejected: () => {
        rejections += 1;
      },
    });
    cleanUps.push(() => {
      connection.close();
    });
    return { connection, playerViews, countRejections: () => rejections };
  });
  await vi.waitFor(() => {
    expect(links.every(({ playerViews }) => playerViews.length > 0)).toBe(true);
  });
  const first = links.find(({ playerViews: [view] }) => {
    return view !== undefined && view.playerId === view.currentPlayerId;
  });
  if (first === undefined) {
    throw new Error("It's no player's turn.");
  }
  return first;
}

function allowedLay({ hand, laidTiles }: PlayerView): ActionMessage {
  const [lay] = hand.flatMap((tile, handIndex) =>
    findPlacements(boardFromLaidTiles(laidTiles), tile).map(
      ({ space, rotation }) =>
        ({ type: "lay", handIndex, space, rotation }) as const,
    ),
  );
  if (lay === undefined) {
    throw new Error("No tile in the hand can be laid.");
  }
  return lay;
}

it("tells the page when the server rejects a choice, which can then be made again", async () => {
  await startTestServer();
  const { connection, playerViews, countRejections } =
    await openFirstPlayersLink();
  const [firstView] = playerViews;
  if (firstView === undefined) {
    throw new Error("No player view came.");
  }

  // The game waits for a tile, not for a deploy.
  connection.act({ type: "skipDeploy" });
  await vi.waitFor(() => {
    // FR-129.
    expect(countRejections()).toBe(1);
  });

  connection.act(allowedLay(firstView));
  await vi.waitFor(() => {
    // FR-129: the next choice reaches the server, and is applied.
    expect(playerViews.at(-1)?.laidTiles).toHaveLength(2);
  });
  // FR-129: an applied choice isn't a rejected one.
  expect(countRejections()).toBe(1);
});
