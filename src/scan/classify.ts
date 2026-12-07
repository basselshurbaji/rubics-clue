/**
 * Turns 54 measured sticker colors into a CubeState, with per-sticker confidence.
 *
 * 0. The user shows the 6 faces in any order and any rotation. Which capture
 *    is which face is decided from all 6 centers together.
 * 1. The 6 centers are then color references from *this* cube in *this* light.
 * 2. Every sticker is matched to a color by minimum total CIEDE2000 distance,
 *    under the constraint that each color is used exactly 9 times (Hungarian
 *    algorithm).
 * 3. Each face is a separate photo with its own exposure and white balance, so
 *    we estimate a per-photo gain (per linear-RGB channel) from the matched
 *    stickers, re-estimate the color references, and match again until stable.
 * 4. Which way each face was held is found by trying all 4^6 rotations and
 *    keeping the ones that form a physically real cube.
 * 5. If nothing is valid, we try the most likely small corrections (two
 *    doubtful stickers swapped, two similar face colors confused).
 */
import type { KPuzzle } from "cubing/kpuzzle";
import { FACES, WESTERN_SCHEME, cloneState, type Color, type ColorScheme, type CubeState, type Face } from "../cube/model";
import { describeIssue, piecesLookReal, stateToPattern } from "../cube/pattern";
import { deltaE2000, linearToLab, median3, rgbToLab, rgbToLinear, type Lab, type Linear, type RGB } from "./color";
import { hungarian } from "./hungarian";

/** Measured sRGB color of each sticker, same layout as CubeState. */
export type FaceSamples = Readonly<Record<Face, readonly RGB[]>>;
export type Confidence = Record<Face, number[]>;

/** Below this a sticker is flagged as "please check". 0 = coin flip, 1 = certain. */
export const LOW_CONFIDENCE = 0.2;

/** Lightness counts less than hue/chroma: exposure varies between the 6 captures. */
const dist = (a: Lab, b: Lab) => deltaE2000(a, b, 2);

export interface Classification {
  state: CubeState;
  confidence: Confidence;
  refs: Record<Color, Lab>;
  /** Lighting-corrected Lab of every sticker, in STICKERS order (U0..U8, R0..). */
  labs: Lab[];
}


type StickerId = { face: Face; index: number };
const STICKERS: StickerId[] = FACES.flatMap((face) => Array.from({ length: 9 }, (_, index) => ({ face, index })));

function confidenceFor(sample: Lab, color: Color, refs: Record<Color, Lab>): number {
  const d1 = dist(sample, refs[color]);
  let d2 = Infinity;
  for (const c of Object.keys(refs) as Color[]) if (c !== color) d2 = Math.min(d2, dist(sample, refs[c]));
  return Math.max(0, Math.min(1, (d2 - d1) / (d2 + d1 + 1e-6)));
}

export function classify(samples: FaceSamples, scheme: ColorScheme = WESTERN_SCHEME): Classification {
  const colors = FACES.map((f) => scheme[f]);
  const lin = {} as Record<Face, Linear[]>;
  for (const f of FACES) lin[f] = samples[f].map(rgbToLinear);

  // Per-capture camera gain (exposure x white balance), per linear-RGB channel.
  const gains = {} as Record<Face, [number, number, number]>;
  for (const f of FACES) gains[f] = [1, 1, 1];
  // Color references in linear RGB, seeded from the centers.
  const refs = {} as Record<Color, Linear>;
  for (const f of FACES) refs[scheme[f]] = lin[f][4];

  const corrected = (face: Face, index: number): Linear => {
    const v = lin[face][index];
    const g = gains[face];
    return [v[0] / g[0], v[1] / g[1], v[2] / g[2]];
  };

  let assigned: Color[] = [];
  let labs: Lab[] = [];
  let refLabs = {} as Record<Color, Lab>;
  for (let iter = 0; iter < 8; iter++) {
    labs = STICKERS.map(({ face, index }) => linearToLab(corrected(face, index)));
    refLabs = {} as Record<Color, Lab>;
    for (const c of colors) refLabs[c] = linearToLab(refs[c]);

    // 54 x 54 cost matrix: column k -> color colors[floor(k / 9)]
    const cost = STICKERS.map(({ face, index }, i) =>
      Array.from({ length: 54 }, (_, k) => {
        const color = colors[Math.floor(k / 9)];
        if (index === 4) return color === scheme[face] ? 0 : 1e6; // centers are known
        return dist(labs[i], refLabs[color]);
      }),
    );
    const next = hungarian(cost).map((k) => colors[Math.floor(k / 9)]);
    const stable = next.every((c, i) => c === assigned[i]);
    assigned = next;
    if (stable && iter > 0) break;

    // Re-estimate each capture's gain from its 9 stickers (least squares per channel)...
    for (const f of FACES) {
      for (let ch = 0; ch < 3; ch++) {
        let num = 0;
        let den = 0;
        for (let i = 0; i < 9; i++) {
          const r = refs[assigned[FACES.indexOf(f) * 9 + i]][ch];
          num += lin[f][i][ch] * r;
          den += r * r;
        }
        gains[f][ch] = den > 0 ? num / den : 1;
      }
    }
    // ...anchor gains so they average to 1 (the overall scale is arbitrary)...
    for (let ch = 0; ch < 3; ch++) {
      const mean = FACES.reduce((s, f) => s + gains[f][ch], 0) / 6;
      for (const f of FACES) gains[f][ch] /= mean;
    }
    // ...and each color's reference from its matched, corrected stickers.
    for (const c of colors) {
      refs[c] = median3(STICKERS.filter((_, i) => assigned[i] === c).map(({ face, index }) => corrected(face, index)));
    }
  }

  const state = {} as Record<Face, Color[]>;
  const confidence = {} as Confidence;
  for (const f of FACES) {
    state[f] = Array(9);
    confidence[f] = Array(9);
  }
  STICKERS.forEach(({ face, index }, i) => {
    state[face][index] = assigned[i];
    confidence[face][index] = index === 4 ? 1 : confidenceFor(labs[i], assigned[i], refLabs);
  });
  return { state, confidence, refs: refLabs, labs };
}

/** Rotates a face's 9 entries 90deg clockwise `turns` times (center stays). */
export function rotateFace<T>(stickers: readonly T[], turns: number): T[] {
  let s = [...stickers];
  for (let t = 0; t < ((turns % 4) + 4) % 4; t++) {
    s = Array.from({ length: 9 }, (_, i) => s[(2 - (i % 3)) * 3 + Math.floor(i / 3)]);
  }
  return s;
}

// ---------------------------------------------------------------------------
// Face identification: which capture shows which face.
// ---------------------------------------------------------------------------

/** Rough webcam appearance of each color in neutral light. Only a starting point. */
export const TYPICAL_CAMERA_RGB: Record<Color, RGB> = {
  white: [196, 202, 206],
  yellow: [205, 196, 48],
  green: [24, 146, 86],
  blue: [22, 72, 158],
  red: [168, 28, 38],
  orange: [222, 96, 32],
};
const TYPICAL_LAB = Object.fromEntries(
  (Object.keys(TYPICAL_CAMERA_RGB) as Color[]).map((c) => [c, rgbToLab(TYPICAL_CAMERA_RGB[c])]),
) as Record<Color, Lab>;

/** Nearest typical color of one sample, optionally restricted to `among`. */
export function guessColor(rgb: RGB, among: readonly Color[] = Object.keys(TYPICAL_LAB) as Color[]): { color: Color; distance: number } {
  const lab = rgbToLab(rgb);
  let best = { color: among[0], distance: Infinity };
  for (const c of among) {
    const d = dist(lab, TYPICAL_LAB[c]);
    if (d < best.distance) best = { color: c, distance: d };
  }
  return best;
}

/**
 * Assigns each of the 6 captures to a face using all 6 centers together
 * (each color exactly once), which is far more robust than judging each
 * photo alone. Works with fewer than 6 captures (each still gets a distinct
 * face). Returns the best assignment first, then plausible alternatives (two
 * faces swapped) in order of likelihood.
 */
export function identifyFaces(centers: readonly RGB[], scheme: ColorScheme = WESTERN_SCHEME): Face[][] {
  const n = centers.length;
  if (n === 0) return [[]];
  const labs = centers.map(rgbToLab);
  const cost = labs.map((l) => FACES.map((f) => dist(l, TYPICAL_LAB[scheme[f]])));
  // Fewer than 6 captures (while scanning): pad with free rows so each capture still gets a distinct face.
  const padded = [...cost, ...Array.from({ length: 6 - n }, () => FACES.map(() => 0))];
  const best = hungarian(padded).slice(0, n).map((k) => FACES[k]);
  const total = (as: Face[]) => as.reduce((s, f, i) => s + cost[i][FACES.indexOf(f)], 0);
  const swaps: { faces: Face[]; cost: number }[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const f = [...best];
      [f[i], f[j]] = [f[j], f[i]];
      swaps.push({ faces: f, cost: total(f) });
    }
  swaps.sort((x, y) => x.cost - y.cost);
  return [best, ...swaps.map((x) => x.faces)];
}

// ---------------------------------------------------------------------------
// Orientation search: which way each face was held.
// ---------------------------------------------------------------------------

interface Oriented {
  state: CubeState;
  /** Quarter turns applied to each face (clockwise) to get the canonical layout. */
  rotations: Record<Face, number>;
}

/**
 * Tries all 4^6 ways the faces could have been rotated and returns every
 * distinct physically valid cube, fewest rotations first. Usually exactly one.
 */
export function searchOrientations(kpuzzle: KPuzzle, state: CubeState, scheme: ColorScheme = WESTERN_SCHEME): Oriented[] {
  const rotated = {} as Record<Face, Color[][]>;
  for (const f of FACES) rotated[f] = [0, 1, 2, 3].map((t) => rotateFace(state[f], t));
  const found = new Map<string, Oriented & { cost: number }>();
  for (let combo = 0; combo < 4096; combo++) {
    const rotations = {} as Record<Face, number>;
    const s = {} as Record<Face, Color[]>;
    let cost = 0;
    FACES.forEach((f, i) => {
      const t = (combo >> (2 * i)) & 3;
      rotations[f] = t;
      s[f] = rotated[f][t];
      cost += t === 0 ? 0 : t === 2 ? 2 : 1;
    });
    if (!piecesLookReal(s, scheme)) continue;
    const key = FACES.map((f) => s[f].join(",")).join("|");
    const prev = found.get(key);
    if (prev && prev.cost <= cost) continue;
    if (!prev && !stateToPattern(kpuzzle, s, scheme).ok) continue;
    found.set(key, { state: s, rotations, cost });
  }
  return [...found.values()].sort((a, b) => a.cost - b.cost);
}

// ---------------------------------------------------------------------------
// Full analysis of 6 captures in any order and any rotation.
// ---------------------------------------------------------------------------

export interface ScanResult {
  state: CubeState;
  confidence: Confidence;
  /** Camera color per sticker, aligned with `state` (for showing the user what was seen). */
  measured: Record<Face, RGB[]>;
  /** Which face each capture turned out to be. */
  faceOfCapture: Face[];
  valid: boolean;
  /** Human-readable reasons the state is impossible (empty when valid). */
  problems: string[];
  /** Set when a correction or a guess between alternatives was made; the user should confirm. */
  autoFix: string | null;
  /** Valid, unambiguous, no auto-fix, and every sticker above LOW_CONFIDENCE. Safe to apply without review. */
  confident: boolean;
  lowConfidence: { face: Face; index: number }[];
}

export function analyzeCaptures(
  kpuzzle: KPuzzle,
  captures: readonly (readonly RGB[])[],
  scheme: ColorScheme = WESTERN_SCHEME,
): ScanResult {
  if (captures.length !== 6) throw new Error("Need exactly 6 captures");
  const assignments = identifyFaces(captures.map((c) => c[4]), scheme);

  let fallback: ScanResult | null = null;
  // Try the most likely face assignment first; alternatives only if it can't make a valid cube.
  for (const [ai, faces] of assignments.entries()) {
    if (ai > 6) break;
    const samples = {} as Record<Face, RGB[]>;
    faces.forEach((f, i) => (samples[f] = [...captures[i]]));
    const cls = classify(samples, scheme);

    const finish = (o: Oriented, autoFix: string | null, extraDoubt: StickerId[] = []): ScanResult => {
      const confidence = {} as Confidence;
      const measured = {} as Record<Face, RGB[]>;
      for (const f of FACES) {
        confidence[f] = rotateFace(cls.confidence[f], o.rotations[f]);
        measured[f] = rotateFace(samples[f], o.rotations[f]);
      }
      for (const d of extraDoubt) confidence[d.face][d.index] = 0;
      const lowConfidence = STICKERS.filter(({ face, index }) => confidence[face][index] < LOW_CONFIDENCE);
      const swapped = ai > 0 ? "Two face colors were hard to tell apart (e.g. red/orange); please check. " : "";
      const note = (swapped + (autoFix ?? "")).trim() || null;
      return {
        state: o.state,
        confidence,
        measured,
        faceOfCapture: faces,
        valid: true,
        problems: [],
        autoFix: note,
        confident: !note && lowConfidence.length === 0,
        lowConfidence,
      };
    };

    const options = searchOrientations(kpuzzle, cls.state, scheme);
    if (options.length === 1) return finish(options[0], null);
    if (options.length > 1) {
      // Pick the one closest to how we suggested holding the cube, and ask the user to check
      // the faces whose rotation is in doubt (outlined in the review).
      const unsure = FACES.filter((f) => options.some((o) => o.rotations[f] !== options[0].rotations[f]));
      const touched = unsure.flatMap((face) => [0, 1, 2, 3, 5, 6, 7, 8].map((index) => ({ face, index })));
      const names = unsure.map((f) => scheme[f]).join(" and ");
      return finish(options[0], `The ${names} face could be turned more than one way and still make a valid cube. Check it against your cube.`, touched);
    }

    // No orientation works: try swapping two doubtful stickers.
    const repair = findRepair(kpuzzle, cls, scheme);
    if (repair) return finish(repair.oriented, repair.description, repair.touched);

    if (!fallback) {
      const issues = stateToPattern(kpuzzle, cls.state, scheme);
      fallback = {
        state: cls.state,
        confidence: cls.confidence,
        measured: samples,
        faceOfCapture: faces,
        valid: false,
        problems: issues.ok ? [] : issues.issues.map(describeIssue),
        autoFix: null,
        confident: false,
        lowConfidence: STICKERS.filter(({ face, index }) => cls.confidence[face][index] < LOW_CONFIDENCE),
      };
    }
  }
  return fallback!;
}

function findRepair(
  kpuzzle: KPuzzle,
  cls: Classification,
  scheme: ColorScheme,
): { oriented: Oriented; description: string; touched: StickerId[] } | null {
  const { state, confidence, refs, labs } = cls;
  const d = (st: StickerId, c: Color) => dist(labs[FACES.indexOf(st.face) * 9 + st.index], refs[c]);
  const doubtful = STICKERS.filter(({ index }) => index !== 4)
    .sort((a, b) => confidence[a.face][a.index] - confidence[b.face][b.index])
    .slice(0, 10);
  const candidates: { a: StickerId; b: StickerId; cost: number }[] = [];
  for (let i = 0; i < doubtful.length; i++)
    for (let j = i + 1; j < doubtful.length; j++) {
      const a = doubtful[i];
      const b = doubtful[j];
      const ca = state[a.face][a.index];
      const cb = state[b.face][b.index];
      if (ca !== cb) candidates.push({ a, b, cost: d(a, cb) + d(b, ca) - d(a, ca) - d(b, cb) });
    }
  candidates.sort((x, y) => x.cost - y.cost);
  for (const { a, b } of candidates.slice(0, 20)) {
    const s = cloneState(state);
    const ca = s[a.face][a.index];
    s[a.face][a.index] = s[b.face][b.index];
    s[b.face][b.index] = ca;
    const options = searchOrientations(kpuzzle, s, scheme);
    if (options.length) {
      const o = options[0];
      // `touched` must be expressed in the rotated (final) layout.
      const where = (st: StickerId): StickerId => {
        const idx = rotateFace(Array.from({ length: 9 }, (_, k) => k), o.rotations[st.face]).indexOf(st.index);
        return { face: st.face, index: idx };
      };
      return {
        oriented: o,
        description: `Two stickers were ambiguous (${s[a.face][a.index]}/${ca}) and were corrected.`,
        touched: [where(a), where(b)],
      };
    }
  }
  return null;
}
