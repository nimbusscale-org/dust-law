import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import type {
  Award,
  GarrisonBonus,
  PlayerCount,
  ScoredFeature,
} from "@dust-law/engine/src/score.js";
import type { ReactNode } from "react";
import { PlayerName } from "./player-name.js";
import { formatPoints } from "./format-points.js";
import { segmentName } from "./segment-name.js";

function Awards({ awards }: { readonly awards: readonly Award[] }): ReactNode {
  if (awards.length === 0) {
    return <div>Points go to no one</div>;
  }
  return (
    <ul className="awards">
      {awards.map(({ playerId, points }) => (
        <li key={playerId}>
          <PlayerName name={playerId} /> gets {formatPoints(points)}
        </li>
      ))}
    </ul>
  );
}

// Meets FR-51-1.
function SideCounts({
  playerCounts,
  hostileSideCount,
}: {
  readonly playerCounts: readonly PlayerCount[];
  // Undefined when the feature held no hostile.
  readonly hostileSideCount: number | undefined;
}): ReactNode {
  return (
    <ul className="side-counts">
      {playerCounts.map(({ playerId, count }) => (
        <li key={playerId} data-player-count={playerId}>
          <PlayerName name={playerId} />: {count}{" "}
          {count === 1 ? "enforcer" : "enforcers"}
        </li>
      ))}
      {hostileSideCount !== undefined && (
        <li data-hostile-count>
          Hostile side: {hostileSideCount}{" "}
          {hostileSideCount === 1 ? "hostile" : "hostiles"}
        </li>
      )}
    </ul>
  );
}

function GarrisonBonuses({
  garrisonBonuses,
}: {
  readonly garrisonBonuses: readonly GarrisonBonus[];
}): ReactNode {
  return (
    <ul className="awards">
      {garrisonBonuses.map(({ playerId, garrisonSegment, points }) => (
        <li key={segmentName(garrisonSegment)} data-garrison-bonus={playerId}>
          <PlayerName name={playerId} /> gets {formatPoints(points)} as a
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
    hostileCount,
    cancelledHostileCount,
    playerCounts,
  },
}: {
  readonly scoredFeature: ScoredFeature;
}): ReactNode {
  return (
    <li data-scored-feature={type}>
      <div>
        <span className="feature-type">{type}</span>: {formatPoints(points)}
      </div>
      {cancelledHostileCount > 0 && (
        <div>
          Hostiles cancelled:{" "}
          <span data-cancelled-hostiles>{cancelledHostileCount}</span>
        </div>
      )}
      <SideCounts
        playerCounts={playerCounts}
        hostileSideCount={
          hostileCount > 0 ? hostileCount - cancelledHostileCount : undefined
        }
      />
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
export function ScoringList({
  scoredFeatures,
  bountyClaims,
}: {
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly bountyClaims: readonly BountyClaim[];
}): ReactNode {
  return (
    <ul className="scoring-list">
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
