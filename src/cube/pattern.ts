/**
 * Conversion between the sticker model (CubeState) and cubing.js's piece model
 * (KPattern), plus physical validation of a sticker state.
 *
 * cubing.js 3x3x3 orbits (Reid order):
 *   EDGES   (12, 2 orientations): UF UR UB UL DF DR DB DL FR FL BR BL
 *   CORNERS (8, 3 orientations):  UFR URB UBL ULF DRF DFL DLB DBR
 *   CENTERS (6, orientation ignored): U L F R B D
 *
 * A pattern stores, per slot, which piece sits there and its orientation.
 * Orientation o means: the piece's sticker i is shown at slot sticker (i - o) mod n,
 * where stickers are listed in the order of the slot/piece name. This convention
 * is verified against cubing.js's own move definitions in pattern.test.ts.
 */
import { KPattern, KTransformation, type KPuzzle } from "cubing/kpuzzle";
import { cube3x3x3 } from "cubing/puzzles";
import {
  FACES,
  WESTERN_SCHEME,
  cubiePosition,
  invertScheme,
  stickerIndexAt,
  type Color,
  type ColorScheme,
  type CubeState,
  type Face,
} from "./model";

export const EDGE_SLOTS = ["UF", "UR", "UB", "UL", "DF", "DR", "DB", "DL", "FR", "FL", "BR", "BL"];
export const CORNER_SLOTS = ["UFR", "URB", "UBL", "ULF", "DRF", "DFL", "DLB", "DBR"];
export const CENTER_SLOTS: Face[] = ["U", "L", "F", "R", "B", "D"];

type StickerRef = { face: Face; index: number };

/** For each slot, the sticker locations in name order. */
function slotStickers(name: string): StickerRef[] {
  const faces = [...name] as Face[];
  const pos = cubiePosition(faces);
  return faces.map((face) => ({ face, index: stickerIndexAt(face, pos) }));
}
const EDGE_STICKERS = EDGE_SLOTS.map(slotStickers);
const CORNER_STICKERS = CORNER_SLOTS.map(slotStickers);

let kpuzzlePromise: Promise<KPuzzle> | null = null;
export function getKPuzzle(): Promise<KPuzzle> {
  return (kpuzzlePromise ??= cube3x3x3.kpuzzle());
}

// ---------------------------------------------------------------------------
// KPattern -> CubeState
// ---------------------------------------------------------------------------

export function patternToState(pattern: KPattern, scheme: ColorScheme = WESTERN_SCHEME): CubeState {
  const s = {} as Record<Face, Color[]>;
  for (const f of FACES) s[f] = Array(9);
  const d = pattern.patternData;

  const placeOrbit = (names: string[], stickers: StickerRef[][], orbit: string, n: number) => {
    const { pieces, orientation } = d[orbit];
    for (let slot = 0; slot < names.length; slot++) {
      const pieceFaces = [...names[pieces[slot]]] as Face[];
      const o = orientation[slot];
      for (let i = 0; i < n; i++) {
        const ref = stickers[slot][(i - o + n) % n];
        s[ref.face][ref.index] = scheme[pieceFaces[i]];
      }
    }
  };
  placeOrbit(EDGE_SLOTS, EDGE_STICKERS, "EDGES", 2);
  placeOrbit(CORNER_SLOTS, CORNER_STICKERS, "CORNERS", 3);

  const centers = d["CENTERS"].pieces;
  CENTER_SLOTS.forEach((slotFace, slot) => {
    s[slotFace][4] = scheme[CENTER_SLOTS[centers[slot]]];
  });
  return s;
}

// ---------------------------------------------------------------------------
// CubeState -> KPattern (with validation)
// ---------------------------------------------------------------------------

export type ValidationIssue =
  | { kind: "color-count"; color: Color; count: number }
  | { kind: "unknown-color"; face: Face; index: number }
  | { kind: "centers"; message: string }
  | { kind: "impossible-piece"; slot: string; colors: Color[] }
  | { kind: "duplicate-piece"; piece: string; slots: string[] }
  | { kind: "twisted-corner" }
  | { kind: "flipped-edge" }
  | { kind: "parity" };

export type ParseResult =
  | { ok: true; pattern: KPattern }
  | { ok: false; issues: ValidationIssue[] };

export function describeIssue(issue: ValidationIssue): string {
  switch (issue.kind) {
    case "color-count":
      return `There are ${issue.count} ${issue.color} stickers (expected 9).`;
    case "unknown-color":
      return `Sticker ${issue.face}${issue.index} has a color that is not in the color scheme.`;
    case "centers":
      return issue.message;
    case "impossible-piece":
      return `The ${issue.slot} piece has colors ${issue.colors.join("/")}, which no real piece has.`;
    case "duplicate-piece":
      return `The ${issue.piece} piece appears more than once (at ${issue.slots.join(", ")}).`;
    case "twisted-corner":
      return "One corner is twisted in place. This can't happen by turning; the corner was popped out or a sticker is misread.";
    case "flipped-edge":
      return "One edge is flipped in place. This can't happen by turning; an edge was popped out or a sticker is misread.";
    case "parity":
      return "Two pieces are swapped. This can't happen by turning; pieces were reassembled or stickers are misread.";
  }
}

/** All 24 whole-cube orientations, as rotation algs. */
const ROTATIONS = ["", "y", "y2", "y'"].flatMap((yr) =>
  ["", "x", "x2", "x'", "z", "z'"].map((r) => `${r} ${yr}`.trim()),
);

function permutationParity(perm: number[]): number {
  const seen = new Array(perm.length).fill(false);
  let parity = 0;
  for (let i = 0; i < perm.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = perm[j]) {
      seen[j] = true;
      len++;
    }
    parity ^= (len - 1) & 1;
  }
  return parity;
}

/**
 * Converts a sticker state into a cubing.js KPattern, checking that it is a
 * state a real cube can reach by turning (any whole-cube orientation allowed).
 */
export function stateToPattern(
  kpuzzle: KPuzzle,
  state: CubeState,
  scheme: ColorScheme = WESTERN_SCHEME,
): ParseResult {
  const issues: ValidationIssue[] = [];
  const faceOf = invertScheme(scheme);

  // 1. Color counts.
  const counts = new Map<Color, number>();
  for (const f of FACES) {
    if (state[f]?.length !== 9) {
      return { ok: false, issues: [{ kind: "centers", message: `Face ${f} must have exactly 9 stickers.` }] };
    }
    state[f].forEach((c, i) => {
      if (!(c in faceOf)) issues.push({ kind: "unknown-color", face: f, index: i });
      counts.set(c, (counts.get(c) ?? 0) + 1);
    });
  }
  for (const f of FACES) {
    const c = scheme[f];
    if ((counts.get(c) ?? 0) !== 9) issues.push({ kind: "color-count", color: c, count: counts.get(c) ?? 0 });
  }
  if (issues.length) return { ok: false, issues };

  // 2. Pieces.
  const readOrbit = (names: string[], stickers: StickerRef[][], n: number) => {
    const pieces: number[] = [];
    const orientation: number[] = [];
    const whereFound = new Map<number, string[]>();
    for (let slot = 0; slot < names.length; slot++) {
      const colors = stickers[slot].map((r) => state[r.face][r.index]);
      const faces = colors.map((c) => faceOf[c]);
      let found = -1;
      let foundO = 0;
      for (let p = 0; p < names.length && found < 0; p++) {
        const pf = names[p];
        for (let o = 0; o < n; o++) {
          // piece sticker i is at slot sticker (i - o) mod n
          if ([...pf].every((ch, i) => faces[(i - o + n) % n] === ch)) {
            found = p;
            foundO = o;
            break;
          }
        }
      }
      if (found < 0) {
        issues.push({ kind: "impossible-piece", slot: names[slot], colors });
        pieces.push(0);
        orientation.push(0);
        continue;
      }
      pieces.push(found);
      orientation.push(foundO);
      whereFound.set(found, [...(whereFound.get(found) ?? []), names[slot]]);
    }
    for (const [p, slots] of whereFound) {
      if (slots.length > 1) issues.push({ kind: "duplicate-piece", piece: names[p], slots });
    }
    return { pieces, orientation };
  };
  const edges = readOrbit(EDGE_SLOTS, EDGE_STICKERS, 2);
  const corners = readOrbit(CORNER_SLOTS, CORNER_STICKERS, 3);

  // 3. Centers must be a rotation of the solved centers.
  const centerPieces = CENTER_SLOTS.map((f) => CENTER_SLOTS.indexOf(faceOf[state[f][4]]));
  if (new Set(centerPieces).size !== 6) {
    issues.push({ kind: "centers", message: "Each center must have a different color." });
  }
  if (issues.length) return { ok: false, issues };

  const solved = kpuzzle.defaultPattern();
  const rotation = ROTATIONS.find((r) =>
    solved.applyAlg(r).patternData["CENTERS"].pieces.every((p, i) => p === centerPieces[i]),
  );
  if (rotation === undefined) {
    return {
      ok: false,
      issues: [{ kind: "centers", message: "The centers are arranged in a way no real cube allows (mirror-image color scheme?)." }],
    };
  }

  const pattern = new KPattern(kpuzzle, {
    EDGES: edges,
    CORNERS: corners,
    CENTERS: {
      pieces: centerPieces,
      orientation: [0, 0, 0, 0, 0, 0],
      orientationMod: [1, 1, 1, 1, 1, 1],
    },
  });

  // 4. Reachability: undo the whole-cube rotation, then check the classic invariants.
  const upright = rotation ? pattern.applyAlg(invertRotation(rotation)) : pattern;
  const ud = upright.patternData;
  if (ud["CORNERS"].orientation.reduce((a, b) => a + b, 0) % 3 !== 0) issues.push({ kind: "twisted-corner" });
  if (ud["EDGES"].orientation.reduce((a, b) => a + b, 0) % 2 !== 0) issues.push({ kind: "flipped-edge" });
  if (permutationParity(ud["EDGES"].pieces) !== permutationParity(ud["CORNERS"].pieces)) {
    issues.push({ kind: "parity" });
  }
  if (issues.length) return { ok: false, issues };
  return { ok: true, pattern };
}

function invertRotation(alg: string): string {
  return alg
    .split(" ")
    .reverse()
    .map((m) => (m.endsWith("'") ? m.slice(0, -1) : m.endsWith("2") ? m : m + "'"))
    .join(" ");
}

/** The transformation that takes a solved cube to `pattern` (what TwistyPlayer's setup accepts). */
export function patternToTransformation(pattern: KPattern): KTransformation {
  const data: Record<string, { permutation: number[]; orientationDelta: number[] }> = {};
  for (const [orbit, od] of Object.entries(pattern.patternData)) {
    data[orbit] = { permutation: [...od.pieces], orientationDelta: [...od.orientation] };
  }
  return new KTransformation(pattern.kpuzzle, data);
}

/** Pure helper: apply an alg to a sticker state without any UI. */
export async function applyAlgToState(
  state: CubeState,
  alg: string,
  scheme: ColorScheme = WESTERN_SCHEME,
): Promise<CubeState> {
  const kpuzzle = await getKPuzzle();
  const parsed = stateToPattern(kpuzzle, state, scheme);
  if (!parsed.ok) throw new Error(parsed.issues.map(describeIssue).join(" "));
  return patternToState(parsed.pattern.applyAlg(alg), scheme);
}


const pieceTables = new WeakMap<ColorScheme, Map<string, number>>();
function pieceTable(scheme: ColorScheme): Map<string, number> {
  let t = pieceTables.get(scheme);
  if (!t) {
    t = new Map();
    // Every cyclic rotation of each real piece's color sequence -> piece id (edges 0..11, corners 12..19).
    const add = (names: string[], offset: number) =>
      names.forEach((name, p) => {
        const cols = [...name].map((f) => scheme[f as Face]);
        for (let o = 0; o < cols.length; o++) t!.set([...cols.slice(o), ...cols.slice(0, o)].join(","), offset + p);
      });
    add(EDGE_SLOTS, 0);
    add(CORNER_SLOTS, 12);
    pieceTables.set(scheme, t);
  }
  return t;
}

/**
 * Fast necessary check: every edge and corner shows a real piece (right colors,
 * right handedness) and no piece appears twice. Much cheaper than stateToPattern,
 * so it is used to prune searches before full validation.
 */
export function piecesLookReal(state: CubeState, scheme: ColorScheme = WESTERN_SCHEME): boolean {
  const table = pieceTable(scheme);
  let seen = 0;
  for (const stickers of [EDGE_STICKERS, CORNER_STICKERS]) {
    for (const slot of stickers) {
      const p = table.get(slot.map((r) => state[r.face][r.index]).join(","));
      if (p === undefined || seen & (1 << p)) return false;
      seen |= 1 << p;
    }
  }
  return true;
}
