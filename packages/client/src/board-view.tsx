import {
  spaceKey,
  type Board,
  type LaidTile,
  type Space,
} from "@dust-law/engine/src/board.js";
import type { EnforcerSegment } from "@dust-law/engine/src/game-state.js";
import { memo, useRef, useState, type ReactNode } from "react";
import {
  formatViewBox,
  middleOfPageBox,
  moveViewBox,
  OPENING_VIEW_BOX,
  type Movement,
} from "./board-view-box.js";
import "./board-view.css";
import { DeadZoneDrawing } from "./dead-zone-drawing.js";
import {
  DeployableSegments,
  Enforcers,
  GarrisonChoices,
  type BoardEnforcer,
} from "./enforcer-drawing.js";
import { BOARD_COLORS } from "./tile-colors.js";
import { TileDrawing } from "./tile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";
import { useBoardDrag } from "./use-board-drag.js";
import { useBoardZoom } from "./use-board-zoom.js";

const HIGHLIGHT_LINE_WIDTH = 3;
const BUTTON_ZOOM = 1.4;

function scatterSeed({ x, y }: Space): number {
  return Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
}

function moveToSpace({ x, y }: Space): string {
  return `translate(${String(x * TILE_SIZE)} ${String(y * TILE_SIZE)})`;
}

// Memoized because panning and zooming render the board again at each step, and a board can hold
// many tiles.
const LaidTileDrawing = memo(function LaidTileDrawing({
  space,
  tile,
}: LaidTile): ReactNode {
  return (
    <g data-space={spaceKey(space)} transform={moveToSpace(space)}>
      <TileDrawing tile={tile} seed={scatterSeed(space)} />
    </g>
  );
});

// Memoized because panning and zooming render the board again at each step.
const DeadZone = memo(function DeadZone({
  space,
}: {
  readonly space: Space;
}): ReactNode {
  return (
    <g data-dead-zone={spaceKey(space)} transform={moveToSpace(space)}>
      <DeadZoneDrawing />
    </g>
  );
});

function HighlightedSpace({
  space,
  onChooseSpace,
}: {
  readonly space: Space;
  readonly onChooseSpace: (space: Space) => void;
}): ReactNode {
  return (
    <rect
      data-highlighted-space={spaceKey(space)}
      x={space.x * TILE_SIZE + HIGHLIGHT_LINE_WIDTH / 2}
      y={space.y * TILE_SIZE + HIGHLIGHT_LINE_WIDTH / 2}
      width={TILE_SIZE - HIGHLIGHT_LINE_WIDTH}
      height={TILE_SIZE - HIGHLIGHT_LINE_WIDTH}
      fill={BOARD_COLORS.highlight}
      fillOpacity={0.45}
      stroke={BOARD_COLORS.highlightLine}
      strokeWidth={HIGHLIGHT_LINE_WIDTH}
      strokeDasharray="8 6"
      cursor="pointer"
      onClick={() => {
        onChooseSpace(space);
      }}
    />
  );
}

function ZoomButtons({
  onZoom,
}: {
  readonly onZoom: (zoom: number) => void;
}): ReactNode {
  const buttons = [
    { name: "Zoom in", sign: "+", zoom: BUTTON_ZOOM },
    { name: "Zoom out", sign: "−", zoom: 1 / BUTTON_ZOOM },
  ];
  return (
    <div className="board-view-buttons">
      {buttons.map(({ name, sign, zoom }) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          onClick={() => {
            onZoom(zoom);
          }}
        >
          {sign}
        </button>
      ))}
    </div>
  );
}

// Meets FR-93.
function useMovableViewBox() {
  const [viewBox, setViewBox] = useState(OPENING_VIEW_BOX);
  const frameRef = useRef<HTMLDivElement>(null);

  const moveBoard = (movement: Movement): void => {
    const pageBox = frameRef.current?.getBoundingClientRect();
    if (pageBox !== undefined) {
      setViewBox((current) => moveViewBox(current, movement, pageBox));
    }
  };
  const zoomAboutMiddle = (zoom: number): void => {
    const pageBox = frameRef.current?.getBoundingClientRect();
    if (pageBox !== undefined) {
      const middle = middleOfPageBox(pageBox);
      moveBoard({ from: middle, to: middle, zoom });
    }
  };
  const { isPointerDown, handlers } = useBoardDrag(moveBoard);
  useBoardZoom(frameRef, moveBoard, isPointerDown);

  return { viewBox, frameRef, handlers, zoomAboutMiddle };
}

interface BoardViewProps {
  readonly board: Board;
  readonly deadZones?: readonly Space[];
  readonly highlightedSpaces: readonly Space[];
  readonly onChooseSpace: (space: Space) => void;
  readonly enforcers?: readonly BoardEnforcer[];
  readonly deployableSegments?: readonly EnforcerSegment[];
  readonly onChooseSegment?: (segment: EnforcerSegment) => void;
  // Each has an enforcer on it in `enforcers`.
  readonly garrisonChoices?: readonly EnforcerSegment[];
  readonly onChooseGarrison?: (segment: EnforcerSegment) => void;
}

const NONE = [] as const;

export function BoardView({
  board,
  deadZones = NONE,
  highlightedSpaces,
  onChooseSpace,
  enforcers = NONE,
  deployableSegments = NONE,
  onChooseSegment,
  garrisonChoices = NONE,
  onChooseGarrison,
}: BoardViewProps): ReactNode {
  const { viewBox, frameRef, handlers, zoomAboutMiddle } = useMovableViewBox();

  return (
    <div ref={frameRef} className="board-view">
      <svg
        data-board
        viewBox={formatViewBox(viewBox)}
        className="board-view-svg"
        style={{ background: BOARD_COLORS.ground }}
        {...handlers}
      >
        {[...board.laidTiles].map(([key, { space, tile }]) => (
          <LaidTileDrawing key={key} space={space} tile={tile} />
        ))}
        {deadZones.map((space) => (
          <DeadZone key={spaceKey(space)} space={space} />
        ))}
        {highlightedSpaces.map((space) => (
          <HighlightedSpace
            key={spaceKey(space)}
            space={space}
            onChooseSpace={onChooseSpace}
          />
        ))}
        <Enforcers board={board} enforcers={enforcers} />
        <DeployableSegments
          board={board}
          segments={deployableSegments}
          onChooseSegment={onChooseSegment}
        />
        <GarrisonChoices
          board={board}
          segments={garrisonChoices}
          onChooseGarrison={onChooseGarrison}
        />
      </svg>
      <ZoomButtons onZoom={zoomAboutMiddle} />
    </div>
  );
}
