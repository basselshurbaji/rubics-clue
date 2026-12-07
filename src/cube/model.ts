/**
 * Cube state model.
 *
 * A cube state is described by its 54 visible stickers, grouped by face.
 * This is the format a camera scanner produces and what a person can "see",
 * and it converts losslessly to/from the piece-based model (KPattern) that
 * cubing.js uses for rendering and move application.
 *
 * Sticker layout per face (index 0..8, row-major), using the standard
 * "unfolded net" convention (same as Kociemba facelet strings):
 *
 *               +--------+
 *               | U      |   U: looking down at the top, Back edge at the top of the grid
 *               | 0 1 2  |
 *               | 3 4 5  |
 *               | 6 7 8  |
 *      +--------+--------+--------+--------+
 *      | L      | F      | R      | B      |   L/F/R/B: looking straight at the face,
 *      | 0 1 2  | 0 1 2  | 0 1 2  | 0 1 2  |   Up face at the top of the grid
 *      | 3 4 5  | 3 4 5  | 3 4 5  | 3 4 5  |
 *      | 6 7 8  | 6 7 8  | 6 7 8  | 6 7 8  |
 *      +--------+--------+--------+--------+
 *               | D      |   D: looking up at the bottom, Front edge at the top of the grid
 *               | 0 1 2  |
 *               | 3 4 5  |
 *               | 6 7 8  |
 *               +--------+
 *
 * Index 4 of every face is the center sticker.
 */

export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];

export const COLORS = ["white", "yellow", "green", "blue", "red", "orange"] as const;
export type Color = (typeof COLORS)[number];

/** 9 stickers per face, row-major, see layout above. */
export type FaceStickers = readonly Color[];
export type CubeState = Readonly<Record<Face, FaceStickers>>;

/** Which color belongs to which face on a solved cube (held in the reference orientation). */
export type ColorScheme = Readonly<Record<Face, Color>>;

/** Standard "Western" scheme, used by WCA scramblers and almost all retail cubes. White top, green front. */
export const WESTERN_SCHEME: ColorScheme = {
  U: "white",
  D: "yellow",
  F: "green",
  B: "blue",
  R: "red",
  L: "orange",
};

export function solvedState(scheme: ColorScheme = WESTERN_SCHEME): CubeState {
  const s = {} as Record<Face, Color[]>;
  for (const f of FACES) s[f] = Array(9).fill(scheme[f]);
  return s;
}

export function cloneState(state: CubeState): Record<Face, Color[]> {
  const s = {} as Record<Face, Color[]>;
  for (const f of FACES) s[f] = [...state[f]];
  return s;
}

export function statesEqual(a: CubeState, b: CubeState): boolean {
  return FACES.every((f) => a[f].every((c, i) => c === b[f][i]));
}

// ---------------------------------------------------------------------------
// Facelet strings: 54 face letters in URFDLB order (the format used by
// Kociemba-style solvers, e.g. "UUUUUUUUURRRRRRRRRFFFFFFFFF...").
// ---------------------------------------------------------------------------

export function toFaceletString(state: CubeState, scheme: ColorScheme = WESTERN_SCHEME): string {
  const faceOfColor = invertScheme(scheme);
  return FACES.map((f) => state[f].map((c) => faceOfColor[c]).join("")).join("");
}

export function fromFaceletString(str: string, scheme: ColorScheme = WESTERN_SCHEME): CubeState {
  const clean = str.replace(/\s+/g, "").toUpperCase();
  if (!/^[URFDLB]{54}$/.test(clean)) {
    throw new Error("Facelet string must be exactly 54 characters of U, R, F, D, L, B");
  }
  const s = {} as Record<Face, Color[]>;
  FACES.forEach((f, fi) => {
    s[f] = [...clean.slice(fi * 9, fi * 9 + 9)].map((ch) => scheme[ch as Face]);
  });
  return s;
}

export function invertScheme(scheme: ColorScheme): Record<Color, Face> {
  const inv = {} as Record<Color, Face>;
  for (const f of FACES) inv[scheme[f]] = f;
  return inv;
}

// ---------------------------------------------------------------------------
// Geometry: every sticker has a cubie position (x, y, z in {-1, 0, 1}) and an
// outward normal. +x = R, +y = U, +z = F.
// ---------------------------------------------------------------------------

export type Vec3 = readonly [number, number, number];

export const FACE_NORMAL: Record<Face, Vec3> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

/** Cubie position of sticker `index` (0..8) on `face`. */
export function stickerPosition(face: Face, index: number): Vec3 {
  const r = Math.floor(index / 3);
  const c = index % 3;
  switch (face) {
    case "U":
      return [c - 1, 1, r - 1];
    case "D":
      return [c - 1, -1, 1 - r];
    case "F":
      return [c - 1, 1 - r, 1];
    case "B":
      return [1 - c, 1 - r, -1];
    case "R":
      return [1, 1 - r, 1 - c];
    case "L":
      return [-1, 1 - r, c - 1];
  }
}

/** Inverse of stickerPosition: which sticker of `face` sits on the cubie at `pos`. */
export function stickerIndexAt(face: Face, pos: Vec3): number {
  for (let i = 0; i < 9; i++) {
    const p = stickerPosition(face, i);
    if (p[0] === pos[0] && p[1] === pos[1] && p[2] === pos[2]) return i;
  }
  throw new Error(`No ${face} sticker at ${pos.join(",")}`);
}

/** Position of the cubie named by face letters, e.g. "UFR" -> [1, 1, 1]. */
export function cubiePosition(faces: readonly Face[]): Vec3 {
  const p = [0, 0, 0];
  for (const f of faces) {
    const n = FACE_NORMAL[f];
    for (let k = 0; k < 3; k++) p[k] += n[k];
  }
  return p as unknown as Vec3;
}
