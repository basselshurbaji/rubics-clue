import { describe, expect, it } from "vitest";
import { solvedState } from "../cube/model";
import { EDGES, CORNERS, applyAlg, colorsAt, toFlat } from "../cube/facelets";
import { COURSE_1 } from "./lessons";

const SOLVED = toFlat(solvedState());
const at = (s: ReturnType<typeof toFlat>, name: string) => colorsAt(s, [...EDGES, ...CORNERS].find((p) => p.name === name)!);
const card = (lessonId: string, title: string) => COURSE_1.find((l) => l.id === lessonId)!.cards.find((c) => "title" in c && c.title === title)!;

describe("lesson content is accurate", () => {
  it("lessons 1-3: following every exercise on a real cube leaves it where it started", () => {
    for (const lesson of COURSE_1.slice(0, 3)) {
      let real = SOLVED; // stands for "wherever the learner's cube was"
      for (const c of lesson.cards) {
        if (c.kind !== "do") continue;
        // each exercise must start from where the previous one left the cube
        expect(applyAlg(SOLVED, c.cube?.setup ?? ""), `${lesson.id}: ${c.title} starts in sync`).toEqual(real);
        real = applyAlg(real, c.moves);
      }
      expect(real, `${lesson.id} ends where it started`).toEqual(SOLVED);
    }
  });

  it("every on-screen practice card ends on a solved cube", () => {
    for (const lesson of COURSE_1) {
      for (const c of lesson.cards) {
        if (c.kind !== "do" || !c.cube?.setup?.startsWith("z2")) continue;
        const end = applyAlg(applyAlg(SOLVED, c.cube.setup), c.moves);
        expect(end, `${lesson.id}: ${c.title}`).toEqual(applyAlg(SOLVED, "z2"));
      }
    }
  });

  it("highlighted pieces are where the text says", () => {
    // Cross practice: the petal above the front center, white up.
    const cross = card("cross", "Practice: drop a petal");
    const s1 = applyAlg(SOLVED, cross.kind === "do" ? cross.cube!.setup! : "");
    expect(at(s1, "UF")).toEqual(["white", "green"]);
    // Corner practice: the white corner sits above its spot at the front-right.
    const corners = card("corners", "Practice: insert a corner");
    const s2 = applyAlg(SOLVED, corners.kind === "do" ? corners.cube!.setup! : "");
    expect(at(s2, "UFR").sort()).toEqual(["green", "orange", "white"].sort());
    // ...and the cards highlight exactly those pieces
    const hl = (c: typeof cross) => (c.kind === "do" || c.kind === "quiz" ? c.cube!.highlight! : () => false);
    expect(hl(cross)({ kind: "edge", colors: ["white", "green"] })).toBe(true);
    expect(hl(corners)({ kind: "corner", colors: ["white", "green", "orange"] })).toBe(true);
    // Middle layer: green front, orange right, red left; edge at UF with front = green.
    const mid = card("middle", "Recognise the case");
    const s3 = applyAlg(SOLVED, mid.kind === "quiz" ? mid.cube!.setup! : "");
    expect(at(s3, "UF")).toEqual(["orange", "green"]);
    const left = card("middle", "Practice: left insert");
    const s4 = applyAlg(SOLVED, left.kind === "do" ? left.cube!.setup! : "");
    expect(at(s4, "UF")).toEqual(["red", "green"]);
  });

  it("yellow-cross shapes in the quizzes are what the answers say", () => {
    const up = (s: ReturnType<typeof toFlat>) => ["UF", "UR", "UB", "UL"].filter((n) => at(s, n)[0] === "yellow");
    const lq = card("yellow-cross", "Recognise the case");
    const sL = applyAlg(SOLVED, lq.kind === "quiz" ? lq.cube!.setup! : "");
    expect(up(sL)).toEqual(["UB", "UL"]); // L at the back-left
    const line = COURSE_1.find((l) => l.id === "yellow-cross")!.cards.filter((c) => c.kind === "quiz")[1];
    const sLine = applyAlg(SOLVED, line.kind === "quiz" ? line.cube!.setup! : "");
    expect(up(sLine)).toEqual(["UR", "UL"]); // horizontal line
  });

  it("yellow-edge and corner practice start on the case the text describes", () => {
    const sune = card("yellow-edges", "Practice: swap two edges");
    const s = applyAlg(SOLVED, sune.kind === "do" ? sune.cube!.setup! : "");
    const matched = ["UF", "UR", "UB", "UL"].filter((n) => {
      const e = EDGES.find((p) => p.name === n)!;
      return s[e.stickers[1]] === s[e.stickers[1] - (e.stickers[1] % 9) + 4];
    });
    expect(matched).toEqual(["UR", "UB"]); // back and right match
  });
});
