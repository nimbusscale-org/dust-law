import { spaceKey, tileAt } from "./board.js";
import type { Space } from "./board.js";
import { featureOf, isSameSegment, segmentsOnTile } from "./feature.js";
import type { LaidSegment } from "./feature.js";
import type { EnforcerSegment, GameState, Player } from "./game-state.js";

export interface Deployment {
  readonly playerId: string;
  readonly laidSpace: Space;
  readonly segment: EnforcerSegment;
}

export interface DeployState extends Pick<
  GameState,
  "board" | "deployedEnforcers"
> {
  // Without the hands, so a caller that may not see every hand can still pass the players.
  readonly players: readonly Pick<Player, "id" | "enforcerSupply">[];
}

function hasEnforcerOnTile(
  { deployedEnforcers }: DeployState,
  space: Space,
): boolean {
  return deployedEnforcers.some(
    ({ segment }) => spaceKey(segment.space) === spaceKey(space),
  );
}

function hasEnforcerOnFeature(
  { board, deployedEnforcers }: DeployState,
  laidSegment: LaidSegment,
): boolean {
  const featureSegments = featureOf(board, laidSegment)?.segments ?? [];
  return deployedEnforcers.some((enforcer) =>
    featureSegments.some((segment) => isSameSegment(segment, enforcer.segment)),
  );
}

export function findDeployableSegments(
  gameState: DeployState,
  playerId: string,
  laidSpace: Space,
): readonly EnforcerSegment[] {
  const player = gameState.players.find(({ id }) => id === playerId);
  // FR-54.
  if (player === undefined || player.enforcerSupply === 0) {
    return [];
  }
  const laidTile = tileAt(gameState.board, laidSpace);
  // FR-52.
  if (laidTile === undefined || hasEnforcerOnTile(gameState, laidSpace)) {
    return [];
  }
  if (laidTile.hasOutpost) {
    return [{ space: laidSpace, type: "outpost", index: 0 }];
  }
  // FR-53.
  return segmentsOnTile(laidTile, laidSpace).filter(
    (segment) => !hasEnforcerOnFeature(gameState, segment),
  );
}

export function deployEnforcer(
  gameState: GameState,
  { playerId, laidSpace, segment }: Deployment,
): GameState | undefined {
  const canDeploy = findDeployableSegments(gameState, playerId, laidSpace).some(
    (deployable) => isSameSegment(deployable, segment),
  );
  if (!canDeploy) {
    return undefined;
  }
  return {
    ...gameState,
    players: gameState.players.map((player) =>
      player.id === playerId
        ? { ...player, enforcerSupply: player.enforcerSupply - 1 }
        : player,
    ),
    deployedEnforcers: [...gameState.deployedEnforcers, { playerId, segment }],
  };
}
