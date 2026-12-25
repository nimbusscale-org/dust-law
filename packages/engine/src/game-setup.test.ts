import { expect, it } from "vitest";
import { findGameSetupProblems, PLAYER_COLORS } from "./game-setup.js";
import type { GameSetupPlayer } from "./game-setup.js";

function playersNamed(
  ...displayNames: readonly string[]
): readonly GameSetupPlayer[] {
  return displayNames.map((displayName, index) => ({
    displayName,
    playerColor: PLAYER_COLORS[index] ?? "red",
  }));
}

const ADA_AND_BO = playersNamed("Ada", "Bo");

it.each([
  { fault: "1 player", players: playersNamed("Ada"), problem: "tooFewPlayers" },
  {
    fault: "6 players",
    players: playersNamed("A", "B", "C", "D", "E", "F"),
    problem: "tooManyPlayers",
  },
  {
    fault: "two empty names",
    players: playersNamed("", ""),
    problem: "blankName",
  },
  {
    fault: "a name that's only a zero-width space",
    players: playersNamed("Ada", "\u200b"),
    problem: "blankName",
  },
  {
    fault: "a name of 21 emoji",
    players: playersNamed("Ada", "\u{1f920}".repeat(21)),
    problem: "longName",
  },
  {
    fault: "a tab at the end of a name",
    players: playersNamed("Ada", "Bo\t"),
    problem: "spaceAroundName",
  },
  {
    // An é is one character, or an e and a combining accent.
    fault: "one name written in two ways",
    players: playersNamed("Ren\u00e9", "Rene\u0301"),
    problem: "sameName",
  },
  {
    fault: "two players with one color",
    players: ADA_AND_BO.map((player) => ({
      ...player,
      playerColor: "teal" as const,
    })),
    problem: "sameColor",
  },
  { fault: "9 tiles per player", tilesPerPlayer: 9 },
  { fault: "41 tiles per player", tilesPerPlayer: 41 },
  { fault: "half a tile", tilesPerPlayer: 10.5 },
])(
  "finds the one problem of a game setup with $fault",
  ({
    players = ADA_AND_BO,
    tilesPerPlayer = 10,
    problem = "wrongTilesPerPlayer",
  }) => {
    // FR-11, FR-13, FR-105, FR-106, FR-116-1, FR-116-2, FR-116-3, FR-126.
    expect(findGameSetupProblems({ players, tilesPerPlayer })).toEqual([
      problem,
    ]);
  },
);
