import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import type { ScoredFeature } from "@dust-law/engine/src/score.js";

export interface ScoringTurn {
  readonly turnNumber: number;
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly bountyClaims: readonly BountyClaim[];
}

// The newest turn is first. A turn that scored nothing is left out.
export function groupByTurn(
  scoredFeatures: readonly ScoredFeature[],
  bountyClaims: readonly BountyClaim[],
): readonly ScoringTurn[] {
  const turnNumbers = new Set(
    [...scoredFeatures, ...bountyClaims].map(({ turnNumber }) => turnNumber),
  );
  return [...turnNumbers]
    .toSorted((one, other) => other - one)
    .map((turnNumber) => ({
      turnNumber,
      scoredFeatures: scoredFeatures.filter(
        (feature) => feature.turnNumber === turnNumber,
      ),
      bountyClaims: bountyClaims.filter(
        (claim) => claim.turnNumber === turnNumber,
      ),
    }));
}
