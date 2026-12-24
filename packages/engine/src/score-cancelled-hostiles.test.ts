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

const roadHostile: HostileSegment = { type: "road", index: 0 };

describe("a road that loops back to a bastion with a garrison", () => {
  it.each<{
    ends: string;
    laidShapes: readonly LaidShape[];
    rider: DeployedEnforcer;
    share: number;
  }>([
    {
      // The road is worth 8 points.
      ends: "one tile",
      laidShapes: [
        { shapeId: "gatehouse", at: [0, 0] },
        { shapeId: "wall", at: [0, -1], rotation: 180 },
        { shapeId: "wall", at: [0, 1] },
        { shapeId: "road-bend", at: [1, 0], rotation: 270 },
        { shapeId: "road-straight", at: [1, -1], hostileSegment: roadHostile },
        { shapeId: "road-bend", at: [1, -2], rotation: 180 },
        { shapeId: "road-straight", at: [0, -2], rotation: 90 },
        { shapeId: "road-bend", at: [-1, -2], rotation: 90 },
        { shapeId: "road-straight", at: [-1, -1], hostileSegment: roadHostile },
        { shapeId: "road-bend", at: [-1, 0] },
      ],
      rider: enforcer("red", "road", [0, -2]),
      share: 4,
    },
    {
      // The road is worth 6 points.
      ends: "two tiles",
      laidShapes: [
        { shapeId: "corner-gate", at: [0, 0] },
        { shapeId: "corner-gate", at: [1, 0], rotation: 270 },
        { shapeId: "wall", at: [0, -1], rotation: 180 },
        { shapeId: "wall", at: [1, -1], rotation: 180 },
        { shapeId: "road-bend", at: [0, 1], hostileSegment: roadHostile },
        { shapeId: "road-straight", at: [1, 1], rotation: 90 },
        {
          shapeId: "road-bend",
          at: [2, 1],
          rotation: 270,
          hostileSegment: roadHostile,
        },
        { shapeId: "road-bend", at: [2, 0], rotation: 180 },
      ],
      rider: enforcer("red", "road", [1, 1]),
      share: 3,
    },
  ])(
    "pays once and cancels one hostile when it ends on $ends",
    ({ laidShapes, rider, share }) => {
      const { gameState, scoredFeature } = scoreFeature(
        gameWith(laidShapes, [garrison("red", [0, -1]), rider]),
        rider.segment,
      );

      // FR-76, FR-78.
      expect(summaryOf(scoredFeature)).toEqual({
        type: "road",
        awards: [`red ${String(share)}`],
        garrisonBonuses: ["red 0,-1 bastion #0: 2"],
        cancelledHostileCount: 1,
      });
      expect(pointsTotals(gameState)).toEqual({
        red: 12 + share + 2,
        blue: 5,
        green: 0,
      });
    },
  );
});

describe("hostiles on a road between two bastions with garrisons", () => {
  // The road is worth 4 points, with its hostiles on its first tiles.
  function roadBetweenBastions(hostiles: number): readonly LaidShape[] {
    const road: readonly LaidShape[] = [
      { shapeId: "wall-gate", at: [0, 1] },
      { shapeId: "road-straight", at: [0, 2] },
      { shapeId: "road-straight", at: [0, 3] },
      { shapeId: "wall-gate", at: [0, 4], rotation: 180 },
    ];
    return [
      { shapeId: "wall", at: [0, 0], rotation: 180 },
      ...road.map((shape, index) =>
        index < hostiles ? { ...shape, hostileSegment: roadHostile } : shape,
      ),
      { shapeId: "wall", at: [0, 5] },
    ];
  }

  it.each<{
    title: string;
    secondOwner: string;
    riderOwners: readonly string[];
    hostiles: number;
    awards: readonly string[];
    cancelled: number;
  }>([
    {
      title: "cancel one each for one owner",
      secondOwner: "red",
      riderOwners: ["red"],
      hostiles: 3,
      awards: ["red 2"],
      cancelled: 2,
    },
    {
      title: "cancel one each for two owners",
      secondOwner: "blue",
      riderOwners: ["red", "blue"],
      hostiles: 3,
      awards: ["blue 1", "red 1"],
      cancelled: 2,
    },
    {
      title: "cancel only for the owner with a rider",
      secondOwner: "blue",
      riderOwners: ["red"],
      hostiles: 2,
      awards: ["red 2"],
      cancelled: 1,
    },
    {
      title: "cancel no more than the road has",
      secondOwner: "red",
      riderOwners: ["red"],
      hostiles: 1,
      awards: ["red 4"],
      cancelled: 1,
    },
    {
      title: "cancel nothing when neither owner has a rider",
      secondOwner: "red",
      riderOwners: ["blue"],
      hostiles: 1,
      awards: ["blue 2"],
      cancelled: 0,
    },
  ])("$title", (scenario) => {
    const { gameState, scoredFeature } = scoreFeature(
      gameWith(roadBetweenBastions(scenario.hostiles), [
        garrison("red", [0, 0]),
        garrison(scenario.secondOwner, [0, 5]),
        ...scenario.riderOwners.map((playerId, index) =>
          enforcer(playerId, "road", [0, 2 + index]),
        ),
      ]),
      { space: { x: 0, y: 1 }, type: "road", index: 0 },
    );

    // FR-78.
    expect(summaryOf(scoredFeature)).toEqual({
      type: "road",
      awards: scenario.awards,
      // FR-76.
      garrisonBonuses: [
        "red 0,0 bastion #0: 2",
        `${scenario.secondOwner} 0,5 bastion #0: 2`,
      ].sort(),
      cancelledHostileCount: scenario.cancelled,
    });
    // FR-75.
    expect(enforcerTexts(gameState)).toEqual(
      [
        "red 0,0 bastion #0 garrison",
        `${scenario.secondOwner} 0,5 bastion #0 garrison`,
      ].sort(),
    );
  });
});
