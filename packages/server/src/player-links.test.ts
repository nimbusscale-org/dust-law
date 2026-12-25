import { io, type Socket } from "socket.io-client";
import { afterEach, expect, it } from "vitest";
import type { PlayerView } from "./messages.js";
import { startServer } from "./server.js";

const SETUP = {
  players: [
    { displayName: "Ada", playerColor: "red" },
    { displayName: "Bo", playerColor: "blue" },
  ],
  tilesPerPlayer: 10,
};
const HOUR_MILLISECONDS = 3_600_000;

interface StartAnswer {
  readonly isStarted: boolean;
  readonly playerLinks?: readonly {
    readonly playerId: string;
    readonly linkCode: string;
  }[];
}

interface ServerEvents {
  readonly playerView: (playerView: PlayerView) => void;
  readonly openedSomewhereElse: () => void;
  readonly gameNotAvailable: () => void;
}

// The messages are unknown, so a test can send one the server must refuse.
interface ClientEvents {
  readonly startGame: (
    message: unknown,
    answer: (startAnswer: StartAnswer) => void,
  ) => void;
  readonly act: (
    message: unknown,
    answer: (actAnswer: { readonly isApplied: boolean }) => void,
  ) => void;
}

interface Page {
  readonly socket: Socket<ServerEvents, ClientEvents>;
  readonly playerViews: PlayerView[];
  // Each event the page got, in sequence.
  readonly eventNames: string[];
}

const cleanUps: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).toReversed()) {
    await cleanUp();
  }
});

async function startTestServer(
  gameLifetimeMilliseconds = HOUR_MILLISECONDS,
): Promise<string> {
  const { port, stop } = await startServer({
    port: 0,
    gameLifetimeMilliseconds,
    clientFolder: import.meta.dirname,
    fixedSeed: 7,
  });
  cleanUps.push(stop);
  return `http://127.0.0.1:${String(port)}`;
}

function openPage(
  address: string,
  auth: Readonly<Record<string, string>>,
): Page {
  const socket: Socket<ServerEvents, ClientEvents> = io(address, {
    transports: ["websocket"],
    forceNew: true,
    auth,
  });
  cleanUps.push(() => socket.disconnect());
  const page: Page = { socket, playerViews: [], eventNames: [] };
  socket.on("playerView", (playerView) => {
    page.playerViews.push(playerView);
  });
  socket.onAny((name: string) => {
    page.eventNames.push(name);
  });
  return page;
}

async function startGame(
  host: Page,
): Promise<{ readonly hostCode: string; readonly otherCode: string }> {
  const { playerLinks = [] } = await host.socket.emitWithAck(
    "startGame",
    SETUP,
  );
  const [hostLink, otherLink] = playerLinks;
  if (hostLink === undefined || otherLink === undefined) {
    throw new Error("The server gave too few player links.");
  }
  return { hostCode: hostLink.linkCode, otherCode: otherLink.linkCode };
}

async function waitForEvents(
  { eventNames }: Page,
  expected: readonly string[],
): Promise<void> {
  await expect.poll(() => eventNames, { timeout: 5000 }).toEqual(expected);
}

async function waitForClose({ socket }: Page): Promise<void> {
  await expect.poll(() => socket.connected, { timeout: 5000 }).toBe(false);
}

// Starts a game, and gives the link code of the player who takes the first turn, then the other's.
async function startGameInTurnOrder(
  address: string,
): Promise<{ readonly firstCode: string; readonly secondCode: string }> {
  const { hostCode, otherCode } = await startGame(openPage(address, {}));
  const page = openPage(address, { linkCode: hostCode, pageId: "0" });
  await waitForEvents(page, ["playerView"]);
  page.socket.disconnect();
  return page.playerViews[0]?.currentPlayerId === "Ada"
    ? { firstCode: hostCode, secondCode: otherCode }
    : { firstCode: otherCode, secondCode: hostCode };
}

// The fixed seed starts a game whose first player can lay their first tile, turned one way or
// another, beside the start tile. Gives whether the server applied one.
async function layFirstTile({ socket }: Page): Promise<boolean> {
  for (const rotation of [0, 90, 180, 270]) {
    const { isApplied } = await socket.emitWithAck("act", {
      type: "lay",
      handIndex: 0,
      space: { x: 1, y: 0 },
      rotation,
    });
    if (isApplied) {
      return true;
    }
  }
  return false;
}

it("shows each link's player the game, and gives a connection with no link nothing", async () => {
  const address = await startTestServer();
  const host = openPage(address, {});
  const { hostCode, otherCode } = await startGame(host);

  const hostPage = openPage(address, { linkCode: hostCode, pageId: "1" });
  const otherPage = openPage(address, { linkCode: otherCode, pageId: "2" });
  await waitForEvents(hostPage, ["playerView"]);
  await waitForEvents(otherPage, ["playerView"]);
  // FR-112.
  expect(hostPage.playerViews[0]?.playerId).toBe("Ada");
  expect(otherPage.playerViews[0]?.playerId).toBe("Bo");
  // FR-110, FR-111: the host's connection can't act in the game, or see it.
  expect(await layFirstTile(host)).toBe(false);
  expect(host.eventNames).toEqual([]);
  // FR-111: the same action works from the player link whose turn it is.
  expect([
    await layFirstTile(hostPage),
    await layFirstTile(otherPage),
  ]).toContain(true);
});

it("moves the game to the newest page that opened a link", async () => {
  const address = await startTestServer();
  const { firstCode: linkCode } = await startGameInTurnOrder(address);
  const older = openPage(address, { linkCode, pageId: "older" });
  await waitForEvents(older, ["playerView"]);

  const newer = openPage(address, { linkCode, pageId: "newer" });
  await waitForEvents(newer, ["playerView"]);
  // FR-113.
  await waitForEvents(older, ["playerView", "openedSomewhereElse"]);
  await waitForClose(older);

  const olderAgain = openPage(address, { linkCode, pageId: "older" });
  // FR-113: the older page connects again, and doesn't take the game back.
  await waitForEvents(olderAgain, ["openedSomewhereElse"]);
  await waitForClose(olderAgain);
  expect(await layFirstTile(newer)).toBe(true);

  newer.socket.disconnect();
  const newerAgain = openPage(address, { linkCode, pageId: "newer" });
  // FR-113: the newest page keeps the game when its connection drops.
  await waitForEvents(newerAgain, ["playerView"]);
  expect(newerAgain.playerViews[0]?.laidTiles).toHaveLength(2);
});

it("keeps the game while nobody has it open", async () => {
  const address = await startTestServer();
  const { hostCode, otherCode } = await startGame(openPage(address, {}));
  const links = [hostCode, otherCode].map((linkCode) => ({
    linkCode,
    pageId: linkCode,
  }));
  const before = links.map((auth) => openPage(address, auth));
  for (const page of before) {
    await waitForEvents(page, ["playerView"]);
    page.socket.disconnect();
  }

  const after = links.map((auth) => openPage(address, auth));
  for (const page of after) {
    await waitForEvents(page, ["playerView"]);
  }
  // FR-115: the game still waits for the same choice.
  expect(after.map(({ playerViews }) => playerViews)).toEqual(
    before.map(({ playerViews }) => playerViews),
  );
});

it("removes a game once its lifetime passes, without telling anyone", async () => {
  const address = await startTestServer(2000);
  const { firstCode, secondCode } = await startGameInTurnOrder(address);
  const page = openPage(address, { linkCode: firstCode, pageId: "1" });
  await waitForEvents(page, ["playerView"]);

  // Opens the other player's link again and again until the game is gone.
  await expect
    .poll(
      async () => {
        const opened = openPage(address, { linkCode: secondCode, pageId: "2" });
        await expect.poll(() => opened.eventNames).toHaveLength(1);
        opened.socket.disconnect();
        return opened.eventNames;
      },
      { timeout: 10_000, interval: 100 },
    )
    // FR-116, FR-117.
    .toEqual(["gameNotAvailable"]);
  // FR-116: the page that still has the game open wasn't told.
  expect(page.eventNames).toEqual(["playerView"]);
  expect(page.socket.connected).toBe(true);

  const { isApplied } = await page.socket.emitWithAck("act", {
    type: "skipDeploy",
  });
  // FR-119-2.
  expect(isApplied).toBe(false);
  expect(page.eventNames).toEqual(["playerView", "gameNotAvailable"]);
});

it("tells a page whose link the server doesn't know that the game isn't available", async () => {
  const address = await startTestServer();

  const page = openPage(address, { linkCode: "made-up", pageId: "1" });
  // FR-117.
  await waitForEvents(page, ["gameNotAvailable"]);
  await waitForClose(page);
});
