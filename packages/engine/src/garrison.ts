import { tileAt } from "./board.js";
import type { Board, Space } from "./board.js";
import { borderedBastionSegments } from "./feature-points.js";
import { featureOf, isSameSegment } from "./feature.js";
import type { Feature, LaidSegment } from "./feature.js";
import { findFinished } from "./finish.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
} from "./game-state.js";

// One player's choice in one bastion.
export interface GarrisonChoice {
  readonly playerId: string;
  readonly judgeSegments: readonly EnforcerSegment[];
}

export interface GarrisonLeaving {
  readonly playerId: string;
  readonly laidSpace: Space;
  readonly segment: EnforcerSegment;
}

function isOnOneOf(
  segments: readonly LaidSegment[],
  { segment }: DeployedEnforcer,
): boolean {
  return segments.some((candidate) => isSameSegment(candidate, segment));
}

// Meets FR-70.
function garrisonChoicesOf(
  { board, deployedEnforcers }: GameState,
  playerId: string,
  laidSpace: Space,
): readonly GarrisonChoice[] {
  return findFinished(board, laidSpace)
    .features.filter(({ type }) => type === "bastion")
    .map(({ segments }) =>
      deployedEnforcers.filter(
        (enforcer) =>
          enforcer.playerId === playerId && isOnOneOf(segments, enforcer),
      ),
    )
    .filter(
      (judges) =>
        judges.length > 0 &&
        !judges.some(({ isGarrison }) => isGarrison === true),
    )
    .map((judges) => ({
      playerId,
      judgeSegments: judges.map(({ segment }) => segment),
    }));
}

// The choices are in the sequence the players are asked (FR-71, FR-72).
export function findGarrisonChoices(
  gameState: GameState,
  currentPlayerId: string,
  laidSpace: Space,
): readonly GarrisonChoice[] {
  const { players } = gameState;
  const currentIndex = players.findIndex(({ id }) => id === currentPlayerId);
  if (currentIndex === -1) {
    throw new Error("The current player isn't in the game.");
  }
  return [
    ...players.slice(currentIndex),
    ...players.slice(0, currentIndex),
  ].flatMap(({ id }) => garrisonChoicesOf(gameState, id, laidSpace));
}

export function leaveGarrison(
  gameState: GameState,
  { playerId, laidSpace, segment }: GarrisonLeaving,
): GameState | undefined {
  const canLeave = garrisonChoicesOf(gameState, playerId, laidSpace).some(
    ({ judgeSegments }) =>
      judgeSegments.some((judgeSegment) =>
        isSameSegment(judgeSegment, segment),
      ),
  );
  if (!canLeave) {
    return undefined;
  }
  return {
    ...gameState,
    deployedEnforcers: gameState.deployedEnforcers.map((enforcer) =>
      enforcer.playerId === playerId && isSameSegment(enforcer.segment, segment)
        ? { ...enforcer, isGarrison: true }
        : enforcer,
    ),
  };
}

function gateBastionSegments(
  board: Board,
  { space, index }: LaidSegment,
): readonly LaidSegment[] {
  const tile = tileAt(board, space);
  const endsAt = tile?.roadSegments[index]?.endsAt;
  if (tile === undefined || endsAt?.type !== "gate") {
    return [];
  }
  const bastionIndex = tile.bastionSegments.findIndex(
    ({ id }) => id === endsAt.bastionSegmentId,
  );
  return bastionIndex === -1
    ? []
    : [{ space, type: "bastion", index: bastionIndex }];
}

function touchedBastionSegments(
  board: Board,
  segment: LaidSegment,
): readonly LaidSegment[] {
  switch (segment.type) {
    case "bastion":
      return [];
    case "road":
      return gateBastionSegments(board, segment);
    case "wasteland":
      return borderedBastionSegments(board, segment);
  }
}

// A road touches each bastion it ends at, and a wasteland each one it borders. A bastion touches
// none, not even itself.
export function garrisonsTouchedBy(
  { board, deployedEnforcers }: GameState,
  feature: Feature,
): readonly DeployedEnforcer[] {
  const bastionSegments = feature.segments
    .flatMap((segment) => touchedBastionSegments(board, segment))
    .flatMap((segment) => featureOf(board, segment)?.segments ?? []);
  return deployedEnforcers.filter(
    (enforcer) =>
      enforcer.isGarrison === true && isOnOneOf(bastionSegments, enforcer),
  );
}
