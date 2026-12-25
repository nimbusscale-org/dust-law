import {
  applyAction,
  replayGame,
  type Action,
} from "@dust-law/engine/src/engine.js";
import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { DefaultEventsMap, Server, Socket } from "socket.io";
import { z } from "zod";
import type { HeldGame, HeldGames, HeldPlayerLink } from "./held-games.js";
import {
  actionMessageSchema,
  hostAuthSchema,
  playerLinkAuthSchema,
  startGameMessageSchema,
  type ActAnswer,
  type PlayerLinkAuth,
  type ServerEvents,
  type StartGameAnswer,
} from "./messages.js";
import { makePlayerView } from "./player-view.js";

// A client can send anything, or nothing, in place of a message and its acknowledgement (CS-6).
interface ReceivedEvents {
  readonly startGame: (...received: readonly unknown[]) => void;
  readonly act: (...received: readonly unknown[]) => void;
}

interface ConnectionData {
  // Set on a connection that a player link opened.
  playerId?: string;
}

export type GameServer = Server<
  ReceivedEvents,
  ServerEvents,
  DefaultEventsMap,
  ConnectionData
>;

type Connection = Socket<
  ReceivedEvents,
  ServerEvents,
  DefaultEventsMap,
  ConnectionData
>;

const acknowledgementSchema = z.custom<
  (content: StartGameAnswer | ActAnswer) => void
>((value) => typeof value === "function");

function answer(
  received: readonly unknown[],
  content: StartGameAnswer | ActAnswer,
): void {
  const acknowledgement = acknowledgementSchema.safeParse(received.at(-1));
  if (acknowledgement.success) {
    acknowledgement.data(content);
  }
}

// Meets TD-7.
function connectionsIn(
  gameServer: GameServer,
  { room }: HeldGame,
): readonly Connection[] {
  const { adapter, sockets } = gameServer.of("/");
  return [...(adapter.rooms.get(room) ?? [])].flatMap(
    (connectionId) => sockets.get(connectionId) ?? [],
  );
}

function sendPlayerView(
  connection: Connection,
  { players }: HeldGame,
  gameState: GameState,
): void {
  const { playerId } = connection.data;
  if (playerId !== undefined) {
    connection.emit("playerView", makePlayerView(gameState, playerId, players));
  }
}

// Meets TR-9. Gives undefined when the rules don't allow the action.
function applyToGame(game: HeldGame, action: Action): GameState | undefined {
  // Meets AD-9.
  const { gameState, randomNumberGenerator } = replayGame(game.gameRecord);
  const next = applyAction(gameState, action, randomNumberGenerator);
  if (next !== undefined) {
    const { actions } = game.gameRecord;
    game.gameRecord = { ...game.gameRecord, actions: [...actions, action] };
  }
  return next;
}

function act(
  gameServer: GameServer,
  playerLink: HeldPlayerLink | undefined,
  message: unknown,
): ActAnswer {
  const parsed = actionMessageSchema.safeParse(message);
  if (playerLink === undefined || !parsed.success) {
    return { isApplied: false };
  }
  const { game, playerId } = playerLink;
  // TR-14.
  const gameState = applyToGame(game, { ...parsed.data, playerId });
  if (gameState === undefined) {
    return { isApplied: false };
  }
  // TD-8.
  for (const connection of connectionsIn(gameServer, game)) {
    sendPlayerView(connection, game, gameState);
  }
  return { isApplied: true };
}

// Meets FR-113. Gives false when a newer page has opened the link since this one did.
function moveToPage(playerLink: HeldPlayerLink, pageId: string): boolean {
  if (playerLink.olderPageIds.has(pageId)) {
    return false;
  }
  if (
    playerLink.newestPageId !== undefined &&
    playerLink.newestPageId !== pageId
  ) {
    playerLink.olderPageIds.add(playerLink.newestPageId);
  }
  playerLink.newestPageId = pageId;
  return true;
}

function closeOtherConnections(
  gameServer: GameServer,
  { game, playerId }: HeldPlayerLink,
): void {
  for (const connection of connectionsIn(gameServer, game)) {
    if (connection.data.playerId === playerId) {
      connection.emit("openedSomewhereElse");
      connection.disconnect(true);
    }
  }
}

function openPlayerLink(
  gameServer: GameServer,
  heldGames: HeldGames,
  connection: Connection,
  { linkCode, pageId }: PlayerLinkAuth,
): void {
  const playerLink = heldGames.findPlayerLink(linkCode);
  if (playerLink === undefined) {
    // FR-117.
    connection.emit("gameNotAvailable");
    connection.disconnect(true);
    return;
  }
  if (!moveToPage(playerLink, pageId)) {
    connection.emit("openedSomewhereElse");
    connection.disconnect(true);
    return;
  }
  closeOtherConnections(gameServer, playerLink);
  connection.data.playerId = playerLink.playerId;
  void connection.join(playerLink.game.room);
  connection.on("startGame", (...received) => {
    answer(received, { isStarted: false });
  });
  connection.on("act", (...received) => {
    // Looked up for each action, since the game can be removed while the page has it open (FR-116).
    const heldPlayerLink = heldGames.findPlayerLink(linkCode);
    if (heldPlayerLink === undefined) {
      // FR-119-2.
      connection.emit("gameNotAvailable");
    }
    answer(received, act(gameServer, heldPlayerLink, received[0]));
  });
  const { gameState } = replayGame(playerLink.game.gameRecord);
  // FR-112.
  sendPlayerView(connection, playerLink.game, gameState);
}

function serveHost(
  heldGames: HeldGames,
  connection: Connection,
  pickGameSeed: () => number,
): void {
  connection.on("startGame", (...received) => {
    const parsed = startGameMessageSchema.safeParse(received[0]);
    answer(
      received,
      parsed.success
        ? {
            isStarted: true,
            playerLinks: heldGames.startGame(parsed.data, pickGameSeed()),
          }
        : { isStarted: false },
    );
  });
  // FR-110, FR-111.
  connection.on("act", (...received) => {
    answer(received, { isApplied: false });
  });
}

export function serveConnections(
  gameServer: GameServer,
  heldGames: HeldGames,
  pickGameSeed: () => number,
): void {
  gameServer.on("connection", (connection) => {
    const { auth } = connection.handshake;
    const playerLinkAuth = playerLinkAuthSchema.safeParse(auth);
    if (playerLinkAuth.success) {
      openPlayerLink(gameServer, heldGames, connection, playerLinkAuth.data);
    } else if (hostAuthSchema.safeParse(auth).success) {
      serveHost(heldGames, connection, pickGameSeed);
    } else {
      connection.disconnect(true);
    }
  });
}
