/**
 * Fast sticker-level cube engine for searches and lesson logic.
 *
 * A `Flat` state is 54 colors: face order U R F D L B, 9 stickers each (same
 * layout as CubeState). Every move is a precomputed permutation derived from
 * 3D geometry, so applying one is a single array shuffle. Verified against
 * cubing.js in facelets.test.ts.
 */
import { Alg, Move } from "cubing/alg";
import {
  FACES,
  FACE_NORMAL,
  cubiePosition,
  stickerIndexAt,
  stickerPosition,
  type Color,
  type CubeState,
  type Face,
  type Vec3,
} from "./model";

export type Flat = Color[];

export const idx = (face: Face, i: number) => FACES.indexOf(face) * 9 + i;

export function toFlat(s: CubeState): Flat {
  return FACES.flatMap((f) => [...s[f]]);
}
export function fromFlat(flat: readonly Color[]): CubeState {
  const s = {} as Record<Face, Color[]>;
  FACES.forEach((f, fi) => (s[f] = flat.slice(fi * 9, fi * 9 + 9)));
  return s;
}

// ---------------------------------------------------------------------------
// Move permutations from geometry
// ---------------------------------------------------------------------------

function rotateCW(v: Vec3, axis: Vec3): Vec3 {
  // -90deg around axis: clockwise when looking at the face the axis points to
  const dot = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const cross: Vec3 = [
    axis[1] * v[2] - axis[2] * v[1],
    axis[2] * v[0] - axis[0] * v[2],
    axis[0] * v[1] - axis[1] * v[0],
  ];
  return [dot * axis[0] - cross[0], dot * axis[1] - cross[1], dot * axis[2] - cross[2]];
}
const faceOfNormal = (n: Vec3) => FACES.find((f) => FACE_NORMAL[f].every((x, i) => x === n[i]))!;

/** dest[src]: where the sticker at `src` goes after one clockwise quarter turn. */
function quarterTurn(axisFace: Face, layers: number[]): number[] {
  const axis = FACE_NORMAL[axisFace];
  const dest = Array.from({ length: 54 }, (_, i) => i);
  FACES.forEach((f, fi) => {
    for (let i = 0; i < 9; i++) {
      const pos = stickerPosition(f, i);
      const layer = pos[0] * axis[0] + pos[1] * axis[1] + pos[2] * axis[2];
      if (!layers.includes(layer)) continue;
      const nf = faceOfNormal(rotateCW(FACE_NORMAL[f], axis));
      dest[fi * 9 + i] = idx(nf, stickerIndexAt(nf, rotateCW(pos, axis)));
    }
  });
  return dest;
}

const FAMILIES: Record<string, [Face, number[]]> = {
  U: ["U", [1]], D: ["D", [1]], R: ["R", [1]], L: ["L", [1]], F: ["F", [1]], B: ["B", [1]],
  Uw: ["U", [1, 0]], Dw: ["D", [1, 0]], Rw: ["R", [1, 0]], Lw: ["L", [1, 0]], Fw: ["F", [1, 0]], Bw: ["B", [1, 0]],
  u: ["U", [1, 0]], d: ["D", [1, 0]], r: ["R", [1, 0]], l: ["L", [1, 0]], f: ["F", [1, 0]], b: ["B", [1, 0]],
  M: ["L", [0]], E: ["D", [0]], S: ["F", [0]],
  x: ["R", [1, 0, -1]], y: ["U", [1, 0, -1]], z: ["F", [1, 0, -1]],
};

/** gather[i] = which old sticker ends up at i, for amounts 1, 2, 3. */
const GATHER = new Map<string, number[][]>();
for (const [fam, [face, layers]] of Object.entries(FAMILIES)) {
  const dest = quarterTurn(face, layers);
  const g1 = Array<number>(54);
  dest.forEach((d, s) => (g1[d] = s));
  const g2 = g1.map((s) => g1[s]);
  const g3 = g2.map((s) => g1[s]);
  GATHER.set(fam, [g1, g2, g3]);
}

function gatherFor(move: Move): number[] {
  if (move.innerLayer != null || move.outerLayer != null) throw new Error(`Unsupported move: ${move}`);
  const perms = GATHER.get(move.family);
  if (!perms) throw new Error(`Unsupported move: ${move}`);
  const a = (((move.amount % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  return a === 0 ? IDENTITY : perms[a - 1];
}
const IDENTITY = Array.from({ length: 54 }, (_, i) => i);

const algCache = new Map<string, number[][]>();
function compile(alg: string): number[][] {
  let c = algCache.get(alg);
  if (!c) {
    c = [...new Alg(alg).experimentalLeafMoves()].map(gatherFor);
    algCache.set(alg, c);
  }
  return c;
}

export function applyGather(s: readonly Color[], g: readonly number[]): Flat {
  const out = new Array<Color>(54);
  for (let i = 0; i < 54; i++) out[i] = s[g[i]];
  return out;
}

export function applyAlg(s: readonly Color[], alg: string): Flat {
  let cur = s as Flat;
  for (const g of compile(alg)) cur = applyGather(cur, g);
  return cur;
}

export function invertAlg(alg: string): string {
  return new Alg(alg).invert().toString();
}

/** Single-face-turn permutations, for searches. */
export const FACE_TURNS = (["U", "D", "R", "L", "F", "B"] as const).flatMap((f) =>
  ["", "2", "'"].map((suffix) => ({ name: f + suffix, face: f, gather: compile(f + suffix)[0] })),
);

// ---------------------------------------------------------------------------
// Piece positions
// ---------------------------------------------------------------------------

export interface PiecePos {
  /** e.g. "UF", "DFR" (same names/order as cubing.js) */
  name: string;
  faces: Face[];
  /** flat sticker indices, in `faces` order */
  stickers: number[];
}

function piecePos(name: string): PiecePos {
  const faces = [...name] as Face[];
  const pos = cubiePosition(faces);
  return { name, faces, stickers: faces.map((f) => idx(f, stickerIndexAt(f, pos))) };
}
export const EDGES = ["UF", "UR", "UB", "UL", "DF", "DR", "DB", "DL", "FR", "FL", "BR", "BL"].map(piecePos);
export const CORNERS = ["UFR", "URB", "UBL", "ULF", "DRF", "DFL", "DLB", "DBR"].map(piecePos);
export const center = (s: readonly Color[], f: Face): Color => s[idx(f, 4)];

export const colorsAt = (s: readonly Color[], p: PiecePos): Color[] => p.stickers.map((i) => s[i]);

/** Finds where the piece with exactly these colors currently is. */
export function findPiece(s: readonly Color[], colors: readonly Color[]): PiecePos | undefined {
  const list = colors.length === 2 ? EDGES : CORNERS;
  return list.find((p) => {
    const cs = colorsAt(s, p);
    return cs.length === colors.length && colors.every((c) => cs.includes(c));
  });
}
