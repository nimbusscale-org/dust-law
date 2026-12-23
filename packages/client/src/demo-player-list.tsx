import type { Player } from "@dust-law/engine/src/game-state.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";

export function DemoPlayerList({
  players,
  currentPlayerName,
}: {
  readonly players: readonly Player[];
  readonly currentPlayerName: string;
}): ReactNode {
  return (
    <ul className="demo-players">
      {players.map(({ id, enforcerSupply, pointsTotal }) => (
        <li
          key={id}
          data-player={id}
          aria-current={id === currentPlayerName ? "true" : undefined}
        >
          <DemoPlayerName name={id} />
          <span>
            Enforcers: <span data-enforcer-supply>{enforcerSupply}</span>
          </span>
          <span>
            Points: <span data-points-total>{pointsTotal}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
