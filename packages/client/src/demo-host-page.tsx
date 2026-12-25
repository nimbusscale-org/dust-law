import type { PlayerLink } from "@dust-law/server/src/messages.js";
import { useState, type ReactNode } from "react";
import { DemoPage } from "./demo-page.js";
import { DemoPlayerLinksPage } from "./demo-player-links-page.js";
import { DEMO_PLAYERS, TILES_PER_PLAYER } from "./demo-players.js";
import { startGameOnServer } from "./server-connection.js";

const SERVER_PLAYER_COUNT = 2;

async function askForPlayerLinks(): Promise<readonly PlayerLink[] | undefined> {
  try {
    const startGameAnswer = await startGameOnServer({
      players: DEMO_PLAYERS.slice(0, SERVER_PLAYER_COUNT).map(
        ({ id, playerColor }) => ({ displayName: id, playerColor }),
      ),
      tilesPerPlayer: TILES_PER_PLAYER,
    });
    return startGameAnswer.isStarted ? startGameAnswer.playerLinks : undefined;
  } catch {
    // The server didn't answer, such as when a web server without the game serves the demo.
    return undefined;
  }
}

function StartGameButton({
  onStarted,
}: {
  readonly onStarted: (playerLinks: readonly PlayerLink[]) => void;
}): ReactNode {
  const [status, setStatus] = useState<"ready" | "starting" | "failed">(
    "ready",
  );
  const start = async (): Promise<void> => {
    setStatus("starting");
    const playerLinks = await askForPlayerLinks();
    if (playerLinks === undefined) {
      setStatus("failed");
    } else {
      onStarted(playerLinks);
    }
  };
  return (
    <div className="demo-start-game">
      <button
        type="button"
        disabled={status === "starting"}
        onClick={() => {
          void start();
        }}
      >
        Start a game on the server
      </button>
      {status === "failed" && <p>The server didn&apos;t start a game.</p>}
    </div>
  );
}

export function DemoHostPage({
  seed,
  demoAddress,
}: {
  // The seed of the game in this browser. A whole number.
  readonly seed: number;
  readonly demoAddress: string;
}): ReactNode {
  const [playerLinks, setPlayerLinks] = useState<readonly PlayerLink[]>();
  return playerLinks === undefined ? (
    <DemoPage
      seed={seed}
      panelFooter={<StartGameButton onStarted={setPlayerLinks} />}
    />
  ) : (
    <DemoPlayerLinksPage playerLinks={playerLinks} demoAddress={demoAddress} />
  );
}
