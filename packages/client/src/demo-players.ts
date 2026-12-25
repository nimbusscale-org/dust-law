export interface DemoPlayer {
  readonly name: string;
  // A CSS color.
  readonly color: string;
}

export const DEMO_PLAYERS: readonly DemoPlayer[] = [
  { name: "Red", color: "#d62728" },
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
