import { useState, type ReactNode } from "react";
import { ScoringList } from "./scoring-list.js";
import { groupByTurn } from "./scoring-turns.js";
import type { GameView } from "./shown-game.js";

// Meets FR-51-2.
export function ScoringLog({
  gameView: { scoredFeatures, bountyClaims },
}: {
  readonly gameView: GameView;
}): ReactNode {
  const [isShown, setIsShown] = useState(false);
  const scoringTurns = groupByTurn(scoredFeatures, bountyClaims);
  return (
    <div className="scoring-log">
      <button
        type="button"
        aria-expanded={isShown}
        onClick={() => {
          setIsShown(!isShown);
        }}
      >
        Scoring log
      </button>
      {isShown && (
        <div data-scoring-log>
          {scoringTurns.length === 0 && <p>Nothing has been scored yet</p>}
          {scoringTurns.map(({ turnNumber, ...scored }) => (
            <section key={turnNumber} data-scoring-turn={turnNumber}>
              <h2>Turn {turnNumber}</h2>
              <ScoringList {...scored} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
