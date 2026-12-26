import { adjacentSpaces, tileAt } from "./board.js";
import type { Board, Space } from "./board.js";
import { borderedBastionSegments } from "./feature-points.js";
import { featureOf, isSameSegment, segmentEdges } from "./feature.js";
import type { Feature, LaidSegment } from "./feature.js";
import { findFinished } from "./finish.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
} from "./game-state.js";
import { lastTurnNumber } from "./turn-number.js";

// One player's choice about one bastion or outpost.
export interface GarrisonChoice {
  readonly playerId: string;
  readonly enforcerSegments: readonly EnforcerSegment[];
}

export interface GarrisonLeaving {
  readonly playerId: string;
  readonly laidSpace: Space;
  readonly segment: EnforcerSegment;
}

function isOnOneOf(
  segments: readonly EnforcerSegment[],
  { segment }: DeployedEnforcer,
): boolean {
  return segments.some((candidate) => isSameSegment(candidate, segment));
}

export function outpostSegmentAt(space: Space): EnforcerSegment {
  return { space, type: "outpost", index: 0 };
}

// Meets FR-70 and FR-121-1.
function garrisonChoicesOf(
  { board, deployedEnforcers }: GameState,
  playerId: string,
  laidSpace: Space,
): readonly GarrisonChoice[] {
  const { features, outposts } = findFinished(board, laidSpace);
  return [
    ...features
      .filter(({ type }) => type === "bastion")
      .map(({ segments }) => segments),
    ...outposts.map((space) => [outpostSegmentAt(space)]),
  ]
    .map((segments) =>
      deployedEnforcers.filter(
        (enforcer) =>
          enforcer.playerId === playerId && isOnOneOf(segments, enforcer),
      ),
    )
    .filter(
      (enforcers) =>
        enforcers.length > 0 &&
        !enforcers.some(({ isGarrison }) => isGarrison === true),
    )
    .map((enforcers) => ({
      playerId,
      enforcerSegments: enforcers.map(({ segment }) => segment),
    }));
}

// The choices are in the sequence the players are asked (FR-71, FR-121-2).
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
    ({ enforcerSegments }) =>
      enforcerSegments.some((enforcerSegment) =>
        isSameSegment(enforcerSegment, segment),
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

function facedOutpostSegments(
  board: Board,
  laidSegment: LaidSegment,
): readonly EnforcerSegment[] {
  const tile = tileAt(board, laidSegment.space);
  const edges = tile === undefined ? [] : segmentEdges(tile, laidSegment);
  return adjacentSpaces(laidSegment.space)
    .filter(
      ({ space, edge }) =>
        edges.includes(edge) && tileAt(board, space)?.hasOutpost === true,
    )
    .map(({ space }) => outpostSegmentAt(space));
}

// A road touches each bastion and outpost it ends at, and a wasteland each one it borders. A bastion
// or an outpost touches none, not even itself.
function touchedSegments(
  board: Board,
  { space, type, index }: EnforcerSegment,
): readonly EnforcerSegment[] {
  switch (type) {
    case "bastion":
    case "outpost":
      return [];
    case "road":
      return [
        ...gateBastionSegments(board, { space, type, index }),
        ...facedOutpostSegments(board, { space, type, index }),
      ];
    case "wasteland":
      return [
        ...borderedBastionSegments(board, { space, type, index }),
        ...facedOutpostSegments(board, { space, type, index }),
      ];
  }
}

function wholeFeatureSegments(
  board: Board,
  { space, type, index }: EnforcerSegment,
): readonly EnforcerSegment[] {
  return type === "outpost"
    ? [{ space, type, index }]
    : (featureOf(board, { space, type, index })?.segments ?? []);
}

export function garrisonsTouchedBy(
  { board, deployedEnforcers }: GameState,
  feature: Feature,
): readonly DeployedEnforcer[] {
  const garrisonableSegments = feature.segments
    .flatMap((segment) => touchedSegments(board, segment))
    .flatMap((segment) => wholeFeatureSegments(board, segment));
  return deployedEnforcers.filter(
    (enforcer) =>
      enforcer.isGarrison === true && isOnOneOf(garrisonableSegments, enforcer),
  );
}

// The roads that end at the bastion or outpost with the given segments. A road scored in the last
// turn is left out, because its own scoring pays the garrison (FR-121-4).
export function countRoadsScoredEarlier(
  gameState: GameState,
  segments: readonly EnforcerSegment[],
): number {
  const { board, scoredFeatures } = gameState;
  return scoredFeatures.filter(
    (scored) =>
      scored.type === "road" &&
      scored.turnNumber < lastTurnNumber(gameState) &&
      scored.segments
        .flatMap((roadSegment) => touchedSegments(board, roadSegment))
        .some((touched) =>
          segments.some((segment) => isSameSegment(segment, touched)),
        ),
  ).length;
}
