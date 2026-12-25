import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import type { GameView } from "./shown-game.js";

export function DemoPlayerList({
  gameView: { players, currentPlayerId, step },
}: {
  readonly gameView: GameView;
}): ReactNode {
  return (
    <ul className="demo-players">
      {players.map(({ id, enforcerSupply, handCount, pointsTotal }) => (
        <li
          key={id}
          data-player={id}
          aria-current={
            id === currentPlayerId && step.name !== "ended" ? "true" : undefined
          }
        >
          <DemoPlayerName name={id} />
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
