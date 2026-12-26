import {
  findGameSetupProblems,
  MOST_PLAYERS,
  type GameSetupChoices,
} from "@dust-law/engine/src/game-setup.js";
import { useState, type ReactNode } from "react";
import {
  addPlayer,
  changePlayer,
  choicesIn,
  NEW_DRAFT,
  removePlayer,
  type GameSetupDraft,
} from "./game-setup-draft.js";
import "./game-page.css";
import { RulesButton } from "./rules-button.js";
import { SetupPlayerRow } from "./setup-player-row.js";
import { SetupProblems } from "./setup-problems.js";

function SetupPlayers({
  draft,
  onChange,
}: {
  readonly draft: GameSetupDraft;
  readonly onChange: (draft: GameSetupDraft) => void;
}): ReactNode {
  const { players } = draft;
  return (
    <>
      <ul className="setup-players">
        {players.map((player, place) => (
          <SetupPlayerRow
            key={player.rowId}
            place={place}
            player={player}
            // FR-126.
            takenColors={players
              .filter(({ rowId }) => rowId !== player.rowId)
              .map(({ playerColor }) => playerColor)}
            onChange={(changes) => {
              onChange(changePlayer(draft, player.rowId, changes));
            }}
            onRemove={() => {
              onChange(removePlayer(draft, player.rowId));
            }}
          />
        ))}
      </ul>
      <button
        type="button"
        // FR-105.
        disabled={players.length >= MOST_PLAYERS}
        onClick={() => {
          onChange(addPlayer(draft));
        }}
      >
        Add player
      </button>
    </>
  );
}

function TilesPerPlayer({
  draft,
  onChange,
}: {
  readonly draft: GameSetupDraft;
  readonly onChange: (draft: GameSetupDraft) => void;
}): ReactNode {
  return (
    <label className="setup-tiles">
      Tiles per player
      <input
        type="number"
        data-tiles-per-player
        value={draft.tilesPerPlayer}
        onChange={({ target }) => {
          onChange({ ...draft, tilesPerPlayer: target.value });
        }}
      />
    </label>
  );
}

// Meets TD-12.
export function SetupScreen({
  startGame,
}: {
  // Gives false when the game didn't start.
  readonly startGame: (gameSetupChoices: GameSetupChoices) => Promise<boolean>;
}): ReactNode {
  const [draft, setDraft] = useState(NEW_DRAFT);
  const [status, setStatus] = useState<"ready" | "starting" | "failed">(
    "ready",
  );
  const gameSetupChoices = choicesIn(draft);
  const problems = findGameSetupProblems(gameSetupChoices);
  const start = async (): Promise<void> => {
    setStatus("starting");
    if (!(await startGame(gameSetupChoices))) {
      setStatus("failed");
    }
  };
  return (
    <main className="text-page setup-screen">
      <div className="setup-heading">
        <h1>Dust Law</h1>
        <RulesButton />
      </div>
      <SetupPlayers draft={draft} onChange={setDraft} />
      <TilesPerPlayer draft={draft} onChange={setDraft} />
      <div className="setup-start">
        <button
          type="button"
          disabled={problems.length > 0 || status === "starting"}
          onClick={() => {
            void start();
          }}
        >
          Start game
        </button>
        <SetupProblems problems={problems} />
        {status === "failed" && (
          <p data-start-failed role="alert">
            The game didn&apos;t start. Try again.
          </p>
        )}
      </div>
    </main>
  );
}
