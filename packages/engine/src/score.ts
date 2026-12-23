import { tileAt } from "./board.js";
import type { Board, Space } from "./board.js";
import { countFeaturePoints, countOutpostPoints } from "./feature-points.js";
import { featureOf, isSameSegment } from "./feature.js";
import { findFinished } from "./finish.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";

export interface Award {
  readonly playerId: string;
  readonly points: number;
}

export interface ScoredFeature {
  readonly type: EnforcerSegment["type"];
  readonly segments: readonly EnforcerSegment[];
  // What the whole feature is worth, before any split.
  readonly points: number;
  // Holds only the players who got at least 1 point.
  readonly awards: readonly Award[];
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
}

function scorableFeatureOf(
  board: Board,
  { space, type, index }: EnforcerSegment,
): ScorableFeature | undefined {
  if (type === "outpost") {
    return tileAt(board, space)?.hasOutpost === true
      ? {
          segments: [{ space, type, index: 0 }],
          hostileCount: 0,
          points: countOutpostPoints(board, space),
        }
      : undefined;
  }
  const feature = featureOf(board, { space, type, index });
  return (
    feature && {
      segments: feature.segments,
      hostileCount: feature.hostileCount,
      points: countFeaturePoints(board, feature),
    }
  );
}

function countOwnedBy(
  enforcers: readonly DeployedEnforcer[],
  { id }: Player,
): number {
  return enforcers.filter(({ playerId }) => playerId === id).length;
}

function awardsFor(
  { hostileCount, points }: ScorableFeature,
  players: readonly Player[],
  enforcersOnFeature: readonly DeployedEnforcer[],
): readonly Award[] {
  // FR-64, FR-65.
  const playerSides = players
    .map((player) => ({
      playerId: player.id,
      count: countOwnedBy(enforcersOnFeature, player),
    }))
    .filter(({ count }) => count > 0);
  const highestCount = Math.max(
    hostileCount,
    ...playerSides.map(({ count }) => count),
  );
  // FR-66, FR-67, FR-68.
  const topPlayerSides = playerSides.filter(
    ({ count }) => count === highestCount,
  );
  const topSideCount =
    topPlayerSides.length + (hostileCount === highestCount ? 1 : 0);
  const share = Math.floor(points / topSideCount);
  return share === 0
    ? []
    : topPlayerSides.map(({ playerId }) => ({ playerId, points: share }));
}

// Doesn't check that the feature is finished, so a caller that needs a finished one has to check
// that itself.
export function scoreFeature(
  gameState: GameState,
  segment: EnforcerSegment,
): FeatureScoring {
  const { board, players, deployedEnforcers } = gameState;
  const feature = scorableFeatureOf(board, segment);
  if (feature === undefined) {
    throw new Error("The segment to score isn't on the board.");
  }
  const isOnFeature = (enforcer: DeployedEnforcer): boolean =>
    feature.segments.some((scored) => isSameSegment(scored, enforcer.segment));
  const enforcersOnFeature = deployedEnforcers.filter(isOnFeature);
  const awards = awardsFor(feature, players, enforcersOnFeature);
  return {
    gameState: {
      ...gameState,
      players: players.map((player) => ({
        ...player,
        pointsTotal:
          player.pointsTotal +
          (awards.find(({ playerId }) => playerId === player.id)?.points ?? 0),
        // FR-69.
        enforcerSupply:
          player.enforcerSupply + countOwnedBy(enforcersOnFeature, player),
      })),
      deployedEnforcers: deployedEnforcers.filter(
        (enforcer) => !isOnFeature(enforcer),
      ),
    },
    scoredFeature: {
      type: segment.type,
      segments: feature.segments,
      points: feature.points,
      awards,
    },
  };
}

// Meets FR-59. It never scores a wasteland (FR-60).
export function scoreLaidTile(
  gameState: GameState,
  laidSpace: Space,
): LaidTileScoring {
  const { features, outposts } = findFinished(gameState.board, laidSpace);
  const segmentsToScore: readonly EnforcerSegment[] = [
    // One segment of each feature, since scoring any segment scores the whole feature.
    ...features.flatMap(({ segments }) => segments.slice(0, 1)),
    ...outposts.map((space) => ({ space, type: "outpost" as const, index: 0 })),
  ];
  let scoredGameState = gameState;
  const scoredFeatures: ScoredFeature[] = [];
  for (const segment of segmentsToScore) {
    const scoring = scoreFeature(scoredGameState, segment);
    scoredGameState = scoring.gameState;
    scoredFeatures.push(scoring.scoredFeature);
  }
  return { gameState: scoredGameState, scoredFeatures };
}
