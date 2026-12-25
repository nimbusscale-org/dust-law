import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import type { GarrisonDecision } from "./recent-events.js";
import { segmentName } from "./segment-name.js";

// Meets FR-73.
export function DemoGarrisonDecisions({
  decisions,
}: {
  readonly decisions: readonly GarrisonDecision[];
}): ReactNode {
  return (
    <ul className="demo-garrison-decisions">
      {decisions.map(({ choice: { playerId, judgeSegments }, leftSegment }) => (
        <li
          key={judgeSegments.map(segmentName).join()}
          data-garrison-decision={playerId}
        >
          <DemoPlayerName name={playerId} /> left{" "}
          {leftSegment === undefined ? "no" : "a"} garrison
        </li>
      ))}
    </ul>
  );
}
