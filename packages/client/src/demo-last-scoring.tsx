import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import type {
  Award,
  GarrisonBonus,
  ScoredFeature,
} from "@dust-law/engine/src/score.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import { formatPoints } from "./format-points.js";
import { segmentName } from "./segment-name.js";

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

function GarrisonBonuses({
  garrisonBonuses,
}: {
  readonly garrisonBonuses: readonly GarrisonBonus[];
}): ReactNode {
  return (
    <ul className="demo-awards">
      {garrisonBonuses.map(({ playerId, garrisonSegment, points }) => (
        <li key={segmentName(garrisonSegment)} data-garrison-bonus={playerId}>
          <DemoPlayerName name={playerId} /> gets {formatPoints(points)} as a
          garrison bonus
        </li>
      ))}
    </ul>
  );
}

function ScoredFeatureItem({
  scoredFeature: {
    type,
    points,
    awards,
    garrisonBonuses,
    cancelledHostileCount,
  },
}: {
  readonly scoredFeature: ScoredFeature;
}): ReactNode {
  return (
    <li data-scored-feature={type}>
      <div>
        <span className="demo-feature-type">{type}</span>:{" "}
        {formatPoints(points)}
      </div>
      {cancelledHostileCount > 0 && (
        <div>
          Hostiles cancelled:{" "}
          <span data-cancelled-hostiles>{cancelledHostileCount}</span>
        </div>
      )}
      <Awards awards={awards} />
      <GarrisonBonuses garrisonBonuses={garrisonBonuses} />
    </li>
  );
}

function ClaimedBountyItem({
  claim: { bountyName, awards },
}: {
  readonly claim: BountyClaim;
}): ReactNode {
  return (
    <li data-last-claimed-bounty={bountyName}>
      <div>Bounty claimed: {bountyName}</div>
      <Awards awards={awards} />
    </li>
  );
}

// Meets FR-102.
export function DemoLastScoring({
  scoredFeatures,
  bountyClaims,
}: {
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly bountyClaims: readonly BountyClaim[];
}): ReactNode {
  return (
    <ul className="demo-last-scoring">
      {scoredFeatures.map((scoredFeature) => (
        <ScoredFeatureItem
          key={scoredFeature.segments.map(segmentName).join()}
          scoredFeature={scoredFeature}
        />
      ))}
      {bountyClaims.map((claim) => (
        <ClaimedBountyItem key={claim.bountyName} claim={claim} />
      ))}
    </ul>
  );
}
