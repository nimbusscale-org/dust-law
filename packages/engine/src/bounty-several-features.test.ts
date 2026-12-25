import { describe, expect, it } from "vitest";
import { emptyBoard, layTile } from "./board.js";
import type { Board } from "./board.js";
import { BOUNTIES, checkBounties } from "./bounty.js";
import type { BountyClaim } from "./bounty.js";
import type {
  DeployedEnforcer,
  EnforcerSegment,
  GameState,
  Player,
} from "./game-state.js";
import { canLayTile } from "./placement.js";
import type { Rotation } from "./rotation.js";
import { scoreLaidTile } from "./score.js";
import type { ScoredFeature } from "./score.js";
import { shapeCatalog } from "./shape-catalog.js";
import type { Tile } from "./tile.js";

interface LaidShape {
  readonly shapeId: string;
  readonly at: readonly [x: number, y: number];
  readonly rotation?: Rotation;
}

interface PlayedTurn {
  readonly gameState: GameState;
  readonly scoredFeatures: readonly ScoredFeature[];
  readonly claims: readonly string[];
}

const PLAYERS: readonly Player[] = ["red", "blue", "green"].map((id) => ({
  id,
  enforcerSupply: 3,
  pointsTotal: 0,
  hand: [],
}));

function tileOfShape(shapeId: string): Tile {
  const shape = shapeCatalog.shapes.find(({ id }) => id === shapeId);
  if (shape === undefined) {
    throw new Error(`The shape catalog has no shape ${shapeId}.`);
  }
  return shape.tile;
}

function layShapes(board: Board, laidShapes: readonly LaidShape[]): Board {
  let grown = board;
  for (const { shapeId, at, rotation = 0 } of laidShapes) {
    const [x, y] = at;
    const tile = tileOfShape(shapeId);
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
  deployedEnforcers: readonly DeployedEnforcer[],
): GameState {
  return {
    board: layShapes(emptyBoard, laidShapes),
    players: PLAYERS,
    deployedEnforcers,
    scoredFeatures: [],
    bountiesInPlay: BOUNTIES.map(({ name }) => name),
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

// Sorted text, since the order of the claims and of their awards isn't part of the result.
function claimTexts(claims: readonly BountyClaim[]): readonly string[] {
  return claims
    .map(({ bountyName, awards }) => {
      const awardTexts = awards.map(
        ({ playerId, points }) => `${playerId} ${String(points)}`,
      );
      return `${bountyName}: ${awardTexts.sort().join(", ")}`;
    })
    .sort();
}

// Green is the current player, and never the one who meets a bounty here.
function playTurn(gameState: GameState, laidShape: LaidShape): PlayedTurn {
  const [x, y] = laidShape.at;
  const scoring = scoreLaidTile(
    { ...gameState, board: layShapes(gameState.board, [laidShape]) },
    { x, y },
  );
  const step = checkBounties(scoring.gameState, "green");
  return {
    gameState: step.gameState,
    scoredFeatures: scoring.scoredFeatures,
    claims: claimTexts(step.claims),
  };
}

function openAt(x: number, y: number): LaidShape {
  return { shapeId: "open", at: [x, y] };
}

describe("Frontier", () => {
  // Outposts at 1, 1 and 3, 1, with open tiles on every space around them but the ones left out.
  function gameWithOutposts(
    leftOut: readonly number[],
    owners: readonly [string, string],
  ): GameState {
    const columns = [0, 1, 2, 3, 4];
    return gameWith(
      [
        ...columns.map((x) => openAt(x, 2)),
        ...columns.map((x) =>
          x === 1 || x === 3
            ? { shapeId: "outpost", at: [x, 1] as const }
            : openAt(x, 1),
        ),
        ...columns.filter((x) => !leftOut.includes(x)).map((x) => openAt(x, 0)),
      ],
      [
        enforcer(owners[0], "outpost", [1, 1]),
        enforcer(owners[1], "outpost", [3, 1]),
      ],
    );
  }

  it("is met by two outposts that one tile finished", () => {
    const { claims } = playTurn(
      gameWithOutposts([2], ["red", "red"]),
      openAt(2, 0),
    );

    // FR-79, FR-80.
    expect(claims).toEqual(["Frontier: red 5"]);
  });

  it("is met by two outposts scored in different turns", () => {
    const first = playTurn(
      gameWithOutposts([0, 4], ["red", "red"]),
      openAt(0, 0),
    );
    const second = playTurn(first.gameState, openAt(4, 0));

    // FR-80: one outpost isn't enough.
    expect(first.scoredFeatures).toHaveLength(1);
    expect(first.claims).toEqual([]);
    // FR-80.
    expect(second.claims).toEqual(["Frontier: red 5"]);
    // FR-80: the game state keeps each scored feature, so a later bounty step can count it.
    expect(second.gameState.scoredFeatures).toEqual([
      ...first.scoredFeatures,
      ...second.scoredFeatures,
    ]);
    expect(
      second.gameState.scoredFeatures.map(({ hostileCount }) => hostileCount),
    ).toEqual([0, 0]);
  });

  it("isn't met by two players with one outpost each", () => {
    const { scoredFeatures, claims } = playTurn(
      gameWithOutposts([2], ["red", "blue"]),
      openAt(2, 0),
    );

    // FR-84.
    expect(scoredFeatures).toHaveLength(2);
    expect(claims).toEqual([]);
  });
});

describe("Full Patrol", () => {
  // The wall-gate laid last finishes a bastion of 2 tiles, a road of 1 tile and the outpost that the
  // road ends at.
  it.each<{
    title: string;
    bastionOwner: string;
    roadOwner: string;
    outpostOwner: string;
    claims: readonly string[];
  }>([
    {
      title: "is met by a player with all three",
      bastionOwner: "red",
      roadOwner: "red",
      outpostOwner: "red",
      claims: ["Full Patrol: red 6"],
    },
    {
      title: "isn't met when another player has the bastion",
      bastionOwner: "blue",
      roadOwner: "red",
      outpostOwner: "red",
      claims: [],
    },
    {
      title: "isn't met when another player has the road",
      bastionOwner: "red",
      roadOwner: "blue",
      outpostOwner: "red",
      claims: [],
    },
    {
      title: "isn't met when another player has the outpost",
      bastionOwner: "red",
      roadOwner: "red",
      outpostOwner: "blue",
      claims: [],
    },
  ])("$title", ({ bastionOwner, roadOwner, outpostOwner, claims }) => {
    const beforeLastTile = gameWith(
      [
        ...[0, 1, 2].map((x) => openAt(x, 2)),
        openAt(0, 1),
        { shapeId: "outpost", at: [1, 1] },
        openAt(2, 1),
        openAt(0, 0),
        openAt(2, 0),
        openAt(0, -1),
        { shapeId: "wall", at: [1, -1], rotation: 180 },
      ],
      [
        enforcer(bastionOwner, "bastion", [1, -1]),
        enforcer(roadOwner, "road", [1, 0]),
        enforcer(outpostOwner, "outpost", [1, 1]),
      ],
    );
    const turn = playTurn(beforeLastTile, { shapeId: "wall-gate", at: [1, 0] });

    // FR-80, FR-84.
    expect(turn.scoredFeatures).toHaveLength(3);
    expect(turn.claims).toEqual(claims);
  });
});
