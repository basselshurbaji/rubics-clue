import { describe, expect, it } from "vitest";
import { randomScrambleForEvent } from "cubing/scramble";
import { FACES, cloneState, solvedState, type Face } from "../cube/model";
import { getKPuzzle, patternToState } from "../cube/pattern";
import { deltaE2000, type RGB } from "./color";
import { simulateCapture } from "./classify.test.helpers";
import { analyzeCaptures, guessColor, identifyFaces, rotateFace, searchOrientations } from "./classify";
import { hungarian } from "./hungarian";

describe("color math", () => {
  it("CIEDE2000 matches reference values (Sharma et al. test data)", () => {
    expect(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485])).toBeCloseTo(2.0425, 3);
    expect(deltaE2000([50, -1, 2], [50, 0, 0])).toBeCloseTo(2.3669, 3);
    expect(deltaE2000([2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514])).toBeCloseTo(0.9082, 3);
  });

  it("hungarian finds the optimal assignment", () => {
    expect(hungarian([[4, 1, 3], [2, 0, 5], [3, 2, 2]])).toEqual([1, 0, 2]);
  });
});

/** Shuffles the 6 faces and holds each at a random rotation, like a real user might. */
function asUserCaptures(samples: Record<Face, RGB[]>, seed: number): RGB[][] {
  let x = seed;
  const rand = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  const faces = [...FACES].sort(() => rand() - 0.5);
  return faces.map((f) => rotateFace(samples[f], Math.floor(rand() * 4)));
}

describe("scan analysis (any order, any rotation)", async () => {
  const kpuzzle = await getKPuzzle();

  it("identifies faces from centers", () => {
    const truth = solvedState();
    const caps = asUserCaptures(simulateCapture(truth, 3), 9);
    const faces = identifyFaces(caps.map((c) => c[4]))[0];
    faces.forEach((f, i) => expect(guessColor(caps[i][4]).color).toBe(truth[f][4]));
  });

  it("identifies faces from a partial set of captures (while scanning)", () => {
    const caps = asUserCaptures(simulateCapture(solvedState(), 4), 12);
    for (let n = 1; n <= 6; n++) {
      const faces = identifyFaces(caps.slice(0, n).map((c) => c[4]))[0];
      expect(faces.length).toBe(n);
      expect(new Set(faces).size).toBe(n);
      faces.forEach((f, i) => expect(solvedState()[f][4]).toBe(guessColor(caps[i][4]).color));
    }
  });

  it("recovers random scrambles exactly under varied lighting", async () => {
    for (let i = 0; i < 30; i++) {
      const alg = (await randomScrambleForEvent("333")).toString();
      const truth = patternToState(kpuzzle.defaultPattern().applyAlg(alg));
      const r = analyzeCaptures(kpuzzle, asUserCaptures(simulateCapture(truth, 1000 + i), 77 + i));
      expect(r.valid).toBe(true);
      if (r.confident) {
        expect(r.state, alg).toEqual(truth);
      } else {
        // Rarely a face can be rotated and still give a valid cube: the scan can't know which,
        // so it must say so and send the user to review rather than guess silently.
        expect(r.autoFix, alg).toMatch(/turned more than one way/);
        expect(r.lowConfidence.length).toBeGreaterThan(0);
      }
    }
  }, 60_000);

  it("harsh lighting: still correct, and never confidently wrong", async () => {
    let correct = 0;
    for (let i = 0; i < 20; i++) {
      const alg = (await randomScrambleForEvent("333")).toString();
      const truth = patternToState(kpuzzle.defaultPattern().applyAlg(alg));
      const r = analyzeCaptures(kpuzzle, asUserCaptures(simulateCapture(truth, 5000 + i, 2), 300 + i));
      const ok = FACES.every((f) => r.state[f].every((c, j) => c === truth[f][j]));
      if (ok) correct++;
      if (r.confident) expect(ok).toBe(true);
    }
    expect(correct).toBeGreaterThanOrEqual(19);
  }, 60_000);

  it("flags a face whose rotation is genuinely ambiguous instead of guessing", () => {
    // On this scramble the blue face turned 180deg still gives a valid cube.
    const truth = patternToState(kpuzzle.defaultPattern().applyAlg("U2 F2 L2 F D2 F' L2 U2 F' L2 F' R B2 D' B2 D B U F"));
    const sim = simulateCapture(truth, 3);
    const r = analyzeCaptures(kpuzzle, FACES.map((f) => (f === "B" ? rotateFace(sim[f], 2) : sim[f])));
    expect(r.confident).toBe(false);
    expect(r.autoFix).toMatch(/blue face/);
    expect(r.lowConfidence.filter((x) => x.face === "B").length).toBe(8);
  });

  it("a solved cube is unambiguous despite every rotation fitting", () => {
    const r = analyzeCaptures(kpuzzle, asUserCaptures(simulateCapture(solvedState(), 11), 5));
    expect(r.state).toEqual(solvedState());
    expect(r.confident).toBe(true);
  });

  it("orientation search finds the unique valid rotation", () => {
    const truth = patternToState(kpuzzle.defaultPattern().applyAlg("R U F' L2 D B' R2 U'"));
    const scrambled = cloneState(truth);
    scrambled.F = rotateFace(truth.F, 1);
    scrambled.U = rotateFace(truth.U, 2);
    const options = searchOrientations(kpuzzle, scrambled);
    expect(options.length).toBe(1);
    expect(options[0].state).toEqual(truth);
  });
});
