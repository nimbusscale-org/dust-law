import type { Board, Space } from "./board.js";
import type { FeatureType } from "./feature.js";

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
}

export interface Player {
  readonly id: string;
  readonly enforcerSupply: number;
  readonly pointsTotal: number;
}

export interface GameState {
  readonly board: Board;
  readonly players: readonly Player[];
  readonly deployedEnforcers: readonly DeployedEnforcer[];
}
