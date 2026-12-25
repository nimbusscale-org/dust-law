// Meets FR-107.
export const PLAYER_COLORS = [
  "red",
  "blue",
  "green",
  "orange",
  "purple",
  "teal",
  "pink",
  "brown",
] as const;

export type PlayerColor = (typeof PLAYER_COLORS)[number];

// FR-13, FR-105.
export const FEWEST_PLAYERS = 2;
export const MOST_PLAYERS = 5;
// FR-11.
export const FEWEST_TILES_PER_PLAYER = 10;
export const MOST_TILES_PER_PLAYER = 40;
// Meets FR-12.
export const DEFAULT_TILES_PER_PLAYER = 20;
// FR-116-1.
export const MOST_NAME_CHARACTERS = 20;

export interface GameSetupPlayer {
  readonly displayName: string;
  readonly playerColor: PlayerColor;
}

export interface GameSetupChoices {
  readonly players: readonly GameSetupPlayer[];
  readonly tilesPerPlayer: number;
}

const GAME_SETUP_PROBLEMS = [
  "tooFewPlayers",
  "tooManyPlayers",
  "blankName",
  "longName",
  "spaceAroundName",
  "sameName",
  "sameColor",
  "wrongTilesPerPlayer",
] as const;

export type GameSetupProblem = (typeof GAME_SETUP_PROBLEMS)[number];

// Meets FR-116-3.
export function composeDisplayName(displayName: string): string {
  return displayName.normalize("NFC");
}

// Meets FR-116-2.
function isBlank(displayName: string): boolean {
  return !/[^\s\p{Cc}\p{Cf}]/u.test(displayName);
}

// The text's length would count some code points as 2.
function countCharacters(displayName: string): number {
  return Array.from(displayName).length;
}

function hasRepeat(values: readonly string[]): boolean {
  return new Set(values).size < values.length;
}

// Gives each problem once, however many players have it. An empty list means the game can start.
export function findGameSetupProblems({
  players,
  tilesPerPlayer,
}: GameSetupChoices): readonly GameSetupProblem[] {
  const names = players.map(({ displayName }) =>
    composeDisplayName(displayName),
  );
  const isBroken: Readonly<Record<GameSetupProblem, boolean>> = {
    tooFewPlayers: players.length < FEWEST_PLAYERS,
    tooManyPlayers: players.length > MOST_PLAYERS,
    blankName: names.some(isBlank),
    longName: names.some(
      (name) => countCharacters(name) > MOST_NAME_CHARACTERS,
    ),
    // A blank name is a problem already, so the host isn't told to fix it twice.
    spaceAroundName: names.some(
      (name) => !isBlank(name) && name !== name.trim(),
    ),
    // FR-106.
    sameName: hasRepeat(names.filter((name) => !isBlank(name))),
    // FR-126.
    sameColor: hasRepeat(players.map(({ playerColor }) => playerColor)),
    wrongTilesPerPlayer:
      !Number.isInteger(tilesPerPlayer) ||
      tilesPerPlayer < FEWEST_TILES_PER_PLAYER ||
      tilesPerPlayer > MOST_TILES_PER_PLAYER,
  };
  return GAME_SETUP_PROBLEMS.filter((problem) => isBroken[problem]);
}
