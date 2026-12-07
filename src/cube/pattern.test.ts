import { describe, expect, it } from "vitest";
import { randomScrambleForEvent } from "cubing/scramble";
import {
  FACES,
  FACE_NORMAL,
  cloneState,
  fromFaceletString,
  solvedState,
  stickerIndexAt,
  stickerPosition,
  toFaceletString,
  type CubeState,
  type Face,
  type Vec3,
} from "./model";
import { getKPuzzle, patternToState, stateToPattern } from "./pattern";

/**
 * Independent reference simulator: physically rotates sticker positions in 3D.
 * Shares nothing with the cubing.js piece model, so agreement is meaningful.
 */
function rotateCW(v: Vec3, axis: Vec3): Vec3 {
  // Rotate -90deg around axis (clockwise when looking at the face): v' = (a.v)a - a x v
  const dot = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const cross: Vec3 = [
    axis[1] * v[2] - axis[2] * v[1],
    axis[2] * v[0] - axis[0] * v[2],
    axis[0] * v[1] - axis[1] * v[0],
  ];
  return [dot * axis[0] - cross[0], dot * axis[1] - cross[1], dot * axis[2] - cross[2]];
}
function faceOfNormal(n: Vec3): Face {
  return FACES.find((f) => FACE_NORMAL[f].every((x, i) => x === n[i]))!;
}
function simMove(state: CubeState, face: Face, turns: number): CubeState {
  let s = state;
  const axis = FACE_NORMAL[face];
  for (let t = 0; t < ((turns % 4) + 4) % 4; t++) {
    const next = cloneState(s);
    for (const f of FACES) {
      for (let i = 0; i < 9; i++) {
        const pos = stickerPosition(f, i);
        const inLayer = pos[0] * axis[0] + pos[1] * axis[1] + pos[2] * axis[2] === 1;
        if (!inLayer) continue;
        const nf = faceOfNormal(rotateCW(FACE_NORMAL[f], axis));
        next[nf][stickerIndexAt(nf, rotateCW(pos, axis))] = s[f][i];
      }
    }
    s = next;
  }
  return s;
}
function simAlg(state: CubeState, alg: string): CubeState {
  let s = state;
  for (const tok of alg.trim().split(/\s+/).filter(Boolean)) {
    const m = /^([URFDLB])(2|')?$/.exec(tok);
    if (!m) throw new Error(`sim only supports face turns: ${tok}`);
    s = simMove(s, m[1] as Face, m[2] === "2" ? 2 : m[2] === "'" ? 3 : 1);
  }
  return s;
}

describe("pattern <-> state", async () => {
  const kpuzzle = await getKPuzzle();

  it("solved round-trips", () => {
    const state = patternToState(kpuzzle.defaultPattern());
    expect(state).toEqual(solvedState());
    const r = stateToPattern(kpuzzle, state);
    expect(r.ok && r.pattern.isIdentical(kpuzzle.defaultPattern())).toBe(true);
  });

  it.each(["U", "R", "F", "D", "L", "B", "U'", "R2", "F'"])("move %s matches reference simulator", (m) => {
    const viaCubing = patternToState(kpuzzle.defaultPattern().applyAlg(m));
    expect(viaCubing).toEqual(simAlg(solvedState(), m));
  });

  it("facelet string round-trip", () => {
    const s = simAlg(solvedState(), "R U R' U'");
    expect(patternToState(kpuzzle.defaultPattern().applyAlg("R U R' U'"))).toEqual(s);
    expect(fromFaceletString(toFaceletString(s))).toEqual(s);
  });

  it("random scrambles: cubing.js == simulator, and stickers -> pattern round-trips", async () => {
    for (let i = 0; i < 25; i++) {
      const alg = (await randomScrambleForEvent("333")).toString();
      const pattern = kpuzzle.defaultPattern().applyAlg(alg);
      const state = patternToState(pattern);
      expect(state).toEqual(simAlg(solvedState(), alg));
      const back = stateToPattern(kpuzzle, state);
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.pattern.isIdentical(pattern)).toBe(true);
    }
  }, 60_000);

  it("accepts whole-cube rotations and slice moves", () => {
    for (const alg of ["x", "y2", "z'", "M E S", "x y R U r' M2", "Rw U2 Fw'"]) {
      const pattern = kpuzzle.defaultPattern().applyAlg(alg);
      const back = stateToPattern(kpuzzle, patternToState(pattern));
      expect(back.ok, alg).toBe(true);
      if (back.ok) expect(back.pattern.isIdentical(pattern), alg).toBe(true);
    }
  });
});

describe("validation", async () => {
  const kpuzzle = await getKPuzzle();
  const kinds = (s: CubeState) => {
    const r = stateToPattern(kpuzzle, s);
    return r.ok ? [] : r.issues.map((i) => i.kind);
  };

  it("detects a twisted corner", () => {
    const s = cloneState(solvedState());
    // UFR corner: U8, F2, R0 -> rotate its three stickers
    [s.U[8], s.F[2], s.R[0]] = [s.R[0], s.U[8], s.F[2]];
    expect(kinds(s)).toEqual(["twisted-corner"]);
  });

  it("detects a flipped edge", () => {
    const s = cloneState(solvedState());
    [s.U[7], s.F[1]] = [s.F[1], s.U[7]];
    expect(kinds(s)).toEqual(["flipped-edge"]);
  });

  it("detects swapped pieces (parity)", () => {
    const s = cloneState(patternToState(kpuzzle.defaultPattern()));
    // swap UF and UR edges wholesale
    [s.U[7], s.U[5]] = [s.U[5], s.U[7]];
    [s.F[1], s.R[1]] = [s.R[1], s.F[1]];
    expect(kinds(s)).toEqual(["parity"]);
  });

  it("detects wrong color counts and impossible pieces", () => {
    const s = cloneState(solvedState());
    s.U[0] = "yellow";
    expect(kinds(s)).toContain("color-count");
    const t = cloneState(solvedState());
    [t.U[7], t.F[7]] = [t.F[7], t.U[7]]; // UF edge becomes green/green
    expect(kinds(t)).toContain("impossible-piece");
  });
});
