import { median3, rgbToLab, type Lab, type RGB } from "./color";

export interface Grid {
  /** Top-left corner and side length of the 3x3 grid, in image pixels (unmirrored). */
  x: number;
  y: number;
  size: number;
}

/** Centered square grid covering `fraction` of the shorter image side. */
export function centeredGrid(width: number, height: number, fraction = 0.62): Grid {
  const size = Math.round(Math.min(width, height) * fraction);
  return { x: Math.round((width - size) / 2), y: Math.round((height - size) / 2), size };
}

export interface GridSample {
  /** Median color of each cell's inner area (row-major, as the camera sees the face). */
  colors: RGB[];
  /** How uneven each cell is: median Lab distance of its pixels from the cell color. ~2 = flat sticker. */
  spread: number[];
}

/**
 * Reads the 9 sticker colors inside `grid`, row-major as the camera sees the face.
 * Uses the per-channel median of each cell's inner area to ignore borders,
 * glare spots and fingers, and reports how uniform each cell is.
 *
 * Center stickers often carry a logo in the middle, so the center cell is read
 * from a ring around its middle instead.
 */
export function sampleGrid(img: ImageData, grid: Grid, innerFraction = 0.5): GridSample {
  const cell = grid.size / 3;
  const ringOuter = cell * 0.72;
  const ringInner = cell * 0.4;
  const colors: RGB[] = [];
  const spread: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cx = grid.x + cell * (c + 0.5);
      const cy = grid.y + cell * (r + 0.5);
      const isCenter = r === 1 && c === 1;
      const inner = isCenter ? ringOuter : cell * innerFraction;
      const hole = isCenter ? ringInner / 2 : -1;
      const step = Math.max(1, Math.floor(inner / (isCenter ? 20 : 12)));
      const px: RGB[] = [];
      for (let y = Math.round(cy - inner / 2); y < cy + inner / 2; y += step) {
        for (let x = Math.round(cx - inner / 2); x < cx + inner / 2; x += step) {
          if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
          if (Math.abs(x - cx) < hole && Math.abs(y - cy) < hole) continue; // logo area
          const i = (y * img.width + x) * 4;
          px.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
        }
      }
      const color: RGB = px.length ? median3(px) : [0, 0, 0];
      colors.push(color);
      spread.push(px.length ? medianDistance(px.map(rgbToLab), rgbToLab(color)) : 99);
    }
  }
  return { colors, spread };
}

function medianDistance(labs: Lab[], center: Lab): number {
  const d = labs.map((l) => Math.hypot(l[0] - center[0], l[1] - center[1], l[2] - center[2])).sort((a, b) => a - b);
  return d[d.length >> 1];
}

/** Combines several frames' samples (per sticker, per channel median) for a steadier capture. */
export function combineFrames(frames: RGB[][]): RGB[] {
  return frames[0].map((_, i) => median3(frames.map((f) => f[i])));
}
