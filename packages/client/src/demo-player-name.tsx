import type { ReactNode } from "react";
import { playerColorOf } from "./demo-players.js";

// Meets FR-111-4.
export function DemoPlayerName({ name }: { readonly name: string }): ReactNode {
  return (
    <span className="demo-player-name" data-player-name>
      <span
        className="demo-player-mark"
        data-player-mark
        style={{ backgroundColor: playerColorOf(name) }}
      />
      {name}
    </span>
  );
}
