import { describe, expect, it } from "vitest";
import { solvedState } from "../cube/model";
import { applyAlg, toFlat, type Flat } from "../cube/facelets";
import {
  STAGES,
  crossDone,
  detectStage,
  firstLayerDone,
  middleDone,
  nextStep,
  prepareFor,
  runStage,
  solved,
  stageGoalReached,
  yellowCrossDone,
  yellowEdgesDone,
  type Stage,
} from "./beginner";

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}
function randomCube(seed: number): Flat {
  const r = rng(seed);
  const moves = ["U", "D", "R", "L", "F", "B"].flatMap((f) => [f, f + "'", f + "2"]);
  const alg = Array.from({ length: 30 }, () => moves[Math.floor(r() * moves.length)]).join(" ");
  // Scanned cubes come in with white on top; also try random holds.
  const holds = ["", "x", "y", "z2", "x' y", "z"];
  return applyAlg(toFlat(solvedState()), `${alg} ${holds[Math.floor(r() * holds.length)]}`.trim());
}

const stageOrder = STAGES.filter((s): s is Exclude<Stage, "done"> => s !== "done");

describe("beginner coach", () => {
  it("solves 300 random cubes, stage by stage, never breaking earlier stages", () => {
    const stepCounts: number[] = [];
    for (let i = 0; i < 300; i++) {
      let s = randomCube(i + 1);
      let total = 0;
      for (const stage of stageOrder) {
        const { state, steps } = runStage(s, stage);
        total += steps.length;
        s = state;
        expect(stageGoalReached(s, stage), `cube ${i}, ${stage}`).toBe(true);
        const keeps: [Stage, (f: Flat) => boolean][] = [
          ["cross", crossDone], ["corners", firstLayerDone], ["middle", middleDone],
          ["yellowCross", yellowCrossDone], ["yellowEdges", yellowEdgesDone],
        ];
        for (const [st, ok] of keeps) {
          if (stageOrder.indexOf(stage) >= stageOrder.indexOf(st as Exclude<Stage, "done">) && stage !== "cornerOrient") expect(ok(s), `${st} after ${stage}`).toBe(true);
        }
      }
      expect(solved(s)).toBe(true);
      stepCounts.push(total);
    }
    console.log(`steps per solve: avg ${(stepCounts.reduce((a, b) => a + b) / stepCounts.length).toFixed(1)}, max ${Math.max(...stepCounts)}`);
  }, 120_000);

  it("every decision the coach asks has exactly one valid answer", () => {
    const keys = new Set<string>();
    for (let i = 0; i < 100; i++) {
      let s = randomCube(5000 + i);
      for (const stage of stageOrder) {
        const { state, steps } = runStage(s, stage);
        for (const st of steps) {
          if (!st.decision) continue;
          keys.add(st.decision.key);
          expect(st.decision.answer, `${stage}: ${st.decision.question}`).toBeGreaterThanOrEqual(0);
          expect(st.decision.answer).toBeLessThan(st.decision.options.length);
          expect(new Set(st.decision.options).size).toBe(st.decision.options.length);
        }
        s = state;
      }
    }
    expect([...keys].sort()).toEqual(["co-alg", "corner-insert", "cp-alg", "cross-face", "middle-dir", "yc-shape", "ye-alg"]);
  });

  it("detects the stage of a cube and plans nothing for a solved one", () => {
    const solvedFlat = applyAlg(toFlat(solvedState()), "z2");
    expect(detectStage(solvedFlat)).toBe("done");
    expect(nextStep(solvedFlat, "cornerOrient")).toBeNull();
    expect(detectStage(toFlat(solvedState()))).toBe("orient"); // white on top
  });

  it("prepares practice cubes for every stage", () => {
    for (const stage of stageOrder.slice(1)) {
      const s = prepareFor(randomCube(999), stage);
      expect(detectStage(s) === stage || stageGoalReached(s, stage)).toBe(true);
    }
  });

  it("lesson-3 algorithm returns to the start after 6 repetitions", () => {
    const s = randomCube(5);
    expect(applyAlg(s, Array(6).fill("R U R' U'").join(" "))).toEqual(s);
  });
});
