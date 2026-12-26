import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import {
  countHostilesFaced,
  type Award,
  type GarrisonBonus,
  type PlayerCount,
  type ScoredFeature,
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

function HostilesFaced({
  scoredFeature,
  playerCount,
}: {
  readonly scoredFeature: ScoredFeature;
  readonly playerCount: PlayerCount;
}): ReactNode {
  const { playerId, cancelledHostileCount } = playerCount;
  const facedCount = countHostilesFaced(scoredFeature, playerCount);
  return (
    <>
      {" "}
      against <span data-hostiles-faced={playerId}>{facedCount}</span>{" "}
      {facedCount === 1 ? "hostile" : "hostiles"}
      {cancelledHostileCount > 0 && (
        <>
          {" "}
          (
          <span data-cancelled-hostiles={playerId}>
            {cancelledHostileCount}
          </span>{" "}
          cancelled)
        </>
      )}
    </>
  );
}

// Meets FR-121-10.
function SideCounts({
  scoredFeature,
}: {
  readonly scoredFeature: ScoredFeature;
}): ReactNode {
  const { hostileCount, playerCounts } = scoredFeature;
  return (
    <ul className="side-counts">
      {hostileCount > 0 && (
        <li data-hostile-count>
          {hostileCount} {hostileCount === 1 ? "hostile" : "hostiles"} on it
        </li>
      )}
      {playerCounts.map((playerCount) => (
        <li key={playerCount.playerId} data-player-count={playerCount.playerId}>
          <PlayerName name={playerCount.playerId} />: {playerCount.count}{" "}
          {playerCount.count === 1 ? "enforcer" : "enforcers"}
          {hostileCount > 0 && (
            <HostilesFaced
              scoredFeature={scoredFeature}
              playerCount={playerCount}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

// One garrison can have several bonuses on one scored feature, so its segment alone isn't a unique
// key. A scored feature never changes, so each bonus keeps its place in the list.
function withKeys(
  garrisonBonuses: readonly GarrisonBonus[],
): readonly (GarrisonBonus & { readonly key: string })[] {
  return garrisonBonuses.map((bonus, index) => ({
    ...bonus,
    key: `${segmentName(bonus.garrisonSegment)} ${String(index)}`,
  }));
}

function GarrisonBonuses({
  garrisonBonuses,
}: {
  readonly garrisonBonuses: readonly GarrisonBonus[];
}): ReactNode {
  return (
    <ul className="awards">
      {withKeys(garrisonBonuses).map(({ key, playerId, points }) => (
        <li key={key} data-garrison-bonus={playerId}>
          <PlayerName name={playerId} /> gets {formatPoints(points)} as a
          garrison bonus
        </li>
      ))}
    </ul>
  );
}

function ScoredFeatureItem({
  scoredFeature,
}: {
  readonly scoredFeature: ScoredFeature;
}): ReactNode {
  const { type, points, awards, garrisonBonuses } = scoredFeature;
  return (
    <li data-scored-feature={type}>
      <div>
        <span className="feature-type">{type}</span>: {formatPoints(points)}
      </div>
      <SideCounts scoredFeature={scoredFeature} />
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
