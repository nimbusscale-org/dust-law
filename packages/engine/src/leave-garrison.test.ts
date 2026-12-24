import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board, Space } from "./board.js";
import { deployEnforcer } from "./deploy.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { findGarrisonChoices, leaveGarrison } from "./garrison.js";
import type { GarrisonChoice } from "./garrison.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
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

function enforcerSupplies({ players }: GameState): Record<string, number> {
  return Object.fromEntries(
    players.map(({ id, enforcerSupply }) => [id, enforcerSupply]),
  );
}

// A choice is written with its judges sorted, since their order isn't part of the result.
function choiceTexts(choices: readonly GarrisonChoice[]): readonly string[] {
  return choices.map(
    ({ playerId, judgeSegments }) =>
      `${playerId}: ${judgeSegments.map(segmentText).sort().join(", ")}`,
  );
}

function leave(
  gameState: GameState,
  playerId: string,
  laidSpace: Space,
  segment: EnforcerSegment,
): GameState {
  const left = leaveGarrison(gameState, { playerId, laidSpace, segment });
  if (left === undefined) {
    throw new Error(`${playerId} couldn't leave ${segmentText(segment)}.`);
  }
  return left;
}

function judge(x: number, y: number, index = 0): EnforcerSegment {
  return { space: { x, y }, type: "bastion", index };
}

const bastionHostile: HostileSegment = { type: "bastion", index: 0 };

// One bastion down 4 tiles, finished by the tile at 0, 3.
const columnEnd = { x: 0, y: 3 };

function columnBastion(hostiles = 0): readonly LaidShape[] {
  const shapes: readonly LaidShape[] = [
    { shapeId: "wall", at: [0, 0], rotation: 180 },
    { shapeId: "band", at: [0, 1] },
    { shapeId: "band", at: [0, 2] },
    { shapeId: "wall", at: [0, 3] },
  ];
  return shapes.map((shape, y) =>
    y >= shapes.length - hostiles
      ? { ...shape, hostileSegment: bastionHostile }
      : shape,
  );
}

describe("leaving a garrison in a bastion the laid tile finished", () => {
  it.each([
    { winner: "the player", hostiles: 0, others: [] },
    {
      winner: "another player",
      hostiles: 0,
      others: [
        enforcer("blue", "bastion", [0, 1]),
        enforcer("blue", "bastion", [0, 2]),
      ],
    },
    { winner: "the hostile side", hostiles: 2, others: [] },
  ])("is open to a judge's owner when $winner wins it", (scenario) => {
    const redJudge = enforcer("red", "bastion", [0, 0]);
    const before = gameWith(columnBastion(scenario.hostiles), [
      redJudge,
      ...scenario.others,
    ]);

    const choices = findGarrisonChoices(before, "red", columnEnd);
    const after = leave(before, "red", columnEnd, redJudge.segment);

    // FR-70.
    expect(choiceTexts(choices)[0]).toBe("red: 0,0 bastion #0");
    expect(choices).toHaveLength(scenario.others.length === 0 ? 1 : 2);
    expect(enforcerTexts(after)).toEqual(
      [
        "red 0,0 bastion #0 garrison",
        ...scenario.others.map(
          ({ playerId, segment }) => `${playerId} ${segmentText(segment)}`,
        ),
      ].sort(),
    );
    // FR-75: the judge was already on the board, so leaving it changes no supply.
    expect(enforcerSupplies(after)).toEqual({ red: 4, blue: 3, green: 0 });
    // TD-1: the game state given to the engine isn't changed.
    expect(before.deployedEnforcers).toEqual([redJudge, ...scenario.others]);
    expect(enforcerTexts(before)).toContain("red 0,0 bastion #0");
  });

  it("takes a judge deployed on the tile that finished the bastion", () => {
    const deployed = deployEnforcer(gameWith(columnBastion()), {
      playerId: "blue",
      laidSpace: columnEnd,
      segment: judge(0, 3),
    });
    if (deployed === undefined) {
      throw new Error("Deploying in the bastion was rejected.");
    }

    const choices = findGarrisonChoices(deployed, "blue", columnEnd);
    const after = leave(deployed, "blue", columnEnd, judge(0, 3));

    // FR-70.
    expect(choiceTexts(choices)).toEqual(["blue: 0,3 bastion #0"]);
    expect(enforcerTexts(after)).toEqual(["blue 0,3 bastion #0 garrison"]);
  });

  it.each([
    { left: judge(0, 0), other: judge(0, 2) },
    { left: judge(0, 2), other: judge(0, 0) },
  ])(
    "takes either of a player's two judges, then not the other ($left.space.y)",
    ({ left, other }) => {
      const before = gameWith(columnBastion(), [
        enforcer("red", "bastion", [0, 0]),
        enforcer("red", "bastion", [0, 2]),
      ]);

      const after = leave(before, "red", columnEnd, left);

      // FR-70.
      expect(
        choiceTexts(findGarrisonChoices(before, "red", columnEnd)),
      ).toEqual(["red: 0,0 bastion #0, 0,2 bastion #0"]);
      expect(enforcerTexts(after)).toEqual(
        [
          `red ${segmentText(left)} garrison`,
          `red ${segmentText(other)}`,
        ].sort(),
      );
      expect(findGarrisonChoices(after, "red", columnEnd)).toEqual([]);
      expect(
        leaveGarrison(after, {
          playerId: "red",
          laidSpace: columnEnd,
          segment: other,
        }),
      ).toBeUndefined();
    },
  );
});

describe("a garrison that can't be left", () => {
  // The tile at 0, 0 finishes the bastion to its north, and the road to its south. The bastion at
  // 0, 1 stays open.
  const laidSpace = { x: 0, y: 0 };
  const before = gameWith(
    [
      { shapeId: "wall-gate", at: [0, 1], rotation: 180 },
      { shapeId: "open", at: [1, 1] },
      { shapeId: "open", at: [1, 0] },
      { shapeId: "open", at: [1, -1] },
      { shapeId: "band", at: [0, -1] },
      { shapeId: "wall", at: [0, -2], rotation: 180 },
      { shapeId: "wall-gate", at: [0, 0] },
    ],
    [
      enforcer("blue", "bastion", [0, -2]),
      enforcer("red", "bastion", [0, -1]),
      enforcer("red", "road", [0, 0]),
      enforcer("red", "bastion", [0, 1]),
    ],
  );

  it("isn't listed as a choice", () => {
    // FR-70.
    expect(choiceTexts(findGarrisonChoices(before, "red", laidSpace))).toEqual([
      "red: 0,-1 bastion #0",
      "blue: 0,-2 bastion #0",
    ]);
  });

  it.each<{ what: string; segment: EnforcerSegment }>([
    { what: "another player's judge", segment: judge(0, -2) },
    { what: "a judge in an unfinished bastion", segment: judge(0, 1) },
    {
      what: "a rider on a finished road",
      segment: { space: laidSpace, type: "road", index: 0 },
    },
    { what: "a bastion segment with no judge", segment: judge(0, 0) },
  ])("is rejected for $what", ({ segment }) => {
    // FR-70.
    expect(
      leaveGarrison(before, { playerId: "red", laidSpace, segment }),
    ).toBeUndefined();
  });
});

describe("the sequence of garrison choices", () => {
  it.each([
    { current: "red", sequence: ["red", "blue", "green"] },
    { current: "blue", sequence: ["blue", "green", "red"] },
    { current: "green", sequence: ["green", "red", "blue"] },
  ])("goes round in turn order from $current", ({ current, sequence }) => {
    // The judges are listed out of turn order.
    const gameState = gameWith(columnBastion(), [
      enforcer("green", "bastion", [0, 0]),
      enforcer("red", "bastion", [0, 1]),
      enforcer("blue", "bastion", [0, 2]),
    ]);

    const choices = findGarrisonChoices(gameState, current, columnEnd);

    // FR-71.
    expect(choices.map(({ playerId }) => playerId)).toEqual(sequence);
  });

  it("keeps a player's choices together when a tile finishes two bastions", () => {
    // The tile at 0, 0 has one bastion segment to its north and another to its south.
    const laidSpace = { x: 0, y: 0 };
    const before = gameWith(
      [
        { shapeId: "wall", at: [0, -2], rotation: 180 },
        { shapeId: "band", at: [0, -1] },
        { shapeId: "open", at: [1, -1] },
        { shapeId: "open", at: [1, 0] },
        { shapeId: "open", at: [1, 1] },
        { shapeId: "band", at: [0, 1] },
        { shapeId: "wall", at: [0, 2] },
        { shapeId: "twin-walls", at: [0, 0] },
      ],
      [
        enforcer("red", "bastion", [0, -2]),
        enforcer("blue", "bastion", [0, -1]),
        enforcer("red", "bastion", [0, 1]),
        enforcer("blue", "bastion", [0, 2]),
      ],
    );

    const choices = choiceTexts(findGarrisonChoices(before, "blue", laidSpace));
    const after = leave(before, "blue", laidSpace, judge(0, -1));
    const choicesAfter = choiceTexts(
      findGarrisonChoices(after, "blue", laidSpace),
    );

    // FR-72: one player's own choices can be in any sequence.
    expect(choices).toHaveLength(4);
    expect(choices.slice(0, 2).sort()).toEqual([
      "blue: 0,-1 bastion #0",
      "blue: 0,2 bastion #0",
    ]);
    expect(choices.slice(2).sort()).toEqual([
      "red: 0,-2 bastion #0",
      "red: 0,1 bastion #0",
    ]);
    // FR-70: a garrison in one bastion doesn't use up the choice in the other.
    expect(choicesAfter).toHaveLength(3);
    expect(choicesAfter[0]).toBe("blue: 0,2 bastion #0");
  });
});
