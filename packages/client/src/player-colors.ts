import type { PlayerColor } from "@dust-law/engine/src/game-setup.js";

export interface ColoredPlayer {
  readonly id: string;
  readonly playerColor: PlayerColor;
}

export const CSS_COLORS: Readonly<Record<PlayerColor, string>> = {
  red: "#d62728",
  blue: "#1f77b4",
  green: "#2ca02c",
  orange: "#ff7f0e",
  purple: "#9467bd",
  teal: "#17becf",
  pink: "#e377c2",
  brown: "#8c564b",
};

export function cssColorOf(
  players: readonly ColoredPlayer[],
  playerId: string,
): string {
  const player = players.find(({ id }) => id === playerId);
  if (player === undefined) {
    throw new Error(`The game has no player "${playerId}".`);
  }
  return CSS_COLORS[player.playerColor];
}
