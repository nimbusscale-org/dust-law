import type { GameState } from "./game-state.js";
import { sumPointsOf } from "./score.js";
import type { Award, GarrisonBonus, ScoredFeature } from "./score.js";

// Meets FR-103.
export const POINTS_CATEGORIES = [
  "bastions",
  "roads",
  "outposts",
  "garrison-bonuses",
  "bounties",
  "wastelands",
] as const;

export type PointsCategory = (typeof POINTS_CATEGORIES)[number];

type PointsSources = Pick<GameState, "scoredFeatures" | "bountyClaims">;

function pointsGivenIn(
  category: PointsCategory,
  { scoredFeatures, bountyClaims }: PointsSources,
): readonly (Award | GarrisonBonus)[] {
  const awardsFor = (type: ScoredFeature["type"]): readonly Award[] =>
    scoredFeatures
      .filter((feature) => feature.type === type)
      .flatMap(({ awards }) => awards);
  switch (category) {
    case "bastions":
      return awardsFor("bastion");
    case "roads":
      return awardsFor("road");
    case "outposts":
      return awardsFor("outpost");
    case "garrison-bonuses":
      return scoredFeatures.flatMap(({ garrisonBonuses }) => garrisonBonuses);
    case "bounties":
      return bountyClaims.flatMap(({ awards }) => awards);
    case "wastelands":
      return awardsFor("wasteland");
  }
}

export function countCategoryPoints(
  playerId: string,
  category: PointsCategory,
  pointsSources: PointsSources,
): number {
  return sumPointsOf({ id: playerId }, pointsGivenIn(category, pointsSources));
}
