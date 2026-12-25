import type { ReactNode } from "react";
import { PlayerName } from "./player-name.js";
import type { GameView } from "./shown-game.js";

export function PlayerList({
  gameView: { players, currentPlayerId, step },
}: {
  readonly gameView: GameView;
}): ReactNode {
  return (
    <ul className="players">
      {players.map(({ id, enforcerSupply, handCount, pointsTotal }) => (
        <li
          key={id}
          data-player={id}
          aria-current={
            id === currentPlayerId && step.name !== "ended" ? "true" : undefined
          }
        >
          <PlayerName name={id} />
          <span>
            Enforcers: <span data-enforcer-supply>{enforcerSupply}</span>
          </span>
          <span>
            Tiles: <span data-hand-count>{handCount}</span>
          </span>
          <span>
            Points: <span data-points-total>{pointsTotal}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
