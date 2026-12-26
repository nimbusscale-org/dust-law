import type { ReactNode } from "react";
import { DEAD_ZONE_COLORS } from "./tile-colors.js";
import { formatPoint, TILE_CENTER, TILE_SIZE } from "./tile-geometry.js";

const CHAR_PATCHES =
  "M0 0L34 0L27 13L12 17L9 33L0 38ZM100 58L89 63L84 79L66 87L61 100L100 100Z" +
  "M72 0L100 0L100 21L88 17L82 8ZM0 74L11 78L17 90L30 100L0 100Z";

const CRACKS =
  "M50 50L38 41L31 27L18 21L12 9L0 5M31 27L36 14L31 0M18 21L10 34L0 39" +
  "M50 50L63 39L67 25L81 19L86 0M67 25L83 34L100 31" +
  "M50 50L64 60L79 62L87 75L100 80M79 62L89 53L100 55M87 75L82 88L86 100" +
  "M50 50L45 66L51 79L44 90L47 100M45 66L29 71L20 84L6 89L0 100M29 71L14 63L0 66";

// Widest first. Together they fade out from the middle.
const GLOW_RADII = [46, 39, 32, 25];

const SYMBOL_BLADE =
  "M3.3 5.72L11 19.05A22 22 0 0 1 -11 19.05L-3.3 5.72A6.6 6.6 0 0 0 3.3 5.72Z";
const BLADE_ANGLES = [0, 120, 240];

// The glow is made of see-through layers. A gradient would need an ID that nothing else on the page
// has.
function Glow(): ReactNode {
  const [x, y] = TILE_CENTER;
  return (
    <>
      <g fill={DEAD_ZONE_COLORS.glow} opacity={0.8}>
        {GLOW_RADII.map((radius) => (
          <circle key={radius} cx={x} cy={y} r={radius} opacity={0.15} />
        ))}
      </g>
      <g fill="none" stroke={DEAD_ZONE_COLORS.glow} strokeLinejoin="round">
        <path d={CRACKS} strokeWidth={7} opacity={0.22} />
        <path d={CRACKS} strokeWidth={3.6} opacity={0.5} />
      </g>
    </>
  );
}

function RadiationSymbol(): ReactNode {
  return (
    <g
      transform={`translate(${formatPoint(TILE_CENTER)})`}
      fill={DEAD_ZONE_COLORS.symbol}
      opacity={0.7}
    >
      <circle r={4.4} />
      {BLADE_ANGLES.map((angle) => (
        <path
          key={angle}
          d={SYMBOL_BLADE}
          transform={`rotate(${String(angle)})`}
        />
      ))}
    </g>
  );
}

// Meets FR-123-2 and TD-123-1.
export function DeadZoneDrawing(): ReactNode {
  return (
    // The svg clips the cracks and their glow to the space's square.
    <svg width={TILE_SIZE} height={TILE_SIZE} overflow="hidden">
      <rect
        width={TILE_SIZE}
        height={TILE_SIZE}
        fill={DEAD_ZONE_COLORS.scorchedGround}
      />
      <path d={CHAR_PATCHES} fill={DEAD_ZONE_COLORS.char} />
      <Glow />
      <path
        d={CRACKS}
        fill="none"
        stroke={DEAD_ZONE_COLORS.crack}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <RadiationSymbol />
    </svg>
  );
}
