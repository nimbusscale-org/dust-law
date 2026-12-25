import { use, type ReactNode } from "react";
import { cssColorOf } from "./player-colors.js";
import { PlayersContext } from "./players-context.js";

// Meets FR-111-4.
export function PlayerName({ name }: { readonly name: string }): ReactNode {
  const players = use(PlayersContext);
  return (
    <span className="player-name" data-player-name>
      <span
        className="player-mark"
        data-player-mark
        style={{ backgroundColor: cssColorOf(players, name) }}
      />
      {name}
    </span>
  );
}
