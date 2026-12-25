import {
  FEWEST_PLAYERS,
  FEWEST_TILES_PER_PLAYER,
  MOST_NAME_CHARACTERS,
  MOST_PLAYERS,
  MOST_TILES_PER_PLAYER,
  type GameSetupProblem,
} from "@dust-law/engine/src/game-setup.js";
import type { ReactNode } from "react";

function describeProblem(problem: GameSetupProblem): string {
  switch (problem) {
    case "tooFewPlayers":
      return `Add a player. A game needs at least ${String(FEWEST_PLAYERS)}`;
    case "tooManyPlayers":
      return `Remove a player. A game has at most ${String(MOST_PLAYERS)}`;
    case "blankName":
      return "Give each player a name";
    case "longName":
      return `Shorten each name to at most ${String(MOST_NAME_CHARACTERS)} characters`;
    case "spaceAroundName":
      return "Take out the space at the start or end of a name";
    case "sameName":
      return "Two players have the same name";
    case "sameColor":
      return "Two players have the same color";
    case "wrongTilesPerPlayer":
      return `Set the tiles per player to a whole number from ${String(FEWEST_TILES_PER_PLAYER)} to ${String(MOST_TILES_PER_PLAYER)}`;
  }
}

export function SetupProblems({
  problems,
}: {
  readonly problems: readonly GameSetupProblem[];
}): ReactNode {
  return (
    <ul className="setup-problems" aria-live="polite">
      {problems.map((problem) => (
        <li key={problem} data-setup-problem={problem}>
          {describeProblem(problem)}
        </li>
      ))}
    </ul>
  );
}
