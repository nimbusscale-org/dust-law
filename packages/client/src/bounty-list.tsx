import {
  BOUNTIES,
  type BountyClaim,
  type BountyName,
} from "@dust-law/engine/src/bounty.js";
import type { ReactNode } from "react";
import { BountyDescription } from "./bounty-description.js";
import { PlayerName } from "./player-name.js";
import { formatPoints } from "./format-points.js";

// Meets FR-101.
export function BountyList({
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
    <ul className="bounties">
      {gameBounties.map(({ name, points }) => (
        <li key={name} data-bounty={name}>
          <BountyDescription name={name} points={points} />
          <ul className="awards">
            {bountyClaims
              .filter(({ bountyName }) => bountyName === name)
              .flatMap(({ awards }) => awards)
              .map((award) => (
                <li
                  key={award.playerId}
                  data-bounty-claimed-by={award.playerId}
                >
                  Claimed by <PlayerName name={award.playerId} /> for{" "}
                  {formatPoints(award.points)}
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
