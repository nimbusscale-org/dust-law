import type { PlayerLink } from "@dust-law/server/src/messages.js";
import type { ReactNode } from "react";
import "./demo-page.css";
import { DemoPlayerName } from "./demo-player-name.js";
import { DEMO_PLAYERS } from "./demo-players.js";
import { PlayersContext } from "./players-context.js";

// Meets FR-109.
export function DemoPlayerLinksPage({
  playerLinks,
  demoAddress,
}: {
  // The host's own is first.
  readonly playerLinks: readonly PlayerLink[];
  readonly demoAddress: string;
}): ReactNode {
  return (
    <PlayersContext value={DEMO_PLAYERS}>
      <main className="demo-text-page">
        <h1>Player links</h1>
        <p>
          Send each player their link, and open your own. This page shows the
          links only once.
        </p>
        <ul className="demo-player-links">
          {playerLinks
            .map(({ playerId, linkCode }) => ({
              playerId,
              address: `${demoAddress}?link=${linkCode}`,
            }))
            .map(({ playerId, address }, index) => (
              <li key={playerId}>
                <DemoPlayerName name={playerId} />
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
