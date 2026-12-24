import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { scoreFeature } from "./score.js";
import type { ScoredFeature } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

const red: Player = { id: "red", enforcerSupply: 4, pointsTotal: 12 };
const blue: Player = { id: "blue", enforcerSupply: 3, pointsTotal: 5 };
const green: Player = { id: "green", enforcerSupply: 0, pointsTotal: 0 };

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function boardWith(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const [x, y] = at;
    const shapeTile = tileOfShape(shapeId);
    const tile =
      hostileSegment === undefined
        ? shapeTile
        : { ...shapeTile, hostileSegment };
    if (board !== emptyBoard && !canLayTile(board, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    board = layTile(board, { x, y }, tile, rotation);
  }
  return board;
}

function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[] = [],
): GameState {
  return {
    board: boardWith(laidShapes),
    players: [red, blue, green],
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
  };
}

function enforcer(
  playerId: string,
  type: EnforcerSegment["type"],
  [x, y]: readonly [x: number, y: number],
  index = 0,
): DeployedEnforcer {
  return { playerId, segment: { space: { x, y }, type, index } };
}

// The segments and the awards become sorted text, since their order isn't part of the result. A
// segment is written "x,y #index".
function summaryOf({ type, segments, points, awards }: ScoredFeature): {
  readonly type: string;
  readonly segments: readonly string[];
  readonly points: number;
  readonly awards: readonly string[];
} {
  return {
    type,
    segments: segments
      .map(
        ({ space, index }) =>
          `${String(space.x)},${String(space.y)} #${String(index)}`,
      )
      .sort(),
    points,
    awards: awards
      .map((award) => `${award.playerId} ${String(award.points)}`)
      .sort(),
  };
}

function pointsTotals({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, pointsTotal }) => [id, pointsTotal]),
  );
}

function enforcerSupplies({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, enforcerSupply }) => [id, enforcerSupply]),
  );
}

interface RoadSides {
  // The owner of each enforcer on the road.
  readonly owners: readonly string[];
  readonly hostiles: number;
}

const ROAD_LENGTH = 7;

// A road down 7 tiles, worth 7 points. The enforcers are on its first tiles, and the hostiles on
// its last ones.
function roadGame({ owners, hostiles }: RoadSides): GameState {
  return gameWith(
    Array.from({ length: ROAD_LENGTH }, (unused, y) => ({
      shapeId: "road-straight",
      at: [0, y] as const,
      ...(y >= ROAD_LENGTH - hostiles
        ? { hostileSegment: { type: "road" as const, index: 0 } }
        : {}),
    })),
    owners.map((playerId, y) => enforcer(playerId, "road", [0, y])),
  );
}

function scoreRoad(sides: RoadSides): {
  readonly gameState: GameState;
  readonly points: number;
  readonly awards: readonly string[];
} {
  // It starts from the middle tile, so the enforcers and hostiles on the tiles both ways have to
  // count.
  const { gameState, scoredFeature } = scoreFeature(roadGame(sides), {
    space: { x: 0, y: 3 },
    type: "road",
    index: 0,
  });
  const { points, awards } = summaryOf(scoredFeature);
  return { gameState, points, awards };
}

describe("a feature one player controls", () => {
  it.each([
    { owners: ["red"], hostiles: 0, winner: "red" },
    { owners: ["red", "red", "blue"], hostiles: 0, winner: "red" },
    { owners: ["red", "blue", "blue"], hostiles: 0, winner: "blue" },
    { owners: ["red", "red", "blue", "green"], hostiles: 0, winner: "red" },
    { owners: ["red", "red"], hostiles: 1, winner: "red" },
    { owners: ["blue", "red", "blue"], hostiles: 1, winner: "blue" },
  ])(
    "gives $winner every point with enforcers of $owners and $hostiles hostiles",
    ({ owners, hostiles, winner }) => {
      const { gameState, points, awards } = scoreRoad({ owners, hostiles });

      // FR-65, FR-66.
      expect(points).toBe(7);
      expect(awards).toEqual([`${winner} 7`]);
      expect(pointsTotals(gameState)).toEqual({
        red: winner === "red" ? 19 : 12,
        blue: winner === "blue" ? 12 : 5,
        green: 0,
      });
    },
  );
});

describe("a feature the hostile side controls", () => {
  it.each([
    { owners: ["red"], hostiles: 2 },
    { owners: ["red", "blue"], hostiles: 2 },
    { owners: ["red", "red", "blue"], hostiles: 3 },
  ])(
    "gives no one points with enforcers of $owners and $hostiles hostiles",
    ({ owners, hostiles }) => {
      const { gameState, points, awards } = scoreRoad({ owners, hostiles });

      // FR-65, FR-67.
      expect(points).toBe(7);
      expect(awards).toEqual([]);
      expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    },
  );
});

describe("a feature with no enforcers", () => {
  it.each([{ hostiles: 0 }, { hostiles: 1 }])(
    "gives no one points with $hostiles hostiles",
    ({ hostiles }) => {
      const { gameState, points, awards } = scoreRoad({ owners: [], hostiles });

      // FR-64.
      expect(points).toBe(7);
      expect(awards).toEqual([]);
      expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    },
  );
});

describe("a tie for a feature", () => {
  it.each<{
    owners: string[];
    hostiles: number;
    shares: Record<string, number>;
  }>([
    {
      owners: ["red", "blue"],
      hostiles: 0,
      shares: { red: 3, blue: 3 },
    },
    {
      owners: ["red", "blue", "green"],
      hostiles: 0,
      shares: { red: 2, blue: 2, green: 2 },
    },
    {
      owners: ["red", "red", "blue", "blue", "green"],
      hostiles: 0,
      shares: { red: 3, blue: 3 },
    },
    { owners: ["red"], hostiles: 1, shares: { red: 3 } },
    // The hostile side is one side, however many hostiles it has.
    { owners: ["red", "red"], hostiles: 2, shares: { red: 3 } },
    { owners: ["red", "red", "blue"], hostiles: 2, shares: { red: 3 } },
    {
      owners: ["red", "blue"],
      hostiles: 1,
      shares: { red: 2, blue: 2 },
    },
    {
      owners: ["red", "red", "blue", "blue"],
      hostiles: 1,
      shares: { red: 3, blue: 3 },
    },
  ])(
    "splits 7 points with enforcers of $owners and $hostiles hostiles",
    ({ owners, hostiles, shares }) => {
      const { gameState, points, awards } = scoreRoad({ owners, hostiles });
      const {
        red: redShare = 0,
        blue: blueShare = 0,
        green: greenShare = 0,
      } = shares;

      // FR-65, FR-68.
      expect(points).toBe(7);
      expect(awards).toEqual(
        Object.entries(shares)
          .map(([playerId, share]) => `${playerId} ${String(share)}`)
          .sort(),
      );
      expect(pointsTotals(gameState)).toEqual({
        red: 12 + redShare,
        blue: 5 + blueShare,
        green: greenShare,
      });
    },
  );
});

describe("the enforcers on a scored feature", () => {
  it.each([
    { result: "a player wins", hostiles: 0 },
    { result: "the hostile side ties", hostiles: 2 },
    { result: "the hostile side wins", hostiles: 3 },
  ])("all go back to their owners when $result", ({ hostiles }) => {
    const { gameState } = scoreRoad({
      owners: ["red", "blue", "red", "green"],
      hostiles,
    });

    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 6, blue: 4, green: 1 });
    expect(gameState.deployedEnforcers).toEqual([]);
  });
});
