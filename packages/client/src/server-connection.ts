import type {
  ActionMessage,
  ClientEvents,
  PlayerView,
  ServerEvents,
  StartGameAnswer,
  StartGameMessage,
} from "@dust-law/server/src/messages.js";
import { io, type Socket } from "socket.io-client";

// Meets AD-8.
const TRANSPORTS = ["websocket"];
const START_TIMEOUT_MILLISECONDS = 5000;

// Made once, so the page keeps it when it connects again (FR-113). Browsers offer
// crypto.randomUUID only over HTTPS, and this works over HTTP too.
const PAGE_ID = crypto.getRandomValues(new Uint32Array(4)).join("-");

export interface PlayerLinkHandlers {
  readonly onPlayerView: (
    playerView: PlayerView,
    // True on the first one after the connection dropped, since actions can have been missed.
    hasMissedViews: boolean,
  ) => void;
  readonly onOpenedSomewhereElse: () => void;
  readonly onGameNotAvailable: () => void;
  readonly onActionRejected: () => void;
}

export interface PlayerLinkConnection {
  readonly act: (message: ActionMessage) => void;
  readonly close: () => void;
}

export type OpenPlayerLink = (
  linkCode: string,
  handlers: PlayerLinkHandlers,
) => PlayerLinkConnection;

// Rejects when the server doesn't answer in time.
export type StartGameOnServer = (
  message: StartGameMessage,
) => Promise<StartGameAnswer>;

export const startGameOnServer: StartGameOnServer = async (message) => {
  const socket: Socket<ServerEvents, ClientEvents> = io({
    transports: TRANSPORTS,
    forceNew: true,
  });
  try {
    return await new Promise((resolve, reject) => {
      socket
        .timeout(START_TIMEOUT_MILLISECONDS)
        .emit("startGame", message, (error, startGameAnswer) => {
          // The type leaves out that the error is null when the answer came in time.
          if (error instanceof Error) {
            reject(error);
          } else {
            resolve(startGameAnswer);
          }
        });
    });
  } finally {
    socket.disconnect();
  }
};

export const openPlayerLink: OpenPlayerLink = (linkCode, handlers) => {
  const socket: Socket<ServerEvents, ClientEvents> = io({
    transports: TRANSPORTS,
    forceNew: true,
    auth: { linkCode, pageId: PAGE_ID },
  });
  let isWaitingForAnswer = false;
  let hasMissedViews = false;
  socket.on("disconnect", () => {
    hasMissedViews = true;
  });
  socket.on("playerView", (playerView) => {
    // The answer never comes when the connection drops first, so a player view ends the wait too.
    isWaitingForAnswer = false;
    handlers.onPlayerView(playerView, hasMissedViews);
    hasMissedViews = false;
  });
  socket.on("openedSomewhereElse", handlers.onOpenedSomewhereElse);
  socket.on("gameNotAvailable", handlers.onGameNotAvailable);
  return {
    act: (message) => {
      // Socket.IO would keep a message until it connects again, and send it late. A double tap would
      // send two choices. So both are dropped.
      if (!socket.connected || isWaitingForAnswer) {
        return;
      }
      isWaitingForAnswer = true;
      socket.emit("act", message, ({ isApplied }) => {
        isWaitingForAnswer = false;
        if (!isApplied) {
          handlers.onActionRejected();
        }
      });
    },
    close: () => {
      socket.disconnect();
    },
  };
};
