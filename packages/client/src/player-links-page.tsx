import type { PlayerLink } from "@dust-law/server/src/messages.js";
import type { ReactNode } from "react";
import "./game-page.css";
import type { ColoredPlayer } from "./player-colors.js";
import { PlayerName } from "./player-name.js";
import { PlayersContext } from "./players-context.js";

// Meets FR-109.
export function PlayerLinksPage({
  players,
  playerLinks,
  appAddress,
}: {
  readonly players: readonly ColoredPlayer[];
  // The host's own is first.
  readonly playerLinks: readonly PlayerLink[];
  readonly appAddress: string;
}): ReactNode {
  return (
    <PlayersContext value={players}>
      <main className="text-page">
        <h1>Player links</h1>
        <p>
          Send each player their link, and open your own. This page shows the
          links only once.
        </p>
        <ul className="player-links">
          {playerLinks
            .map(({ playerId, linkCode }) => ({
              playerId,
              address: `${appAddress}?link=${linkCode}`,
            }))
            .map(({ playerId, address }, index) => (
              <li key={playerId}>
                <PlayerName name={playerId} />
                {index === 0 && <span> (You)</span>}
                <a
                  data-player-link={playerId}
                  href={address}
                  target="_blank"
                  rel="noreferrer"
                >
                  {address}
                </a>
              </li>
            ))}
        </ul>
      </main>
    </PlayersContext>
  );
}
