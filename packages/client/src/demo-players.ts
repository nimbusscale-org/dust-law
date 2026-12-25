import type { ColoredPlayer } from "./player-colors.js";

// Each player's ID is their name.
export const DEMO_PLAYERS: readonly ColoredPlayer[] = [
  { id: "Red", playerColor: "red" },
  { id: "Blue", playerColor: "blue" },
  { id: "Green", playerColor: "green" },
];

export const TILES_PER_PLAYER = 10;
