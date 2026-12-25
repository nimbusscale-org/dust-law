import type { GameState } from "@dust-law/engine/src/game-state.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";

export function DemoPlayerList({
  gameState: { players, currentPlayerId, step },
}: {
  readonly gameState: GameState;
}): ReactNode {
  return (
    <ul className="demo-players">
      {players.map(({ id, enforcerSupply, hand, pointsTotal }) => (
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
            Tiles: <span data-hand-count>{hand.length}</span>
          </span>
          <span>
            Points: <span data-points-total>{pointsTotal}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
