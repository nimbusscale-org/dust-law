import { findDeployableSegments } from "@dust-law/engine/src/deploy.js";
import {
  applyAction,
  startGame,
  type Action,
} from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import { findPlacements } from "@dust-law/engine/src/placement.js";
import { createRandomNumberGenerator } from "@dust-law/engine/src/random-number-generator.js";
import { io, type Socket } from "socket.io-client";
import { afterEach, expect, it } from "vitest";
import type { PlayerView } from "./messages.js";
import { startServer } from "./server.js";

const FIXED_SEED = 116_116_116;
const PLAYERS = [
  { displayName: "Ada", playerColor: "red" },
  { displayName: "Bo", playerColor: "teal" },
  { displayName: "Cy", playerColor: "brown" },
];
const PLAYER_IDS = PLAYERS.map(({ displayName }) => displayName);
const TILES_PER_PLAYER = 10;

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

interface PlayerPage {
  readonly playerId: string;
  readonly socket: Socket<ServerEvents, ClientEvents>;
  readonly playerViews: PlayerView[];
  // Each event the page got, in sequence.
  readonly eventNames: string[];
}

interface Game {
  readonly pages: readonly PlayerPage[];
  // The test plays the same game in the engine, so it knows what each player view should hold.
  readonly generator: () => number;
  gameState: GameState;
}

const cleanUps: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).toReversed()) {
    await cleanUp();
  }
});

async function startTestServer(): Promise<string> {
  const { port, stop } = await startServer({
    port: 0,
    gameLifetimeMilliseconds: 3_600_000,
    clientFolder: import.meta.dirname,
    fixedSeed: FIXED_SEED,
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

function openPage(
  address: string,
  playerId: string,
  linkCode: string,
): PlayerPage {
  const socket = connect(address, { linkCode, pageId: `${playerId}'s page` });
  const page: PlayerPage = {
    playerId,
    socket,
    playerViews: [],
    eventNames: [],
  };
  socket.on("playerView", (playerView) => {
    page.playerViews.push(playerView);
  });
  socket.onAny((name: string) => {
    page.eventNames.push(name);
  });
  return page;
}

// Waits until each page has had this many player views.
async function waitForViews(
  { pages }: Pick<Game, "pages">,
  count: number,
): Promise<void> {
  await expect
    .poll(() => pages.map(({ playerViews }) => playerViews.length), {
      interval: 5,
      timeout: 5000,
    })
    .toEqual(pages.map(() => count));
}

async function openGame(address: string): Promise<Game> {
  const { playerLinks = [] } = await connect(address, {}).emitWithAck(
    "startGame",
    { players: PLAYERS, tilesPerPlayer: TILES_PER_PLAYER },
  );
  const pages = playerLinks.map(({ playerId, linkCode }) =>
    openPage(address, playerId, linkCode),
  );
  expect(pages).toHaveLength(PLAYERS.length);
  await waitForViews({ pages }, 1);
  const generator = createRandomNumberGenerator(FIXED_SEED);
  const gameSetup = { playerIds: PLAYER_IDS, tilesPerPlayer: TILES_PER_PLAYER };
  return { pages, generator, gameState: startGame(gameSetup, generator) };
}

function pageOf({ pages }: Game, playerId: string): PlayerPage {
  const page = pages.find((candidate) => candidate.playerId === playerId);
  if (page === undefined) {
    throw new Error(`${playerId} has no page.`);
  }
  return page;
}

function findLayAction({
  board,
  players,
  currentPlayerId: playerId,
}: GameState): Action {
  const hand = players.find(({ id }) => id === playerId)?.hand ?? [];
  const [action] = hand.flatMap((tile, handIndex) =>
    findPlacements(board, tile).map(
      ({ space, rotation }) =>
        ({ type: "lay", playerId, handIndex, space, rotation }) as const,
    ),
  );
  if (action === undefined) {
    throw new Error("No tile in the hand can be laid.");
  }
  return action;
}

// Deploys and leaves a garrison wherever the rules allow it.
function findAction(gameState: GameState): Action {
  const { step, currentPlayerId: playerId } = gameState;
  if (step.name === "deploy") {
    const [segment] = findDeployableSegments(
      gameState,
      playerId,
      step.laidSpace,
    );
    return segment === undefined
      ? { type: "skipDeploy", playerId }
      : { type: "deploy", playerId, segment };
  }
  if (step.name === "garrison") {
    const [choice] = step.choices;
    const [segment] = choice?.enforcerSegments ?? [];
    if (choice === undefined || segment === undefined) {
      throw new Error("The garrison step asks nobody.");
    }
    return { type: "leaveGarrison", playerId: choice.playerId, segment };
  }
  return step.name === "discard"
    ? { type: "discard", playerId, handIndex: 0 }
    : findLayAction(gameState);
}

function withoutPlayerId(action: Action): object {
  return Object.fromEntries(
    Object.entries(action).filter(([key]) => key !== "playerId"),
  );
}

// Takes an action on its player's page, and in the engine.
async function takeAction(game: Game, action: Action): Promise<void> {
  const next = applyAction(game.gameState, action, game.generator);
  if (next === undefined) {
    throw new Error(`The engine rejected ${JSON.stringify(action)}.`);
  }
  game.gameState = next;
  const { socket, playerViews } = pageOf(game, action.playerId);
  const viewCount = playerViews.length;
  // TR-9: an action the rules allow is applied.
  expect(await socket.emitWithAck("act", withoutPlayerId(action))).toEqual({
    isApplied: true,
  });
  await waitForViews(game, viewCount + 1);
}

function playerColorOf(playerId: string): string | undefined {
  return PLAYERS.find(({ displayName }) => displayName === playerId)
    ?.playerColor;
}

function expectedView(gameState: GameState, playerId: string): unknown {
  const { board, players, ...others } = gameState;
  return {
    ...others,
    playerId,
    hand: players.find(({ id }) => id === playerId)?.hand,
    laidTiles: [...board.laidTiles.values()],
    players: players.map(({ id, enforcerSupply, pointsTotal, hand }) => ({
      id,
      playerColor: playerColorOf(id),
      enforcerSupply,
      pointsTotal,
      handCount: hand.length,
    })),
  };
}

function newestViews({ pages }: Game): unknown[] {
  return pages.map(({ playerViews }) => playerViews.at(-1));
}

function expectedViews({ pages, gameState }: Game): unknown[] {
  return pages.map(({ playerId }) => expectedView(gameState, playerId));
}

it("sends every player only their own view after each action of a whole game", async () => {
  const game = await openGame(await startTestServer());

  // FR-112, TR-116-1: each link shows its own player the game that the fixed seed starts.
  expect(newestViews(game)).toEqual(expectedViews(game));

  while (game.gameState.step.name !== "ended") {
    await takeAction(game, findAction(game.gameState));
    // FR-4, TR-10, TR-11, TR-12: the tiles are the ones the seed draws, and the player view has no
    // field for the seed, the generator's state or another player's hand.
    expect(newestViews(game)).toEqual(expectedViews(game));
  }
  // FR-114.
  expect(new Set(game.pages.flatMap(({ eventNames }) => eventNames))).toEqual(
    new Set(["playerView"]),
  );
}, 60_000);

it("rejects each action the rules don't allow, and the game goes on", async () => {
  const game = await openGame(await startTestServer());
  const { currentPlayerId } = game.gameState;
  const { socket, playerViews } = pageOf(game, currentPlayerId);
  const legal = withoutPlayerId(findLayAction(game.gameState));
  const rejected = [
    { type: "skipDeploy" },
    { ...legal, handIndex: 2 },
    // The start tile is there.
    { ...legal, space: { x: 0, y: 0 } },
    { ...legal, space: { x: 50, y: 50 } },
    { ...legal, rotation: 45 },
    // A client can't say what it draws.
    { ...legal, drawnTile: playerViews[0]?.hand[0] },
    { type: "chat", text: "Hello" },
    null,
  ];

  for (const message of rejected) {
    // TR-9, TR-10.
    expect(await socket.emitWithAck("act", message)).toEqual({
      isApplied: false,
    });
  }
  await takeAction(game, findLayAction(game.gameState));
  // TR-9: the rejected actions changed nothing, and nobody was sent a view for them.
  expect(newestViews(game)).toEqual(expectedViews(game));
  expect(game.pages.map(({ playerViews }) => playerViews.length)).toEqual(
    PLAYERS.map(() => 2),
  );
});

it("applies an action only for the player whose link opened the connection", async () => {
  const game = await openGame(await startTestServer());
  const { currentPlayerId } = game.gameState;
  const action = findLayAction(game.gameState);
  const others = game.pages.filter(
    ({ playerId }) => playerId !== currentPlayerId,
  );

  for (const { socket } of others) {
    // TR-14: the same action is legal for the current player.
    expect(await socket.emitWithAck("act", withoutPlayerId(action))).toEqual({
      isApplied: false,
    });
    // TR-14: a client can't say who it acts for.
    expect(await socket.emitWithAck("act", action)).toEqual({
      isApplied: false,
    });
  }
  await takeAction(game, action);
  expect(newestViews(game)).toEqual(expectedViews(game));
});

it("passes nothing but game actions on to the other players", async () => {
  const game = await openGame(await startTestServer());
  const action = findLayAction(game.gameState);
  const { socket } = pageOf(game, action.playerId);
  const untypedSocket: Socket = socket;

  untypedSocket.emit("chat", "Hello");
  untypedSocket.emit("playerView", "Hello");
  await takeAction(game, action);
  // FR-114: a connection's messages arrive in sequence, so the chat would have come by now.
  expect(game.pages.map(({ eventNames }) => eventNames)).toEqual(
    PLAYERS.map(() => ["playerView", "playerView"]),
  );
});

it("keeps two games on one server separate", async () => {
  const address = await startTestServer();
  const first = await openGame(address);
  const second = await openGame(address);

  await takeAction(first, findAction(first.gameState));
  await takeAction(first, findAction(first.gameState));
  // FR-2: the other game's players see their own game, as it was.
  expect(second.pages.map(({ playerViews }) => playerViews.length)).toEqual(
    PLAYERS.map(() => 1),
  );
  await takeAction(second, findAction(second.gameState));
  // FR-2.
  expect(newestViews(second)).toEqual(expectedViews(second));
  expect(newestViews(first)).toEqual(expectedViews(first));
});
