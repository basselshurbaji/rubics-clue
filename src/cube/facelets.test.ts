import { describe, expect, it } from "vitest";
import { solvedState } from "./model";
import { applyAlg, fromFlat, toFlat } from "./facelets";
import { getKPuzzle, patternToState } from "./pattern";

describe("fast facelet engine", async () => {
  const kpuzzle = await getKPuzzle();
  const algs = [
    "R", "U'", "F2", "D L B'", "R U R' U'", "M", "E'", "S2", "x", "y'", "z2",
    "Rw U r' u2 Fw Lw' d b' Bw", "x y R U z' M2 E S'", "F R U R' U' F'", "U R U' L' U R' U' L",
  ];
  it.each(algs)("matches cubing.js for %s", (alg) => {
    expect(fromFlat(applyAlg(toFlat(solvedState()), alg))).toEqual(patternToState(kpuzzle.defaultPattern().applyAlg(alg)));
  });

  it("matches cubing.js on long random sequences", () => {
    const moves = ["U", "D", "R", "L", "F", "B", "M", "E", "S", "x", "y", "z", "r", "u", "f"];
    for (let n = 0; n < 50; n++) {
      const alg = Array.from({ length: 30 }, () => moves[Math.floor(Math.random() * moves.length)] + ["", "'", "2"][Math.floor(Math.random() * 3)]).join(" ");
      expect(fromFlat(applyAlg(toFlat(solvedState()), alg))).toEqual(patternToState(kpuzzle.defaultPattern().applyAlg(alg)));
    }
  });
});
