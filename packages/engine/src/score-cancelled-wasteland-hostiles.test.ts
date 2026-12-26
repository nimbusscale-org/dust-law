import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { scoreFeature } from "./score.js";
import type { ScoredFeature } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import { blue, green, red } from "./test-players.test-helper.js";
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(board: Board, laidShapes: readonly LaidShape[]): Board {
  let grown = board;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const [x, y] = at;
    const shapeTile = tileOfShape(shapeId);
    const tile =
      hostileSegment === undefined
        ? shapeTile
        : { ...shapeTile, hostileSegment };
    if (grown !== emptyBoard && !canLayTile(grown, { x, y }, tile, rotation)) {
      throw new Error(
        `${shapeId} can't be laid at ${String(x)}, ${String(y)}.`,
      );
    }
    grown = layTile(grown, { x, y }, tile, rotation);
  }
  return grown;
}

function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[] = [],
): GameState {
  return {
    board: layShapes(emptyBoard, laidShapes),
    players: [red, blue, green],
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 0,
    currentPlayerId: "red",
    discards: [],
    step: { name: "lay" },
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

function garrison(
  playerId: string,
  at: readonly [x: number, y: number],
): DeployedEnforcer {
  return { ...enforcer(playerId, "bastion", at), isGarrison: true };
}

function segmentText({ space, type, index }: EnforcerSegment): string {
  return `${String(space.x)},${String(space.y)} ${type} #${String(index)}`;
}

// Sorted text, since the order of the enforcers isn't part of the result. A garrison's text ends
// in "garrison".
function enforcerTexts({ deployedEnforcers }: GameState): readonly string[] {
  return deployedEnforcers
    .map(({ playerId, segment, isGarrison }) =>
      [
        playerId,
        segmentText(segment),
        ...(isGarrison === undefined
          ? []
          : [isGarrison ? "garrison" : "false"]),
      ].join(" "),
    )
    .sort();
}

function pointsTotals({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, pointsTotal }) => [id, pointsTotal]),
  );
}

// The lists become sorted text, since their order isn't part of the result.
function summaryOf({
  type,
  awards,
  garrisonBonuses,
  playerCounts,
}: ScoredFeature): {
  readonly type: string;
  readonly awards: readonly string[];
  readonly garrisonBonuses: readonly string[];
  readonly cancelled: readonly string[];
} {
  return {
    type,
    awards: awards
      .map(({ playerId, points }) => `${playerId} ${String(points)}`)
      .sort(),
    garrisonBonuses: garrisonBonuses
      .map(
        ({ playerId, garrisonSegment, points }) =>
          `${playerId} ${segmentText(garrisonSegment)}: ${String(points)}`,
      )
      .sort(),
    cancelled: playerCounts
      .map(
        ({ playerId, cancelledHostileCount }) =>
          `${playerId} ${String(cancelledHostileCount)}`,
      )
      .sort(),
  };
}

const wastelandHostile: HostileSegment = { type: "wasteland", index: 0 };

describe("hostiles in a wasteland that borders a bastion with a garrison", () => {
  it.each<{
    title: string;
    owner: string;
    hostiles: number;
    awards: readonly string[];
    cancelled: readonly string[];
  }>([
    {
      title: "lose one to the garrison, though it borders on two tiles",
      owner: "red",
      hostiles: 2,
      awards: ["red 1"],
      cancelled: ["red 1"],
    },
    {
      title: "all count when the garrison's owner has no enforcer in it",
      owner: "blue",
      hostiles: 1,
      awards: ["blue 1"],
      cancelled: ["blue 0"],
    },
  ])("$title", ({ owner, hostiles, awards, cancelled }) => {
    // The wasteland is worth 3 points, for the one bastion. The tiles at x 1 join its two sides.
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "wall", at: [0, 0], rotation: 180 },
          { shapeId: "wall", at: [0, 1] },
          { shapeId: "open", at: [1, 1], hostileSegment: wastelandHostile },
          {
            shapeId: "open",
            at: [1, 0],
            ...(hostiles === 2 ? { hostileSegment: wastelandHostile } : {}),
          },
        ],
        [garrison("red", [0, 0]), enforcer(owner, "wasteland", [0, 1])],
      ),
      { space: { x: 1, y: 0 }, type: "wasteland", index: 0 },
    );

    // FR-121-6.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "wasteland",
      awards,
      garrisonBonuses: [],
      cancelled,
    });
    expect(pointsTotals(gameState)).toEqual({
      red: owner === "red" ? 13 : 12,
      blue: owner === "blue" ? 6 : 5,
      green: 0,
    });
    // FR-75.
    expect(enforcerTexts(gameState)).toEqual(["red 0,0 bastion #0 garrison"]);
  });
});

describe("a hostile in a bastion with a garrison", () => {
  it("isn't cancelled", () => {
    const { scoredFeature } = scoreFeature(
      gameWith(
        [
          {
            shapeId: "wall",
            at: [0, 0],
            rotation: 180,
            hostileSegment: { type: "bastion", index: 0 },
          },
          { shapeId: "wall", at: [0, 1] },
        ],
        [garrison("red", [0, 1])],
      ),
      { space: { x: 0, y: 0 }, type: "bastion", index: 0 },
    );

    // FR-121-3, FR-121-6: only a road or a wasteland has its hostiles cancelled.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "bastion",
      awards: ["red 2"],
      garrisonBonuses: [],
      cancelled: ["red 0"],
    });
  });
});
