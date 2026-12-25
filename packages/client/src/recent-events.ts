import type { BountyClaim } from "@dust-law/engine/src/bounty.js";
import { isSameSegment } from "@dust-law/engine/src/feature.js";
import type {
  Discard,
  EnforcerSegment,
  GameState,
} from "@dust-law/engine/src/game-state.js";
import type { GarrisonChoice } from "@dust-law/engine/src/garrison.js";
import type { ScoredFeature } from "@dust-law/engine/src/score.js";

export interface GarrisonDecision {
  readonly choice: GarrisonChoice;
  // Undefined when the player left no garrison.
  readonly leftSegment: EnforcerSegment | undefined;
}

export interface RecentEvents {
  // What the last action scored, claimed and discarded. Scoring comes after a turn's last choice
  // (FR-45), so these show until the next tile is laid or discarded.
  readonly lastScoredFeatures: readonly ScoredFeature[];
  readonly lastBountyClaims: readonly BountyClaim[];
  readonly lastDiscard: Discard | undefined;
  // The decisions made since a tile was last laid or discarded.
  readonly garrisonDecisions: readonly GarrisonDecision[];
}

type EventState = Pick<
  GameState,
  "step" | "deployedEnforcers" | "scoredFeatures" | "bountyClaims" | "discards"
>;

export const NO_RECENT_EVENTS: RecentEvents = {
  lastScoredFeatures: [],
  lastBountyClaims: [],
  lastDiscard: undefined,
  garrisonDecisions: [],
};

function decisionsAfter(
  earlierDecisions: readonly GarrisonDecision[],
  { step }: EventState,
  { deployedEnforcers }: EventState,
): readonly GarrisonDecision[] {
  if (step.name === "lay" || step.name === "discard") {
    return [];
  }
  const choice = step.name === "garrison" ? step.choices[0] : undefined;
  if (choice === undefined) {
    return earlierDecisions;
  }
  // A garrison stays on the board (FR-75), so it's still there after the scoring.
  const leftSegment = choice.judgeSegments.find((judgeSegment) =>
    deployedEnforcers.some(
      ({ segment, isGarrison }) =>
        isGarrison === true && isSameSegment(segment, judgeSegment),
    ),
  );
  return [...earlierDecisions, { choice, leftSegment }];
}

// The states are the ones before and after an action.
export function eventsAfter(
  { garrisonDecisions }: RecentEvents,
  before: EventState,
  after: EventState,
): RecentEvents {
  return {
    lastScoredFeatures: after.scoredFeatures.slice(
      before.scoredFeatures.length,
    ),
    lastBountyClaims: after.bountyClaims.slice(before.bountyClaims.length),
    lastDiscard: after.discards.slice(before.discards.length).at(-1),
    garrisonDecisions: decisionsAfter(garrisonDecisions, before, after),
  };
}
