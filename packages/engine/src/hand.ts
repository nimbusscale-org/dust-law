import type { GameState, Player } from "./game-state.js";
import { findPlacements } from "./placement.js";
import type { RandomNumberGenerator } from "./random-number-generator.js";
import { drawTile } from "./tile-generator.js";
import type { Tile } from "./tile.js";

export interface TakenTile {
  readonly tile: Tile;
  // The tile is out of the player's hand.
  readonly gameState: GameState;
}

function handOf({ players }: GameState, playerId: string): Player["hand"] {
  return players.find(({ id }) => id === playerId)?.hand ?? [];
}

function withHand(
  gameState: GameState,
  playerId: string,
  hand: Player["hand"],
): GameState {
  return {
    ...gameState,
    players: gameState.players.map((player) =>
      player.id === playerId ? { ...player, hand } : player,
    ),
  };
}

// Returns undefined when the hand has no tile at that place.
export function takeFromHand(
  gameState: GameState,
  playerId: string,
  handIndex: number,
): TakenTile | undefined {
  const hand = handOf(gameState, playerId);
  const tile = hand[handIndex];
  return (
    tile && {
      tile,
      gameState: withHand(
        gameState,
        playerId,
        hand.filter((unused, index) => index !== handIndex),
      ),
    }
  );
}

// Draws nothing once the tile supply is zero (FR-45, FR-49).
export function drawIntoHand(
  gameState: GameState,
  playerId: string,
  randomNumberGenerator: RandomNumberGenerator,
): GameState {
  if (gameState.tileSupply === 0) {
    return gameState;
  }
  const tile = drawTile(gameState.board, randomNumberGenerator);
  return {
    ...withHand(gameState, playerId, [...handOf(gameState, playerId), tile]),
    // FR-38.
    tileSupply: gameState.tileSupply - 1,
  };
}

export function isHandStuck(gameState: GameState, playerId: string): boolean {
  return handOf(gameState, playerId).every(
    (tile) => findPlacements(gameState.board, tile).length === 0,
  );
}
