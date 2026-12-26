import { expect, it } from "vitest";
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
import type { HostileSegment, Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
  readonly hostileSegment?: HostileSegment;
}

function shapeTile(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(laidShapes: readonly LaidShape[]): Board {
  let board = emptyBoard;
  for (const { shapeId, at, rotation = 0, hostileSegment } of laidShapes) {
    const space = { x: at[0], y: at[1] };
    const tile =
      hostileSegment === undefined
        ? shapeTile(shapeId)
        : { ...shapeTile(shapeId), hostileSegment };
    if (board !== emptyBoard && !canLayTile(board, space, tile, rotation)) {
      throw new Error(`${shapeId} can't be laid at ${at.join(", ")}.`);
    }
    board = layTile(board, space, tile, rotation);
  }
  return board;
}

function gameWith(
  laidShapes: readonly LaidShape[],
  deployedEnforcers: readonly DeployedEnforcer[],
): GameState {
  return {
    board: layShapes(laidShapes),
    players: ["Ada", "Bo", "Cy", "Di"].map((id) => ({
      id,
      enforcerSupply: 3,
      pointsTotal: 0,
      hand: [],
    })),
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: [],
    bountyClaims: [],
    tileSupply: 0,
    currentPlayerId: "Ada",
    discards: [],
    step: { name: "lay" },
  };
}

function segmentAt(
  type: EnforcerSegment["type"],
  x: number,
  y: number,
): EnforcerSegment {
  return { space: { x, y }, type, index: 0 };
}

function garrison(
  playerId: string,
  segment: EnforcerSegment,
): DeployedEnforcer {
  return { playerId, segment, isGarrison: true };
}

// Each player's count, how many hostiles were cancelled for them, and the points they got.
function resultsOf({ playerCounts, awards }: ScoredFeature): readonly string[] {
  return playerCounts.map(({ playerId, count, cancelledHostileCount }) => {
    const points = awards.find((award) => award.playerId === playerId)?.points;
    return `${playerId} ${String(count)}: ${String(cancelledHostileCount)} cancelled, ${String(points ?? 0)} points`;
  });
}

function hostileIn(
  type: HostileSegment["type"],
  isThere: boolean,
): Pick<LaidShape, "hostileSegment"> {
  return isThere ? { hostileSegment: { type, index: 0 } } : {};
}

// A wasteland that borders a finished bastion at each x below bastionCount, for 3 points each. Its
// open tiles are at y 2, with the hostiles on the first ones.
function wastelandShapes(
  bastionCount: number,
  hostileCount: number,
): readonly LaidShape[] {
  const columns = Array.from({ length: bastionCount }, (unused, x) => x);
  return [
    ...columns.map((x): LaidShape => ({ shapeId: "wall", at: [x, 1] })),
    ...columns.map((x): LaidShape => ({
      shapeId: "wall",
      at: [x, 0],
      rotation: 180,
    })),
    ...[0, 1, 2, 3].map((x): LaidShape => ({
      shapeId: "open",
      at: [x, 2],
      ...hostileIn("wasteland", x < hostileCount),
    })),
  ];
}

it.each<{
  title: string;
  bastionCount: number;
  hostileCount: number;
  garrisonOwners: readonly string[];
  rangerOwners: readonly string[];
  results: readonly string[];
}>([
  {
    title: "a garrison cancels nothing for a rival",
    bastionCount: 2,
    hostileCount: 1,
    garrisonOwners: ["Ada"],
    rangerOwners: ["Ada", "Bo"],
    results: ["Ada 1: 1 cancelled, 3 points", "Bo 1: 0 cancelled, 2 points"],
  },
  {
    title: "a player the hostiles outnumber is left out of the split",
    bastionCount: 2,
    hostileCount: 2,
    garrisonOwners: ["Ada", "Ada"],
    rangerOwners: ["Ada", "Bo"],
    results: ["Ada 1: 2 cancelled, 6 points", "Bo 1: 0 cancelled, 0 points"],
  },
  {
    title: "each owner's garrison cancels one for that owner",
    bastionCount: 4,
    hostileCount: 2,
    garrisonOwners: ["Ada", "Bo", "Cy"],
    rangerOwners: ["Ada", "Bo", "Cy", "Di"],
    results: [
      "Ada 1: 1 cancelled, 3 points",
      "Bo 1: 1 cancelled, 3 points",
      "Cy 1: 1 cancelled, 3 points",
      "Di 1: 0 cancelled, 0 points",
    ],
  },
  {
    title: "a left-out player's higher count doesn't beat another player's",
    bastionCount: 2,
    hostileCount: 3,
    garrisonOwners: ["Ada", "Ada"],
    rangerOwners: ["Ada", "Bo", "Bo"],
    results: ["Ada 1: 2 cancelled, 3 points", "Bo 2: 0 cancelled, 0 points"],
  },
  {
    title: "garrisons cancel no more hostiles than there are",
    bastionCount: 2,
    hostileCount: 1,
    garrisonOwners: ["Ada", "Ada"],
    rangerOwners: ["Ada"],
    results: ["Ada 1: 1 cancelled, 6 points"],
  },
])("in a wasteland, $title", (scenario) => {
  const { hostileCount, garrisonOwners, rangerOwners } = scenario;
  const { scoredFeature } = scoreFeature(
    gameWith(wastelandShapes(scenario.bastionCount, hostileCount), [
      ...garrisonOwners.map((playerId, x) =>
        garrison(playerId, segmentAt("bastion", x, 0)),
      ),
      ...rangerOwners.map((playerId, x) => ({
        playerId,
        segment: segmentAt("wasteland", x, 2),
      })),
    ]),
    segmentAt("wasteland", 0, 2),
  );

  // FR-121-6, FR-121-7, FR-121-8, FR-121-9.
  expect(resultsOf(scoredFeature)).toEqual(scenario.results);
  // FR-121-7: the hostiles on the feature include the cancelled ones.
  expect(scoredFeature.hostileCount).toBe(hostileCount);
});

it("a garrison on an outpost cancels one hostile in a wasteland that touches the outpost's tile", () => {
  // The outpost's tile shares an edge with the wall to its west and with the open tile to its south.
  const { scoredFeature } = scoreFeature(
    gameWith(
      [...wastelandShapes(2, 2), { shapeId: "outpost", at: [2, 1] }],
      [
        garrison("Ada", segmentAt("outpost", 2, 1)),
        { playerId: "Ada", segment: segmentAt("wasteland", 0, 2) },
        { playerId: "Bo", segment: segmentAt("wasteland", 1, 2) },
        { playerId: "Bo", segment: segmentAt("wasteland", 3, 2) },
      ],
    ),
    segmentAt("wasteland", 0, 2),
  );

  // FR-121-6, FR-121-9: Ada faces 1 and Bo faces 2, and Bo has the highest count.
  expect(resultsOf(scoredFeature)).toEqual([
    "Ada 1: 1 cancelled, 0 points",
    "Bo 2: 0 cancelled, 3 points",
  ]);
});

it("a garrison on an outpost cancels nothing in a wasteland that touches only its neighbor's far side", () => {
  // The road at 4, 2 splits its tile's wasteland. Only the far side touches the outpost's tile.
  const { scoredFeature } = scoreFeature(
    gameWith(
      [
        ...wastelandShapes(2, 1),
        { shapeId: "road-straight", at: [4, 2] },
        { shapeId: "outpost", at: [5, 2] },
      ],
      [
        garrison("Ada", segmentAt("outpost", 5, 2)),
        { playerId: "Ada", segment: segmentAt("wasteland", 0, 2) },
      ],
    ),
    segmentAt("wasteland", 0, 2),
  );

  // FR-121-6.
  expect(resultsOf(scoredFeature)).toEqual(["Ada 1: 0 cancelled, 3 points"]);
});

it("on a road, a garrison at each end cancels one hostile for its own owner only", () => {
  // The road is worth 6 points. It runs south from the bastion at 0, 0 to the outpost at 0, 7.
  const { scoredFeature } = scoreFeature(
    gameWith(
      [
        { shapeId: "wall", at: [0, 0], rotation: 180 },
        { shapeId: "wall-gate", at: [0, 1] },
        ...[2, 3, 4, 5, 6].map((y): LaidShape => ({
          shapeId: "road-straight",
          at: [0, y],
          ...hostileIn("road", y < 4),
        })),
        { shapeId: "outpost", at: [0, 7] },
      ],
      [
        garrison("Ada", segmentAt("outpost", 0, 7)),
        garrison("Bo", segmentAt("bastion", 0, 0)),
        { playerId: "Ada", segment: segmentAt("road", 0, 2) },
        { playerId: "Bo", segment: segmentAt("road", 0, 3) },
        { playerId: "Cy", segment: segmentAt("road", 0, 4) },
      ],
    ),
    segmentAt("road", 0, 1),
  );

  // FR-121-6, FR-121-8, FR-121-9.
  expect(resultsOf(scoredFeature)).toEqual([
    "Ada 1: 1 cancelled, 2 points",
    "Bo 1: 1 cancelled, 2 points",
    "Cy 1: 0 cancelled, 0 points",
  ]);
  // FR-121-4.
  expect(scoredFeature.garrisonBonuses).toHaveLength(2);
  expect(scoredFeature.garrisonBonuses).toEqual(
    expect.arrayContaining([
      {
        playerId: "Ada",
        garrisonSegment: segmentAt("outpost", 0, 7),
        points: 2,
      },
      {
        playerId: "Bo",
        garrisonSegment: segmentAt("bastion", 0, 0),
        points: 2,
      },
    ]),
  );
});
