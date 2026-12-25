import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { io, type Socket } from "socket.io-client";
import { afterEach, expect, it } from "vitest";
import type { PlayerView, StartGameAnswer } from "./messages.js";
import { startServer } from "./server.js";

const SETUP = {
  players: [
    { displayName: "Ada", playerColor: "red" },
    { displayName: "Bo", playerColor: "blue" },
  ],
  tilesPerPlayer: 10,
};
const WRONG_MESSAGES = [
  [],
  [null],
  [7],
  ["skipDeploy"],
  [[]],
  [{}],
  [{ players: null, tilesPerPlayer: {} }],
  [{ type: "lay" }],
  [{ type: "deploy", segment: { space: null } }],
  [{ type: "skipDeploy" }, "a second message"],
  [new Uint8Array([1, 2, 3])],
];

const cleanUps: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).toReversed()) {
    await cleanUp();
  }
});

async function startTestServer(
  clientFolder = import.meta.dirname,
): Promise<string> {
  const { port, stop } = await startServer({
    port: 0,
    gameLifetimeMilliseconds: 3_600_000,
    clientFolder,
    fixedSeed: 7,
  });
  cleanUps.push(stop);
  return `http://127.0.0.1:${String(port)}`;
}

// The socket has no types for its messages, so a test can send anything.
function connect(address: string, auth: object): Socket {
  const socket = io(address, {
    transports: ["websocket"],
    forceNew: true,
    auth,
  });
  cleanUps.push(() => socket.disconnect());
  return socket;
}

function startGame(host: Socket): Promise<StartGameAnswer> {
  return new Promise((resolve) => {
    host.emit("startGame", SETUP, resolve);
  });
}

async function firstLinkCode(address: string): Promise<string> {
  const startGameAnswer = await startGame(connect(address, {}));
  if (!startGameAnswer.isStarted) {
    throw new Error("The server started no game.");
  }
  return startGameAnswer.playerLinks[0]?.linkCode ?? "";
}

it("keeps running when messages have the wrong shape or no acknowledgement", async () => {
  const address = await startTestServer();
  const linkCode = await firstLinkCode(address);
  const host = connect(address, {});
  const page = connect(address, { linkCode, pageId: "1" });
  const playerViews: PlayerView[] = [];
  page.on("playerView", (playerView: PlayerView) => {
    playerViews.push(playerView);
  });

  for (const socket of [host, page]) {
    for (const message of WRONG_MESSAGES) {
      socket.emit("startGame", ...message);
      socket.emit("act", ...message);
    }
  }
  host.emit("startGame", SETUP);

  // CS-6: a connection's messages arrive in sequence, so the server has had the others first.
  expect(await startGame(host)).toMatchObject({ isStarted: true });
  expect(await page.emitWithAck("act", null)).toEqual({ isApplied: false });
  // CS-6: the game is still there, as it was.
  expect(playerViews.map(({ laidTiles }) => laidTiles.length)).toEqual([1]);
});

it.each([
  { fault: "no page ID", others: {} },
  { fault: "an empty page ID", others: { pageId: "" } },
  { fault: "a page ID of 101 characters", others: { pageId: "p".repeat(101) } },
  { fault: "a page ID that's a number", others: { pageId: 1 } },
  { fault: "a key it doesn't know", others: { pageId: "1", playerId: "Bo" } },
])("closes a player link's connection that has $fault", async ({ others }) => {
  const address = await startTestServer();
  const linkCode = await firstLinkCode(address);

  const page = connect(address, { linkCode, ...others });
  const eventNames: string[] = [];
  page.onAny((name: string) => {
    eventNames.push(name);
  });
  const reason = await new Promise((resolve) => {
    page.on("disconnect", resolve);
  });
  // CS-6.
  expect(reason).toBe("io server disconnect");
  expect(eventNames).toEqual([]);
});

it("serves the client's files on the port the games are on", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "client-"));
  cleanUps.push(() => rm(folder, { recursive: true }));
  await writeFile(path.join(folder, "index.html"), "the game");
  await writeFile(path.join(folder, "index.js"), "its script");
  const address = await startTestServer(folder);
  const read = async (file: string): Promise<string> =>
    (await fetch(`${address}/${file}`)).text();

  // AD-13.
  expect(await read("")).toBe("the game");
  expect(await read("index.js")).toBe("its script");
  expect(await firstLinkCode(address)).not.toBe("");
});
