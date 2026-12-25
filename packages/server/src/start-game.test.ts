import { io, type Socket } from "socket.io-client";
import { afterEach, expect, it } from "vitest";
import type { PlayerView } from "./messages.js";
import { startServer } from "./server.js";

const RED = { displayName: "Ada", playerColor: "red" };
const BLUE = { displayName: "Bo", playerColor: "blue" };
const PLAYER_COLORS = [
  "red",
  "blue",
  "green",
  "orange",
  "purple",
  "teal",
  "pink",
  "brown",
];
// Enough for 128 bits, when each character is one of 64.
const SHORTEST_LINK_CODE = 22;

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

const cleanUps: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).toReversed()) {
    await cleanUp();
  }
});

async function startTestServer(fixedSeed?: number): Promise<string> {
  const { port, stop } = await startServer({
    port: 0,
    gameLifetimeMilliseconds: 3_600_000,
    clientFolder: import.meta.dirname,
    ...(fixedSeed === undefined ? {} : { fixedSeed }),
  });
  cleanUps.push(stop);
  return `http://127.0.0.1:${String(port)}`;
}

function connect(
  address: string,
  auth: Readonly<Record<string, string>>,
): Socket<ServerEvents, ClientEvents> {
  const socket: Socket<ServerEvents, ClientEvents> = io(address, {
    transports: ["websocket"],
    forceNew: true,
    auth,
  });
  cleanUps.push(() => socket.disconnect());
  return socket;
}

function playersNamed(...displayNames: readonly string[]) {
  return displayNames.map((displayName, index) => ({
    displayName,
    playerColor: PLAYER_COLORS[index] ?? "",
  }));
}

// Starts a game, and gives the first player's view of it.
async function openNewGame(address: string): Promise<PlayerView> {
  const { playerLinks = [] } = await connect(address, {}).emitWithAck(
    "startGame",
    { players: [RED, BLUE], tilesPerPlayer: 10 },
  );
  const linkCode = playerLinks[0]?.linkCode ?? "";
  const socket = connect(address, { linkCode, pageId: "a page" });
  return new Promise((resolve) => {
    socket.on("playerView", resolve);
  });
}

it.each([
  {
    rule: "2 players and the fewest tiles",
    message: { players: [RED, BLUE], tilesPerPlayer: 10 },
  },
  {
    rule: "5 players and the most tiles",
    message: {
      players: playersNamed("A", "B", "C", "D", "E"),
      tilesPerPlayer: 40,
    },
  },
  {
    rule: "the last of the colors",
    message: {
      players: PLAYER_COLORS.slice(-3).map((playerColor) => ({
        displayName: `The ${playerColor} one`,
        playerColor,
      })),
      tilesPerPlayer: 20,
    },
  },
  {
    rule: "names of 1 and 20 characters",
    message: { players: playersNamed("A", "B".repeat(20)), tilesPerPlayer: 20 },
  },
])("starts a game with $rule", async ({ message }) => {
  const address = await startTestServer();

  const answer = await connect(address, {}).emitWithAck("startGame", message);
  // TR-9, TR-11, FR-109, FR-116-1: the host gets each player's link in sequence, and nothing else.
  expect(answer).toEqual({
    isStarted: true,
    playerLinks: message.players.map(({ displayName }, index) => ({
      playerId: displayName,
      linkCode: answer.playerLinks?.[index]?.linkCode ?? "missing",
    })),
  });
});

it.each([
  { rule: "1 player", players: [RED] },
  { rule: "6 players", players: playersNamed("A", "B", "C", "D", "E", "F") },
  { rule: "9 tiles per player", tilesPerPlayer: 9 },
  { rule: "41 tiles per player", tilesPerPlayer: 41 },
  { rule: "half a tile", tilesPerPlayer: 10.5 },
  { rule: "two players with one name", players: playersNamed("Ada", "Ada") },
  {
    rule: "two players with one color",
    players: [RED, { ...BLUE, playerColor: "red" }],
  },
  {
    rule: "a color that isn't in the set",
    players: [RED, { ...BLUE, playerColor: "mauve" }],
  },
  { rule: "an empty name", players: playersNamed("Ada", "") },
  {
    rule: "a name of 21 characters",
    players: playersNamed("A", "B".repeat(21)),
  },
  { rule: "a space before a name", players: playersNamed("Ada", " Bo") },
  { rule: "a space after a name", players: playersNamed("Ada", "Bo ") },
])(
  "starts no game with $rule",
  async ({ players = [RED, BLUE], tilesPerPlayer = 20 }) => {
    const address = await startTestServer();
    const host = connect(address, {});

    // TR-9, FR-116-1.
    expect(
      await host.emitWithAck("startGame", { players, tilesPerPlayer }),
    ).toEqual({ isStarted: false });
  },
);

it("starts the same game each time when the fixed seed is set", async () => {
  const address = await startTestServer(7);

  const first = await openNewGame(address);
  // TR-116-1.
  expect(await openNewGame(address)).toEqual(first);
  // TR-116-1: the game comes from the setting's value.
  expect(await openNewGame(await startTestServer(8))).not.toEqual(first);
});

it("picks a new seed for each game when no fixed seed is set", async () => {
  const address = await startTestServer();

  const first = await openNewGame(address);
  // TR-4.
  expect(await openNewGame(address)).not.toEqual(first);
});

it("gives each player link a code nobody can guess", async () => {
  // With the same seed for each game, so the codes can't come from it.
  const address = await startTestServer(7);
  const host = connect(address, {});
  const linkCodes: string[] = [];
  for (let game = 0; game < 10; game += 1) {
    const { playerLinks = [] } = await host.emitWithAck("startGame", {
      players: [RED, BLUE],
      tilesPerPlayer: 10,
    });
    linkCodes.push(...playerLinks.map(({ linkCode }) => linkCode));
  }

  // TR-13.
  expect(new Set(linkCodes).size).toBe(20);
  expect(linkCodes.filter(({ length }) => length < SHORTEST_LINK_CODE)).toEqual(
    [],
  );
});
