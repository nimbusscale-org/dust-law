import { tileAt } from "./board.js";
import type { Space } from "./board.js";
import { countFeaturePoints, countOutpostPoints } from "./feature-points.js";
import { featureOf, isSameSegment } from "./feature.js";
import { findFinished } from "./finish.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { garrisonsTouchedBy } from "./garrison.js";
import { lastTurnNumber } from "./turn-number.js";

const POINTS_PER_GARRISON_BONUS = 2;

export interface Award {
  readonly playerId: string;
  readonly points: number;
}

export interface GarrisonBonus {
  readonly playerId: string;
  readonly garrisonSegment: EnforcerSegment;
  readonly points: number;
}

export interface PlayerCount {
  readonly playerId: string;
  readonly count: number;
}

export interface ScoredFeature {
  readonly type: EnforcerSegment["type"];
  readonly segments: readonly EnforcerSegment[];
  // What the whole feature is worth, before any split.
  readonly points: number;
  // Holds only the players who got at least 1 point from the feature itself. Garrison bonuses are
  // kept apart (FR-85).
  readonly awards: readonly Award[];
  readonly garrisonBonuses: readonly GarrisonBonus[];
  // Includes the ones garrisons cancelled.
  readonly hostileCount: number;
  readonly cancelledHostileCount: number;
  // One for each player with an enforcer on the feature, in turn order (FR-64, FR-65).
  readonly playerCounts: readonly PlayerCount[];
  // The turn it was scored on, from 1. Final scoring has the last turn's.
  readonly turnNumber: number;
}

export interface FeatureScoring {
  readonly gameState: GameState;
  readonly scoredFeature: ScoredFeature;
}

export interface LaidTileScoring {
  readonly gameState: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
}

interface ScorableFeature {
  readonly segments: readonly EnforcerSegment[];
  readonly hostileCount: number;
  readonly points: number;
  readonly touchedGarrisons: readonly DeployedEnforcer[];
}

function scorableFeatureOf(
  gameState: GameState,
  { space, type, index }: EnforcerSegment,
): ScorableFeature | undefined {
  const { board } = gameState;
  if (type === "outpost") {
    return tileAt(board, space)?.hasOutpost === true
      ? {
          segments: [{ space, type, index: 0 }],
          hostileCount: 0,
          points: countOutpostPoints(board, space),
          touchedGarrisons: [],
        }
      : undefined;
  }
  const feature = featureOf(board, { space, type, index });
  return (
    feature && {
      segments: feature.segments,
      hostileCount: feature.hostileCount,
      points: countFeaturePoints(board, feature),
      touchedGarrisons: garrisonsTouchedBy(gameState, feature),
    }
  );
}

function countOwnedBy(
  enforcers: readonly DeployedEnforcer[],
  { id }: Player,
): number {
  return enforcers.filter(({ playerId }) => playerId === id).length;
}

// Meets FR-78.
function countCancelledHostiles(
  { hostileCount, touchedGarrisons }: ScorableFeature,
  enforcersOnFeature: readonly DeployedEnforcer[],
): number {
  const cancellingGarrisons = touchedGarrisons.filter((garrison) =>
    enforcersOnFeature.some(({ playerId }) => playerId === garrison.playerId),
  );
  return Math.min(hostileCount, cancellingGarrisons.length);
}

// Meets FR-76.
function garrisonBonusesFor(
  type: EnforcerSegment["type"],
  { touchedGarrisons }: ScorableFeature,
): readonly GarrisonBonus[] {
  return type === "road"
    ? touchedGarrisons.map(({ playerId, segment }) => ({
        playerId,
        garrisonSegment: segment,
        points: POINTS_PER_GARRISON_BONUS,
      }))
    : [];
}

export function sumPointsOf(
  { id }: Pick<Player, "id">,
  pointsGiven: readonly (Award | GarrisonBonus)[],
): number {
  return pointsGiven
    .filter(({ playerId }) => playerId === id)
    .reduce((sum, { points }) => sum + points, 0);
}

// FR-64, FR-65.
function countPlayerSides(
  players: readonly Player[],
  enforcersOnFeature: readonly DeployedEnforcer[],
): readonly PlayerCount[] {
  return players
    .map((player) => ({
      playerId: player.id,
      count: countOwnedBy(enforcersOnFeature, player),
    }))
    .filter(({ count }) => count > 0);
}

function awardsFor(
  { points, hostileCount }: Pick<ScorableFeature, "points" | "hostileCount">,
  playerCounts: readonly PlayerCount[],
): readonly Award[] {
  const highestCount = Math.max(
    hostileCount,
    ...playerCounts.map(({ count }) => count),
  );
  // FR-66, FR-67, FR-68.
  const topPlayerSides = playerCounts.filter(
    ({ count }) => count === highestCount,
  );
  const topSideCount =
    topPlayerSides.length + (hostileCount === highestCount ? 1 : 0);
  const share = Math.floor(points / topSideCount);
  return share === 0
    ? []
    : topPlayerSides.map(({ playerId }) => ({ playerId, points: share }));
}

export function returnEnforcers(
  gameState: GameState,
  returnedEnforcers: readonly DeployedEnforcer[],
): GameState {
  return {
    ...gameState,
    players: gameState.players.map((player) => ({
      ...player,
      enforcerSupply:
        player.enforcerSupply + countOwnedBy(returnedEnforcers, player),
    })),
    deployedEnforcers: gameState.deployedEnforcers.filter(
      (enforcer) => !returnedEnforcers.includes(enforcer),
    ),
  };
}

function applyScoring(
  gameState: GameState,
  enforcersOnFeature: readonly DeployedEnforcer[],
  scoredFeature: ScoredFeature,
): GameState {
  const pointsGiven = [
    ...scoredFeature.awards,
    ...scoredFeature.garrisonBonuses,
  ];
  // FR-69, FR-75.
  const returnedEnforcers = enforcersOnFeature.filter(
    ({ isGarrison }) => isGarrison !== true,
  );
  const returnedGameState = returnEnforcers(gameState, returnedEnforcers);
  return {
    ...returnedGameState,
    players: returnedGameState.players.map((player) => ({
      ...player,
      pointsTotal: player.pointsTotal + sumPointsOf(player, pointsGiven),
    })),
    scoredFeatures: [...gameState.scoredFeatures, scoredFeature],
  };
}

// Doesn't check that the feature is finished, so a caller that needs a finished one has to check
// that itself.
export function scoreFeature(
  gameState: GameState,
  segment: EnforcerSegment,
): FeatureScoring {
  const { players, deployedEnforcers } = gameState;
  const feature = scorableFeatureOf(gameState, segment);
  if (feature === undefined) {
    throw new Error("The segment to score isn't on the board.");
  }
  const isOnFeature = (enforcer: DeployedEnforcer): boolean =>
    feature.segments.some((scored) => isSameSegment(scored, enforcer.segment));
  const enforcersOnFeature = deployedEnforcers.filter(isOnFeature);
  const cancelledHostileCount = countCancelledHostiles(
    feature,
    enforcersOnFeature,
  );
  const playerCounts = countPlayerSides(players, enforcersOnFeature);
  const awards = awardsFor(
    {
      points: feature.points,
      hostileCount: feature.hostileCount - cancelledHostileCount,
    },
    playerCounts,
  );
  const scoredFeature: ScoredFeature = {
    type: segment.type,
    segments: feature.segments,
    points: feature.points,
    awards,
    garrisonBonuses: garrisonBonusesFor(segment.type, feature),
    hostileCount: feature.hostileCount,
    cancelledHostileCount,
    playerCounts,
    turnNumber: lastTurnNumber(gameState),
  };
  return {
    gameState: applyScoring(gameState, enforcersOnFeature, scoredFeature),
    scoredFeature,
  };
}

// Meets FR-59. It never scores a wasteland (FR-60).
export function scoreLaidTile(
  gameState: GameState,
  laidSpace: Space,
): LaidTileScoring {
  const { features, outposts } = findFinished(gameState.board, laidSpace);
  const oneSegmentPerFeature: readonly EnforcerSegment[] = [
    ...features.flatMap(({ segments }) => segments.slice(0, 1)),
    ...outposts.map((space) => ({ space, type: "outpost" as const, index: 0 })),
  ];
  let scoredGameState = gameState;
  const scoredFeatures: ScoredFeature[] = [];
  for (const segment of oneSegmentPerFeature) {
    const scoring = scoreFeature(scoredGameState, segment);
    scoredGameState = scoring.gameState;
    scoredFeatures.push(scoring.scoredFeature);
  }
  return { gameState: scoredGameState, scoredFeatures };
}
