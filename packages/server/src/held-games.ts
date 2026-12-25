import { randomUUID } from "node:crypto";
import type { GameRecord } from "@dust-law/engine/src/engine.js";
import type { PlayerLink, StartGameMessage } from "./messages.js";
import { makeLinkCode } from "./random-codes.js";

export interface HeldGame {
  // The name of the game's Socket.IO room.
  readonly room: string;
  readonly players: StartGameMessage["players"];
  gameRecord: GameRecord;
}

export interface HeldPlayerLink extends PlayerLink {
  readonly game: HeldGame;
  // Undefined until a page opens the link.
  newestPageId: string | undefined;
  // The pages the game has moved away from (FR-113).
  readonly olderPageIds: Set<string>;
}

// Meets AD-11.
export class HeldGames {
  readonly #playerLinks = new Map<string, HeldPlayerLink>();
  readonly #timers = new Set<NodeJS.Timeout>();
  readonly #gameLifetimeMilliseconds: number;

  constructor(gameLifetimeMilliseconds: number) {
    this.#gameLifetimeMilliseconds = gameLifetimeMilliseconds;
  }

  // Gives the player links in the sequence of the message's players.
  startGame(
    { players, tilesPerPlayer }: StartGameMessage,
    seed: number,
  ): readonly PlayerLink[] {
    const playerIds = players.map(({ displayName }) => displayName);
    const game: HeldGame = {
      room: randomUUID(),
      players,
      gameRecord: {
        gameSetup: { playerIds, tilesPerPlayer },
        seed,
        actions: [],
      },
    };
    const playerLinks = playerIds.map((playerId) => ({
      playerId,
      linkCode: makeLinkCode(),
    }));
    for (const playerLink of playerLinks) {
      this.#playerLinks.set(playerLink.linkCode, {
        ...playerLink,
        game,
        newestPageId: undefined,
        olderPageIds: new Set(),
      });
    }
    this.#removeAfterLifetime(playerLinks);
    return playerLinks;
  }

  findPlayerLink(linkCode: string): HeldPlayerLink | undefined {
    return this.#playerLinks.get(linkCode);
  }

  stopTimers(): void {
    for (const timer of this.#timers) {
      clearTimeout(timer);
    }
    this.#timers.clear();
  }

  // Meets FR-116.
  #removeAfterLifetime(playerLinks: readonly PlayerLink[]): void {
    const timer = setTimeout(() => {
      this.#timers.delete(timer);
      for (const { linkCode } of playerLinks) {
        this.#playerLinks.delete(linkCode);
      }
    }, this.#gameLifetimeMilliseconds);
    this.#timers.add(timer);
  }
}
