import {
  spaceKey,
  type Board,
  type LaidTile,
  type Space,
} from "@dust-law/engine/src/board.js";
import {
  memo,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { formatViewBox } from "./board-view-box.js";
import { BOARD_COLORS } from "./tile-colors.js";
import { TileDrawing } from "./tile-drawing.js";
import { TILE_SIZE } from "./tile-geometry.js";
import { useBoardMovement } from "./use-board-movement.js";

const HIGHLIGHT_LINE_WIDTH = 3;
const BUTTON_ZOOM = 1.4;

const FRAME_STYLE: CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  overflow: "hidden",
  // Stops the browser from scrolling or zooming the page with a finger that's on the board.
  touchAction: "none",
};

const SVG_STYLE: CSSProperties = {
  display: "block",
  width: "100%",
  height: "100%",
  background: BOARD_COLORS.ground,
};

const ZOOM_BUTTONS_STYLE: CSSProperties = {
  position: "absolute",
  right: 12,
  bottom: 12,
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

// Big enough for a finger.
const ZOOM_BUTTON_STYLE: CSSProperties = {
  width: 44,
  height: 44,
  padding: 0,
  fontSize: 24,
};

function spaceCorner({ x, y }: Space): string {
  return `translate(${String(x * TILE_SIZE)} ${String(y * TILE_SIZE)})`;
}

// The two numbers are large primes, so spaces near each other get seeds far apart.
function spaceSeed({ x, y }: Space): number {
  return Math.imul(x, 73_856_093) ^ Math.imul(y, 19_349_663);
}

// Working out a tile's drawing is slow, so memo keeps a pan or a zoom from drawing every tile again.
const LaidTileDrawing = memo(function LaidTileDrawing({
  laidTile: { space, tile },
}: {
  readonly laidTile: LaidTile;
}): ReactNode {
  return (
    <g data-space={spaceKey(space)} transform={spaceCorner(space)}>
      <TileDrawing tile={tile} seed={spaceSeed(space)} />
    </g>
  );
});

// Meets FR-97 and FR-98.
function HighlightedSpace({
  space,
  onChoose,
}: {
  readonly space: Space;
  readonly onChoose: () => void;
}): ReactNode {
  return (
    <rect
      data-highlighted-space={spaceKey(space)}
      transform={spaceCorner(space)}
      x={HIGHLIGHT_LINE_WIDTH / 2}
      y={HIGHLIGHT_LINE_WIDTH / 2}
      width={TILE_SIZE - HIGHLIGHT_LINE_WIDTH}
      height={TILE_SIZE - HIGHLIGHT_LINE_WIDTH}
      fill={BOARD_COLORS.highlight}
      fillOpacity={0.45}
      stroke={BOARD_COLORS.highlightLine}
      strokeWidth={HIGHLIGHT_LINE_WIDTH}
      strokeDasharray="8 6"
      cursor="pointer"
      onClick={onChoose}
    />
  );
}

function ZoomButtons({
  onZoom,
}: {
  readonly onZoom: (zoom: number) => void;
}): ReactNode {
  return (
    <div style={ZOOM_BUTTONS_STYLE}>
      <button
        type="button"
        aria-label="Zoom in"
        style={ZOOM_BUTTON_STYLE}
        onClick={() => {
          onZoom(BUTTON_ZOOM);
        }}
      >
        +
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        style={ZOOM_BUTTON_STYLE}
        onClick={() => {
          onZoom(1 / BUTTON_ZOOM);
        }}
      >
        −
      </button>
    </div>
  );
}

// Fills the element it's in, which has to have a height.
export function BoardView({
  board,
  highlightedSpaces,
  onChooseSpace,
}: {
  readonly board: Board;
  readonly highlightedSpaces: readonly Space[];
  readonly onChooseSpace: (space: Space) => void;
}): ReactNode {
  const frameRef = useRef<HTMLDivElement>(null);
  const { viewBox, zoomAboutMiddle, gestureHandlers } =
    useBoardMovement(frameRef);
  useEffect(() => {
    // Otherwise a long press or a drag selects the text around the board. Safari has this property
    // only with its prefix.
    frameRef.current?.style.setProperty("-webkit-user-select", "none");
  }, []);
  return (
    <div ref={frameRef} style={FRAME_STYLE}>
      <svg
        data-board=""
        viewBox={formatViewBox(viewBox)}
        style={SVG_STYLE}
        {...gestureHandlers}
      >
        {[...board.laidTiles].map(([key, laidTile]) => (
          <LaidTileDrawing key={key} laidTile={laidTile} />
        ))}
        {highlightedSpaces.map((space) => (
          <HighlightedSpace
            key={spaceKey(space)}
            space={space}
            onChoose={() => {
              onChooseSpace(space);
            }}
          />
        ))}
      </svg>
      <ZoomButtons onZoom={zoomAboutMiddle} />
    </div>
  );
}
