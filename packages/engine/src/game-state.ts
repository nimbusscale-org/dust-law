import type { Board, Space } from "./board.js";
import type { BountyClaim, BountyName } from "./bounty.js";
import type { FeatureType } from "./feature.js";
import type { GarrisonChoice } from "./garrison.js";
import type { ScoredFeature } from "./score.js";
import type { Tile } from "./tile.js";

export interface EnforcerSegment {
  readonly space: Space;
  readonly type: FeatureType | "outpost";
  // The segment's place, from 0, in the laid tile's list of segments of that type. Always 0 for an
  // outpost.
  readonly index: number;
}

export interface DeployedEnforcer {
  readonly playerId: string;
  readonly segment: EnforcerSegment;
  // True on a garrison, and left out on any other enforcer.
  readonly isGarrison?: boolean;
}

export interface Player {
  readonly id: string;
  readonly enforcerSupply: number;
  readonly pointsTotal: number;
  // Each tile is in its reference orientation (FR-37). A drawn tile goes at the end.
  readonly hand: readonly Tile[];
}

export interface Discard {
  readonly playerId: string;
  readonly tile: Tile;
}

// What the game waits for.
export type GameStep =
  | { readonly name: "lay" }
  // Takes the place of the lay step when the current player's hand is stuck (FR-47).
  | { readonly name: "discard" }
  | { readonly name: "deploy"; readonly laidSpace: Space }
  | {
      readonly name: "garrison";
      readonly laidSpace: Space;
      // The ones still to be made. The first one is being asked.
      readonly choices: readonly GarrisonChoice[];
    }
  | { readonly name: "ended"; readonly winnerIds: readonly string[] };

export interface GameState {
  readonly board: Board;
  // In turn order.
  readonly players: readonly Player[];
  readonly deployedEnforcers: readonly DeployedEnforcer[];
  // Each one since the game started, in the sequence they were scored.
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly bountiesInPlay: readonly BountyName[];
  // Each one since the game started, in the sequence they were made.
  readonly bountyClaims: readonly BountyClaim[];
  readonly tileSupply: number;
  // Once the game has ended, the player who took the last turn.
  readonly currentPlayerId: string;
  // Each one since the game started, in sequence.
  readonly discards: readonly Discard[];
  readonly step: GameStep;
}
