import { once } from "node:events";
import { createServer, type Server as HttpServer } from "node:http";
import type { Socket as NetworkSocket } from "node:net";
import express from "express";
import { Server } from "socket.io";
import { serveConnections, type GameServer } from "./game-connections.js";
import { HeldGames } from "./held-games.js";
import { pickSeed } from "./random-codes.js";

export interface ServerSettings {
  // On port 0, the operating system picks a free port.
  readonly port: number;
  readonly gameLifetimeMilliseconds: number;
  // The folder of the built client.
  readonly clientFolder: string;
  // Every game then has this seed, so anyone who knows it can predict every draw.
  readonly fixedSeed?: number;
}

export interface RunningServer {
  // The real one, even when the settings ask for port 0.
  readonly port: number;
  // Closes every connection and timer.
  readonly stop: () => Promise<void>;
}

// A browser that has gone to sleep doesn't answer when the server closes its WebSocket, and the
// server would wait for it. So this gives a function that cuts every connection.
function trackNetworkSockets(httpServer: HttpServer): () => void {
  const networkSockets = new Set<NetworkSocket>();
  httpServer.on("connection", (networkSocket: NetworkSocket) => {
    networkSockets.add(networkSocket);
    networkSocket.once("close", () => networkSockets.delete(networkSocket));
  });
  return () => {
    for (const networkSocket of networkSockets) {
      networkSocket.destroy();
    }
  };
}

async function listen(httpServer: HttpServer, port: number): Promise<number> {
  httpServer.listen(port);
  // Rejects when the server can't listen, such as on a port that's in use.
  await once(httpServer, "listening");
  const address = httpServer.address();
  if (address === null || typeof address === "string") {
    throw new Error("The server isn't listening on a port.");
  }
  return address.port;
}

// Meets AD-13.
export async function startServer({
  port,
  gameLifetimeMilliseconds,
  clientFolder,
  fixedSeed,
}: ServerSettings): Promise<RunningServer> {
  const httpServer = createServer(
    express().use(express.static(clientFolder, { index: "demo.html" })),
  );
  const cutNetworkSockets = trackNetworkSockets(httpServer);
  const gameServer: GameServer = new Server(httpServer, {
    // Meets AD-8.
    transports: ["websocket"],
    serveClient: false,
  });
  const heldGames = new HeldGames(gameLifetimeMilliseconds);
  // TR-4, TR-116-1.
  serveConnections(gameServer, heldGames, () => fixedSeed ?? pickSeed());

  return {
    port: await listen(httpServer, port),
    stop: async () => {
      heldGames.stopTimers();
      const closed = gameServer.close();
      cutNetworkSockets();
      await closed;
    },
  };
}
