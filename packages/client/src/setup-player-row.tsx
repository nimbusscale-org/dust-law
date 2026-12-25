import {
  PLAYER_COLORS,
  type GameSetupPlayer,
  type PlayerColor,
} from "@dust-law/engine/src/game-setup.js";
import type { ReactNode } from "react";
import { CSS_COLORS } from "./player-colors.js";

function ColorChoices({
  pickedColor,
  takenColors,
  onPick,
}: {
  readonly pickedColor: PlayerColor;
  // The ones other players have.
  readonly takenColors: readonly PlayerColor[];
  readonly onPick: (playerColor: PlayerColor) => void;
}): ReactNode {
  return (
    <div className="color-choices">
      {PLAYER_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          data-color-choice={color}
          aria-label={color}
          aria-pressed={color === pickedColor}
          disabled={takenColors.includes(color)}
          onClick={() => {
            onPick(color);
          }}
        >
          <span
            className="color-swatch"
            style={{ backgroundColor: CSS_COLORS[color] }}
          />
        </button>
      ))}
    </div>
  );
}

export function SetupPlayerRow({
  place,
  player: { displayName, playerColor },
  takenColors,
  onChange,
  onRemove,
}: {
  // From 0, which is the host's own.
  readonly place: number;
  readonly player: GameSetupPlayer;
  readonly takenColors: readonly PlayerColor[];
  readonly onChange: (changes: Partial<GameSetupPlayer>) => void;
  readonly onRemove: () => void;
}): ReactNode {
  return (
    <li className="setup-player" data-setup-player={place}>
      <div className="setup-name">
        {/* An iPad adds a space after a word it completes, and FR-116-1 refuses that space. */}
        <input
          type="text"
          data-display-name
          aria-label="Name"
          placeholder="Name"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={displayName}
          onChange={({ target }) => {
            onChange({ displayName: target.value });
          }}
        />
        {/* FR-119-1, FR-125. */}
        {place === 0 ? (
          <span>You</span>
        ) : (
          <button type="button" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>
      <ColorChoices
        pickedColor={playerColor}
        takenColors={takenColors}
        onPick={(picked) => {
          onChange({ playerColor: picked });
        }}
      />
    </li>
  );
}
