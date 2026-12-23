export interface DemoPlayer {
  readonly name: string;
  // A CSS color.
  readonly color: string;
}

export const FIRST_PLAYER: DemoPlayer = { name: "Red", color: "#d62728" };

// In turn order.
export const DEMO_PLAYERS: readonly DemoPlayer[] = [
  FIRST_PLAYER,
  { name: "Blue", color: "#1f77b4" },
  { name: "Green", color: "#2ca02c" },
];

export function playerColorOf(playerName: string): string {
  const player = DEMO_PLAYERS.find(({ name }) => name === playerName);
  if (player === undefined) {
    throw new Error(`The demo has no player named "${playerName}".`);
  }
  return player.color;
}

export function nextPlayerName(playerName: string): string {
  const index = DEMO_PLAYERS.findIndex(({ name }) => name === playerName);
  return (DEMO_PLAYERS[index + 1] ?? FIRST_PLAYER).name;
}
