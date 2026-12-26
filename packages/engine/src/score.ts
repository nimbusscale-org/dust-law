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
import {
  countRoadsScoredEarlier,
  garrisonsTouchedBy,
  outpostSegmentAt,
} from "./garrison.js";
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
  // How many hostiles on the feature the player's own garrisons cancelled for them (FR-121-6).
  readonly cancelledHostileCount: number;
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
  // One for each player with an enforcer on the feature, in turn order (FR-64, FR-121-7).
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
          segments: [outpostSegmentAt(space)],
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

function toGarrisonBonus({
  playerId,
  segment,
}: DeployedEnforcer): GarrisonBonus {
  return {
    playerId,
    garrisonSegment: segment,
    points: POINTS_PER_GARRISON_BONUS,
  };
}

function garrisonBonusesFor(
  gameState: GameState,
  type: EnforcerSegment["type"],
  { segments, touchedGarrisons }: ScorableFeature,
  enforcersOnFeature: readonly DeployedEnforcer[],
): readonly GarrisonBonus[] {
  if (type === "road") {
    // FR-121-4.
    return touchedGarrisons.map(toGarrisonBonus);
  }
  // FR-121-5. A garrison is left just before its bastion or outpost is scored (FR-70, FR-121-1), so
  // each one on the feature is new.
  const newGarrisons = enforcersOnFeature.filter(
    ({ isGarrison }) => isGarrison === true,
  );
  const roadCount = countRoadsScoredEarlier(gameState, segments);
  return newGarrisons.flatMap((garrison) =>
    Array.from({ length: roadCount }, () => toGarrisonBonus(garrison)),
  );
}

export function sumPointsOf(
  { id }: Pick<Player, "id">,
  pointsGiven: readonly (Award | GarrisonBonus)[],
): number {
  return pointsGiven
    .filter(({ playerId }) => playerId === id)
    .reduce((sum, { points }) => sum + points, 0);
}

// FR-64, FR-121-6, FR-121-7.
function countPlayerSides(
  players: readonly Player[],
  { hostileCount, touchedGarrisons }: ScorableFeature,
  enforcersOnFeature: readonly DeployedEnforcer[],
): readonly PlayerCount[] {
  return players
    .map((player) => ({
      playerId: player.id,
      count: countOwnedBy(enforcersOnFeature, player),
      cancelledHostileCount: Math.min(
        hostileCount,
        countOwnedBy(touchedGarrisons, player),
      ),
    }))
    .filter(({ count }) => count > 0);
}

// The hostile side's count against the player (FR-121-7).
export function countHostilesFaced(
  { hostileCount }: Pick<ScoredFeature, "hostileCount">,
  { cancelledHostileCount }: PlayerCount,
): number {
  return hostileCount - cancelledHostileCount;
}

function awardsFor(
  feature: Pick<ScorableFeature, "points" | "hostileCount">,
  playerCounts: readonly PlayerCount[],
): readonly Award[] {
  // FR-121-8.
  const playersLeftIn = playerCounts.filter(
    (playerCount) =>
      countHostilesFaced(feature, playerCount) <= playerCount.count,
  );
  const highestCount = Math.max(...playersLeftIn.map(({ count }) => count));
  const topPlayers = playersLeftIn.filter(
    ({ count }) => count === highestCount,
  );
  // FR-121-9.
  return topPlayers
    .map((playerCount) => {
      const isHostileSideTied =
        countHostilesFaced(feature, playerCount) === playerCount.count;
      const divisor = topPlayers.length + (isHostileSideTied ? 1 : 0);
      return {
        playerId: playerCount.playerId,
        points: Math.floor(feature.points / divisor),
      };
    })
    .filter(({ points }) => points > 0);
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
  const playerCounts = countPlayerSides(players, feature, enforcersOnFeature);
  const scoredFeature: ScoredFeature = {
    type: segment.type,
    segments: feature.segments,
    points: feature.points,
    awards: awardsFor(feature, playerCounts),
    garrisonBonuses: garrisonBonusesFor(
      gameState,
      segment.type,
      feature,
      enforcersOnFeature,
    ),
    hostileCount: feature.hostileCount,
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
    ...outposts.map(outpostSegmentAt),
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
