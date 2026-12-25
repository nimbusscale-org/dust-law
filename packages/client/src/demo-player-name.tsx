import { use, type ReactNode } from "react";
import { cssColorOf } from "./player-colors.js";
import { PlayersContext } from "./players-context.js";

// Meets FR-111-4.
export function DemoPlayerName({ name }: { readonly name: string }): ReactNode {
  const players = use(PlayersContext);
  return (
    <span className="demo-player-name" data-player-name>
      <span
        className="demo-player-mark"
        data-player-mark
        style={{ backgroundColor: cssColorOf(players, name) }}
      />
      {name}
    </span>
  );
}
