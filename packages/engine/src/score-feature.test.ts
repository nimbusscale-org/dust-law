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

describe("each type of feature", () => {
  it("scores a bastion, with every segment it has", () => {
    // The three corners join the two bastion segments of twin-corner around its northeast.
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "corner", at: [0, -1], rotation: 90 },
          { shapeId: "corner", at: [1, -1], rotation: 180 },
          { shapeId: "corner", at: [1, 0], rotation: 270 },
          { shapeId: "twin-corner", at: [0, 0] },
        ],
        [enforcer("blue", "bastion", [0, 0], 1)],
      ),
      { space: { x: 0, y: -1 }, type: "bastion", index: 0 },
    );

    // FR-66.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "bastion",
      segments: ["0,-1 #0", "0,0 #0", "0,0 #1", "1,-1 #0", "1,0 #0"],
      points: 8,
      awards: ["blue 8"],
    });
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 13, green: 0 });
    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 4, blue: 4, green: 0 });
    expect(gameState.deployedEnforcers).toEqual([]);
  });

  it("scores an outpost apart from the road that ends at it", () => {
    const onRoad = enforcer("blue", "road", [1, 0]);
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "outpost", at: [0, 0] },
          {
            shapeId: "road-straight",
            at: [1, 0],
            rotation: 90,
            hostileSegment: { type: "road", index: 0 },
          },
          { shapeId: "wall", at: [0, -1] },
          { shapeId: "open", at: [0, 1] },
          { shapeId: "open", at: [-1, 0] },
          { shapeId: "open", at: [1, -1] },
          { shapeId: "open", at: [1, 1] },
          { shapeId: "open", at: [-1, 1] },
          { shapeId: "open", at: [-1, -1] },
        ],
        [enforcer("red", "outpost", [0, 0]), onRoad],
      ),
      { space: { x: 0, y: 0 }, type: "outpost", index: 0 },
    );

    // FR-65, FR-66.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "outpost",
      segments: ["0,0 #0"],
      points: 8,
      awards: ["red 8"],
    });
    expect(pointsTotals(gameState)).toEqual({ red: 20, blue: 5, green: 0 });
    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 5, blue: 3, green: 0 });
    expect(gameState.deployedEnforcers).toEqual([onRoad]);
  });

  it("scores a wasteland, with its hostile as a side", () => {
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "wall", at: [0, 0] },
          { shapeId: "wall", at: [0, -1], rotation: 180 },
          {
            shapeId: "open",
            at: [0, 1],
            hostileSegment: { type: "wasteland", index: 0 },
          },
        ],
        [enforcer("green", "wasteland", [0, 0])],
      ),
      { space: { x: 0, y: 1 }, type: "wasteland", index: 0 },
    );

    // FR-65, FR-68.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "wasteland",
      segments: ["0,0 #0", "0,1 #0"],
      points: 3,
      awards: ["green 1"],
    });
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 1 });
    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 4, blue: 3, green: 1 });
    expect(gameState.deployedEnforcers).toEqual([]);
  });
});

describe("a tie for a feature worth 1 point", () => {
  it("lists no award when a share rounds down to 0", () => {
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "outpost", at: [0, 0] },
          {
            shapeId: "road-straight",
            at: [0, 1],
            hostileSegment: { type: "road", index: 0 },
          },
          { shapeId: "outpost", at: [0, 2] },
        ],
        [enforcer("red", "road", [0, 1])],
      ),
      { space: { x: 0, y: 1 }, type: "road", index: 0 },
    );

    // FR-68.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "road",
      segments: ["0,1 #0"],
      points: 1,
      awards: [],
    });
    expect(pointsTotals(gameState)).toEqual({ red: 12, blue: 5, green: 0 });
    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 5, blue: 3, green: 0 });
    expect(gameState.deployedEnforcers).toEqual([]);
  });
});

describe("the enforcers on other features", () => {
  it("stay where they are", () => {
    // The two roads are side by side, with a wasteland between them.
    const others = [
      enforcer("red", "road", [1, 0]),
      enforcer("blue", "wasteland", [0, 1], 0),
      enforcer("green", "wasteland", [0, 2], 1),
    ];
    const { gameState } = scoreFeature(
      gameWith(
        [
          { shapeId: "road-straight", at: [0, 0] },
          { shapeId: "road-straight", at: [0, 1] },
          { shapeId: "road-straight", at: [0, 2] },
          { shapeId: "road-straight", at: [1, 0] },
        ],
        [enforcer("red", "road", [0, 0]), ...others],
      ),
      { space: { x: 0, y: 2 }, type: "road", index: 0 },
    );

    // FR-69.
    expect(enforcerSupplies(gameState)).toEqual({ red: 5, blue: 3, green: 0 });
    expect(gameState.deployedEnforcers).toHaveLength(others.length);
    expect(gameState.deployedEnforcers).toEqual(expect.arrayContaining(others));
  });
});
