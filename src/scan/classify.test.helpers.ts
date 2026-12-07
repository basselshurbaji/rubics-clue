import { FACES, type Color, type CubeState, type Face } from "../cube/model";
import type { RGB } from "./color";

// Typical webcam readings of real stickers in neutral light (not idealized colors).
const CAMERA_RGB: Record<Color, RGB> = {
  white: [196, 202, 206],
  yellow: [205, 196, 48],
  green: [24, 146, 86],
  blue: [22, 72, 158],
  red: [168, 28, 38],
  orange: [222, 96, 32],
};

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const toLin = (c: number) => ((c / 255) <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const toSrgb = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
};

/**
 * Simulates a webcam capturing each face separately, like the real flow:
 * per-capture exposure and white balance (gains in linear light), a light
 * gradient across the face, and sensor noise. `harshness` scales all of it.
 */
export function simulateCapture(state: CubeState, seed: number, harshness = 1): Record<Face, RGB[]> {
  const rand = rng(seed);
  const out = {} as Record<Face, RGB[]>;
  for (const f of FACES) {
    const exposure = 1 - 0.3 * harshness * rand(); // e.g. 0.4 .. 1.0 at harshness 2
    const warmth = (rand() - 0.4) * 0.3 * harshness; // >0 tungsten, <0 daylight/blue
    const gain = [exposure * (1 + warmth), exposure, exposure * (1 - warmth)];
    out[f] = state[f].map((c, i) => {
      const gradient = 1 - 0.15 * harshness * (Math.floor(i / 3) / 2); // darker toward the bottom row
      const noise = () => (rand() - 0.5) * 12 * harshness;
      return CAMERA_RGB[c].map((v, ch) => Math.max(0, Math.min(255, toSrgb(toLin(v) * gain[ch] * gradient) + noise()))) as unknown as RGB;
    });
  }
  return out;
}
