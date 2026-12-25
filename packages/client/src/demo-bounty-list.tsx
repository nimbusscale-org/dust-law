import {
  BOUNTIES,
  type BountyClaim,
  type BountyName,
} from "@dust-law/engine/src/bounty.js";
import type { ReactNode } from "react";
import { DemoPlayerName } from "./demo-player-name.js";
import { formatPoints } from "./format-points.js";

function describeGoal(bountyName: BountyName): string {
  switch (bountyName) {
    case "Big Walls":
      return "Get points from a bastion of 6 or more tiles";
    case "Long Haul":
      return "Get points from a road of 6 or more tiles";
    case "Clean Sweep":
      return "Get points from a bastion with a gang stronghold";
    case "Clear the Road":
      return "Get points from a road with a raider camp";
    case "Frontier":
      return "Get points from 2 outposts";
    case "Full Patrol":
      return "Get points from a bastion, a road and an outpost";
    case "Lockdown":
      return "Have 2 garrisons on the board";
    case "All Hands":
      return "Have all your enforcers on the board on your turn";
  }
}

// Meets FR-101.
export function DemoBountyList({
  bountiesInPlay,
  bountyClaims,
}: {
  readonly bountiesInPlay: readonly BountyName[];
  readonly bountyClaims: readonly BountyClaim[];
}): ReactNode {
  // A claimed bounty isn't in play any more (FR-83), but it's still one of the game's.
  const gameBounties = BOUNTIES.filter(
    ({ name }) =>
      bountiesInPlay.includes(name) ||
      bountyClaims.some(({ bountyName }) => bountyName === name),
  );
  return (
    <ul className="demo-bounties">
      {gameBounties.map(({ name, points }) => (
        <li key={name} data-bounty={name}>
          <div>
            <span className="demo-bounty-name">{name}</span>:{" "}
            {formatPoints(points)}
          </div>
          <div>{describeGoal(name)}</div>
          <ul className="demo-awards">
            {bountyClaims
              .filter(({ bountyName }) => bountyName === name)
              .flatMap(({ awards }) => awards)
              .map((award) => (
                <li
                  key={award.playerId}
                  data-bounty-claimed-by={award.playerId}
                >
                  Claimed by <DemoPlayerName name={award.playerId} /> for{" "}
                  {formatPoints(award.points)}
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
