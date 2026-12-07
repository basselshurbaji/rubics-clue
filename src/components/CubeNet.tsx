import type { Color, CubeState, Face } from "../cube/model";

export const STICKER_HEX: Record<Color, string> = {
  white: "#f4f4f0",
  yellow: "#ffd500",
  green: "#00a651",
  blue: "#0057d9",
  red: "#d7261e",
  orange: "#ff7a00",
};

// Grid position (column, row) of each face in the unfolded net.
const NET_POS: Record<Face, [number, number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

interface Props {
  state: CubeState;
  onStickerClick?: (face: Face, index: number) => void;
  /** Sticker size in px. */
  size?: number;
}

/** Flat, unfolded view of the cube. Same sticker layout as `CubeState`. */
export function CubeNet({ state, onStickerClick, size = 22 }: Props) {
  const gap = 2;
  const faceSize = size * 3 + gap * 2;
  const faceGap = 6;
  return (
    <div
      className="cube-net"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(4, ${faceSize}px)`,
        gridTemplateRows: `repeat(3, ${faceSize}px)`,
        gap: faceGap,
      }}
    >
      {(Object.keys(NET_POS) as Face[]).map((face) => (
        <div
          key={face}
          style={{
            gridColumn: NET_POS[face][0] + 1,
            gridRow: NET_POS[face][1] + 1,
            display: "grid",
            gridTemplateColumns: `repeat(3, ${size}px)`,
            gap,
            position: "relative",
          }}
        >
          {state[face].map((color, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${face}${i} ${color}`}
              title={`${face}${i}`}
              disabled={!onStickerClick}
              onClick={() => onStickerClick?.(face, i)}
              className="sticker"
              style={{
                width: size,
                height: size,
                background: STICKER_HEX[color],
                cursor: onStickerClick ? "pointer" : "default",
              }}
            >
              {i === 4 ? <span className="face-label">{face}</span> : null}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
