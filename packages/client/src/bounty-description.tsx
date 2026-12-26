import type { BountyName } from "@dust-law/engine/src/bounty.js";
import type { ReactNode } from "react";
import { formatPoints } from "./format-points.js";

// Repeats FR-80's conditions, and FR-79's rule for All Hands, in simpler words.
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

export function BountyDescription({
  name,
  points,
}: {
  readonly name: BountyName;
  readonly points: number;
}): ReactNode {
  return (
    <>
      <div>
        <span className="bounty-name">{name}</span>: {formatPoints(points)}
      </div>
      <div>{describeGoal(name)}</div>
    </>
  );
}
