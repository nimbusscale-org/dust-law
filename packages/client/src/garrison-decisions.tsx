import type { ReactNode } from "react";
import { PlayerName } from "./player-name.js";
import type { GarrisonDecision } from "./recent-events.js";
import { segmentName } from "./segment-name.js";

// Meets FR-73.
export function GarrisonDecisions({
  decisions,
}: {
  readonly decisions: readonly GarrisonDecision[];
}): ReactNode {
  return (
    <ul className="garrison-decisions">
      {decisions.map(
        ({ choice: { playerId, enforcerSegments }, leftSegment }) => (
          <li
            key={enforcerSegments.map(segmentName).join()}
            data-garrison-decision={playerId}
          >
            <PlayerName name={playerId} /> left{" "}
            {leftSegment === undefined ? "no" : "a"} garrison
          </li>
        ),
      )}
    </ul>
  );
}
