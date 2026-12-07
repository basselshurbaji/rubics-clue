/**
 * Decides, frame by frame, whether the camera currently shows a good photo of a
 * new cube face, and when it has been held steady long enough to capture.
 */
import type { Color } from "../cube/model";
import { guessColor } from "./classify";
import { deltaE2000, rgbToLab, type Lab, type RGB } from "./color";
import type { GridSample } from "./sampler";

export const STEADY_MS = 600;

export type FrameVerdict =
  | { ok: false; reason: "no-face" | "uneven" | "moving" | "already-scanned" | "one-color"; progress: 0; detail?: string }
  | { ok: true; progress: number; ready: boolean; center: Color };

const MAX_SPREAD = 7; // cell unevenness (Lab units) still accepted as one sticker
const MAX_COLOR_DISTANCE = 30; // loose: lighting varies a lot; the other checks do the real filtering
const MIN_LIGHTNESS = 14; // darker cells are plastic, shadow or background, not a sticker
const MAX_MOTION = 5; // frame-to-frame change (ΔE) still counted as steady

export class AutoCapture {
  private prev: { t: number; labs: Lab[] } | null = null;
  private steadySince: number | null = null;

  reset() {
    this.prev = null;
    this.steadySince = null;
  }

  /**
   * @param t        timestamp (ms)
   * @param sample   current grid sample
   * @param scannedCenters centers of faces captured so far
   */
  update(t: number, sample: GridSample, scannedCenters: readonly RGB[]): FrameVerdict {
    const labs = sample.colors.map(rgbToLab);
    const motion = this.prev ? Math.max(...labs.map((l, i) => deltaE2000(l, this.prev!.labs[i], 2))) : Infinity;
    // compare against a frame ~100ms old so slow drifts still count as motion
    if (!this.prev || t - this.prev.t > 100) this.prev = { t, labs };

    const guesses = sample.colors.map((c) => guessColor(c));
    if (guesses.some((g) => g.distance > MAX_COLOR_DISTANCE) || labs.some((l) => l[0] < MIN_LIGHTNESS)) {
      return this.fail("no-face");
    }
    // The center may still show the edge of a logo, so it gets more slack.
    if (sample.spread.some((s, i) => s > (i === 4 ? MAX_SPREAD * 1.6 : MAX_SPREAD))) return this.fail("uneven");

    const scanned = alreadyScanned(labs[4], scannedCenters);
    if (scanned) return this.fail("already-scanned");

    const distinct = new Set(guesses.map((g) => g.color)).size;
    const chroma = Math.hypot(labs[4][1], labs[4][2]);
    // A one-color, colorless face could just as well be a wall: leave that to a manual capture.
    if (distinct < 2 && chroma < 20) return this.fail("one-color");

    if (motion > MAX_MOTION) return this.fail("moving");
    this.steadySince ??= t;
    const progress = Math.min(1, (t - this.steadySince) / STEADY_MS);
    return { ok: true, progress, ready: progress >= 1, center: guesses[4].color };
  }

  private fail(reason: Exclude<FrameVerdict, { ok: true }>["reason"]): FrameVerdict {
    this.steadySince = null;
    return { ok: false, reason, progress: 0 };
  }
}

/** The live center matches a scanned face clearly better than any other one. */
export function alreadyScanned(center: Lab, scannedCenters: readonly RGB[]): boolean {
  const d = scannedCenters.map((c) => deltaE2000(center, rgbToLab(c), 2)).sort((a, b) => a - b);
  if (!d.length || d[0] > 8) return false;
  return d.length === 1 || d[1] > d[0] * 2;
}

export const VERDICT_TEXT: Record<Exclude<FrameVerdict, { ok: true }>["reason"], string> = {
  "no-face": "Fill the grid with one face of the cube.",
  uneven: "Line the stickers up with the grid (and keep fingers off the face).",
  moving: "Hold still…",
  "already-scanned": "Already scanned. Show another face.",
  "one-color": "One-color face: press Capture to take it.",
};
