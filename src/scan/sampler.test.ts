import { describe, expect, it } from "vitest";
import { sampleGrid } from "./sampler";
import type { RGB } from "./color";

/** Synthetic camera frame: a 3x3 face with black gaps, optional logo on the center sticker. */
function faceImage(colors: RGB[], { size = 300, logo = 0 } = {}): ImageData {
  const data = new Uint8ClampedArray(size * size * 4);
  const cell = size / 3;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.floor(y / cell);
      const c = Math.floor(x / cell);
      const lx = x - c * cell;
      const ly = y - r * cell;
      const gap = lx < cell * 0.06 || ly < cell * 0.06 || lx > cell * 0.94 || ly > cell * 0.94;
      let px: RGB = gap ? [10, 10, 10] : colors[r * 3 + c];
      const inLogo = r === 1 && c === 1 && Math.abs(lx - cell / 2) < (cell * logo) / 2 && Math.abs(ly - cell / 2) < (cell * logo) / 2;
      if (inLogo) px = [240, 240, 240];
      data.set([...px, 255], (y * size + x) * 4);
    }
  return { data, width: size, height: size, colorSpace: "srgb" } as ImageData;
}

const BLUE: RGB = [22, 72, 158];
const colors: RGB[] = [[168, 28, 38], [196, 202, 206], [24, 146, 86], [205, 196, 48], BLUE, [222, 96, 32], [24, 146, 86], [196, 202, 206], [168, 28, 38]];

describe("sampleGrid", () => {
  it("reads plain stickers exactly and reports them as even", () => {
    const s = sampleGrid(faceImage(colors), { x: 0, y: 0, size: 300 });
    expect(s.colors).toEqual(colors);
    expect(Math.max(...s.spread)).toBeLessThan(1);
  });

  it("reads a center with a white logo as its sticker color, and still as even", () => {
    const s = sampleGrid(faceImage(colors, { logo: 0.4 }), { x: 0, y: 0, size: 300 });
    expect(s.colors[4]).toEqual(BLUE);
    expect(s.spread[4]).toBeLessThan(7);
  });

  it("tolerates a larger logo that spills into the ring", () => {
    const s = sampleGrid(faceImage(colors, { logo: 0.55 }), { x: 0, y: 0, size: 300 });
    expect(s.colors[4]).toEqual(BLUE);
    expect(s.spread[4]).toBeLessThan(7 * 1.6);
  });
});
