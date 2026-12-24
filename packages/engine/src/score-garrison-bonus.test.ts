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
  cancelledHostileCount,
}: ScoredFeature): {
  readonly type: string;
  readonly awards: readonly string[];
  readonly garrisonBonuses: readonly string[];
  readonly cancelledHostileCount: number;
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
    cancelledHostileCount,
  };
}

describe("a garrison bonus and who controls the road", () => {
  const roadHostile: HostileSegment = { type: "road", index: 0 };

  it.each<{
    control: string;
    riders: readonly DeployedEnforcer[];
    hostile: Pick<LaidShape, "hostileSegment">;
    awards: readonly string[];
    totals: Record<string, number>;
  }>([
    {
      control: "no one, with no enforcers on it",
      riders: [],
      hostile: {},
      awards: [],
      totals: { red: 14, blue: 5, green: 0 },
    },
    {
      control: "the garrison's owner",
      riders: [enforcer("red", "road", [0, 2])],
      hostile: {},
      awards: ["red 4"],
      totals: { red: 18, blue: 5, green: 0 },
    },
    {
      control: "another player",
      riders: [enforcer("blue", "road", [0, 2])],
      hostile: {},
      awards: ["blue 4"],
      totals: { red: 14, blue: 9, green: 0 },
    },
    {
      control: "the hostile side",
      riders: [enforcer("blue", "road", [0, 2])],
      hostile: { hostileSegment: roadHostile },
      awards: [],
      totals: { red: 14, blue: 5, green: 0 },
    },
  ])("is paid when it's $control", ({ riders, hostile, awards, totals }) => {
    // The road is worth 4 points. It ends at the garrison's bastion and at one that's still open.
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "wall", at: [0, 0], rotation: 180 },
          { shapeId: "wall-gate", at: [0, 1] },
          { shapeId: "road-straight", at: [0, 2], ...hostile },
          { shapeId: "road-straight", at: [0, 3], ...hostile },
          { shapeId: "wall-gate", at: [0, 4], rotation: 180 },
        ],
        [garrison("red", [0, 0]), ...riders],
      ),
      { space: { x: 0, y: 3 }, type: "road", index: 0 },
    );

    // FR-76.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "road",
      awards,
      garrisonBonuses: ["red 0,0 bastion #0: 2"],
      cancelledHostileCount: 0,
    });
    expect(pointsTotals(gameState)).toEqual(totals);
    // FR-75.
    expect(enforcerTexts(gameState)).toEqual(["red 0,0 bastion #0 garrison"]);
  });

  it("is paid to both owners of two garrisons in one bastion", () => {
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(
        [
          { shapeId: "wall", at: [0, 0], rotation: 180 },
          { shapeId: "band", at: [0, 1] },
          { shapeId: "wall-gate", at: [0, 2] },
          { shapeId: "wall-gate", at: [0, 3], rotation: 180 },
        ],
        [garrison("red", [0, 0]), garrison("blue", [0, 1])],
      ),
      { space: { x: 0, y: 3 }, type: "road", index: 0 },
    );

    // FR-76.
    expect(summaryOf(scoredFeature).garrisonBonuses).toEqual([
      "blue 0,1 bastion #0: 2",
      "red 0,0 bastion #0: 2",
    ]);
    expect(pointsTotals(gameState)).toEqual({ red: 14, blue: 7, green: 0 });
  });
});
