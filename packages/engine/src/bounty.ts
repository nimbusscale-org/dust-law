import { countTiles } from "./feature.js";
import type { GameState, Player } from "./game-state.js";
import { sumPointsOf } from "./score.js";
import type { Award, ScoredFeature } from "./score.js";
import { lastTurnNumber } from "./turn-number.js";

// Meets FR-80.
export const BOUNTIES = [
  { name: "Big Walls", points: 6 },
  { name: "Long Haul", points: 5 },
  { name: "Clean Sweep", points: 5 },
  { name: "Clear the Road", points: 4 },
  { name: "Frontier", points: 5 },
  { name: "Full Patrol", points: 6 },
  { name: "Lockdown", points: 5 },
  { name: "All Hands", points: 4 },
] as const;

export type BountyName = (typeof BOUNTIES)[number]["name"];

export interface BountyClaim {
  readonly bountyName: BountyName;
  // One for each player who met the bounty, even when their share is 0 points.
  readonly awards: readonly Award[];
  // The turn it was claimed on, from 1.
  readonly turnNumber: number;
}

export interface BountyStep {
  readonly gameState: GameState;
  readonly claims: readonly BountyClaim[];
}

function hasSixTiles(feature: ScoredFeature): boolean {
  return countTiles(feature) >= 6;
}

// A cancelled raider camp counts too (FR-86).
function holdsHostile({ hostileCount }: ScoredFeature): boolean {
  return hostileCount > 0;
}

function countGarrisonsOf(
  { deployedEnforcers }: GameState,
  { id }: Player,
): number {
  return deployedEnforcers.filter(
    ({ playerId, isGarrison }) => playerId === id && isGarrison === true,
  ).length;
}

// Meets FR-80.
function meetsBounty(
  bountyName: BountyName,
  gameState: GameState,
  player: Player,
): boolean {
  // FR-84, FR-85.
  const featuresWithPoints = gameState.scoredFeatures.filter(({ awards }) =>
    awards.some(({ playerId }) => playerId === player.id),
  );
  const ofType = (type: ScoredFeature["type"]): readonly ScoredFeature[] =>
    featuresWithPoints.filter((feature) => feature.type === type);
  switch (bountyName) {
    case "Big Walls":
      return ofType("bastion").some(hasSixTiles);
    case "Long Haul":
      return ofType("road").some(hasSixTiles);
    case "Clean Sweep":
      return ofType("bastion").some(holdsHostile);
    case "Clear the Road":
      return ofType("road").some(holdsHostile);
    case "Frontier":
      return ofType("outpost").length >= 2;
    case "Full Patrol":
      return (["bastion", "road", "outpost"] as const).every(
        (type) => ofType(type).length > 0,
      );
    case "Lockdown":
      return countGarrisonsOf(gameState, player) >= 2;
    case "All Hands":
      return player.enforcerSupply === 0;
  }
}

function claimsFor(
  { name, points }: (typeof BOUNTIES)[number],
  gameState: GameState,
  currentPlayerId: string,
): readonly BountyClaim[] {
  // FR-79.
  const checkedPlayers = gameState.players.filter(
    ({ id }) => name !== "All Hands" || id === currentPlayerId,
  );
  const claimants = checkedPlayers.filter((player) =>
    meetsBounty(name, gameState, player),
  );
  if (claimants.length === 0) {
    return [];
  }
  // FR-81, FR-82.
  const share = Math.floor(points / claimants.length);
  const awards = claimants.map(({ id }) => ({ playerId: id, points: share }));
  return [{ bountyName: name, awards, turnNumber: lastTurnNumber(gameState) }];
}

export function checkBounties(
  gameState: GameState,
  currentPlayerId: string,
): BountyStep {
  const { players, bountiesInPlay, bountyClaims } = gameState;
  const claims = BOUNTIES.filter(({ name }) =>
    bountiesInPlay.includes(name),
  ).flatMap((bounty) => claimsFor(bounty, gameState, currentPlayerId));
  const awards = claims.flatMap((claim) => claim.awards);
  return {
    gameState: {
      ...gameState,
      players: players.map((player) => ({
        ...player,
        pointsTotal: player.pointsTotal + sumPointsOf(player, awards),
      })),
      // FR-83.
      bountiesInPlay: bountiesInPlay.filter(
        (name) => !claims.some(({ bountyName }) => bountyName === name),
      ),
      bountyClaims: [...bountyClaims, ...claims],
    },
    claims,
  };
}
