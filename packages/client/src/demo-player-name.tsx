import type { ReactNode } from "react";
import { playerColorOf } from "./demo-players.js";

// Meets FR-127.
export function DemoPlayerName({ name }: { readonly name: string }): ReactNode {
  return (
    <span className="demo-player-name" style={{ color: playerColorOf(name) }}>
      {name}
    </span>
  );
}
