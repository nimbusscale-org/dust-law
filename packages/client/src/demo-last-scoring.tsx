import type { Award, ScoredFeature } from "@dust-law/engine/src/score.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import { segmentName } from "./segment-name.js";

function formatPoints(points: number): string {
  return `${String(points)} ${points === 1 ? "point" : "points"}`;
}

function Awards({ awards }: { readonly awards: readonly Award[] }): ReactNode {
  if (awards.length === 0) {
    return <div>Points go to no one</div>;
  }
  return (
    <ul className="demo-awards">
      {awards.map(({ playerId, points }) => (
        <li key={playerId}>
          <DemoPlayerName name={playerId} /> gets {formatPoints(points)}
        </li>
      ))}
    </ul>
  );
}

// Meets FR-102.
export function DemoLastScoring({
  scoredFeatures,
}: {
  readonly scoredFeatures: readonly ScoredFeature[];
}): ReactNode {
  return (
    <ul className="demo-last-scoring">
      {scoredFeatures.map(({ type, segments, points, awards }) => (
        <li key={segments.map(segmentName).join()} data-scored-feature={type}>
          <div>
            <span className="demo-feature-type">{type}</span>:{" "}
            {formatPoints(points)}
          </div>
          <Awards awards={awards} />
        </li>
      ))}
    </ul>
  );
}
