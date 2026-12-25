import {
  countCategoryPoints,
  POINTS_CATEGORIES,
  type PointsCategory,
} from "@dust-law/engine/src/category-points.js";
import type { ReactNode } from "react";
import { PlayerName } from "./player-name.js";
import type { GameView } from "./shown-game.js";

const CATEGORY_HEADINGS: Readonly<Record<PointsCategory, string>> = {
  bastions: "Bastions",
  roads: "Roads",
  outposts: "Outposts",
  "garrison-bonuses": "Garrison bonuses",
  bounties: "Bounties",
  wastelands: "Wastelands",
};

// Meets FR-91.
function Winners({
  winnerNames,
}: {
  readonly winnerNames: readonly string[];
}): ReactNode {
  return winnerNames.map((name) => (
    <p key={name} data-winner={name}>
      <PlayerName name={name} /> wins
    </p>
  ));
}

function PointsTable({ gameView }: { readonly gameView: GameView }): ReactNode {
  return (
    <table className="points-table">
      <thead>
        <tr>
          <th scope="col">Points</th>
          {POINTS_CATEGORIES.map((category) => (
            <th key={category} scope="col">
              {CATEGORY_HEADINGS[category]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {gameView.players.map(({ id }) => (
          <tr key={id} data-final-player={id}>
            <th scope="row">
              <PlayerName name={id} />
            </th>
            {POINTS_CATEGORIES.map((category) => (
              <td key={category} data-category-points={category}>
                {countCategoryPoints(id, category, gameView)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Meets FR-103.
export function EndScreen({
  gameView,
  winnerNames,
}: {
  readonly gameView: GameView;
  readonly winnerNames: readonly string[];
}): ReactNode {
  return (
    <div className="end-screen" data-end-screen>
      <Winners winnerNames={winnerNames} />
      <PointsTable gameView={gameView} />
    </div>
  );
}
