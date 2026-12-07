/**
 * Beginner-method coach ("daisy" method), yellow on top / white on the bottom.
 *
 * Given any cube state it tells which stage the cube is at and the next small,
 * explainable step: a short move sequence, why, and which piece to watch.
 * Every step is checked with the sticker engine before it is suggested.
 */
import type { Color, Face } from "../cube/model";
import {
  CORNERS,
  EDGES,
  FACE_TURNS,
  applyAlg,
  applyGather,
  center,
  colorsAt,
  findPiece,
  idx,
  type Flat,
  type PiecePos,
} from "../cube/facelets";

export const TOP: Color = "yellow";
export const BOTTOM: Color = "white";

export type Stage =
  | "orient"
  | "daisy"
  | "cross"
  | "corners"
  | "middle"
  | "yellowCross"
  | "yellowEdges"
  | "cornerPosition"
  | "cornerOrient"
  | "done";

export const STAGES: Stage[] = [
  "orient",
  "daisy",
  "cross",
  "corners",
  "middle",
  "yellowCross",
  "yellowEdges",
  "cornerPosition",
  "cornerOrient",
  "done",
];

export interface Step {
  /** Moves for one repetition, in standard notation. */
  alg: string;
  /** How many times to do `alg` (e.g. "R U R' U'" x3). */
  times: number;
  title: string;
  detail: string;
  /** Colors of the pieces this step is about (to highlight). */
  focus: Color[][];
  kind: "rotate" | "setup" | "algorithm" | "search";
  /**
   * The decision a learner should eventually make themselves. The coach shows it
   * answered the first time (worked example), then asks before revealing the moves.
   */
  decision?: Decision;
}

export interface Decision {
  /** Same key = same kind of decision (used to fade help). */
  key: string;
  question: string;
  options: string[];
  answer: number;
  why: string;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

const E = (name: string) => EDGES.find((e) => e.name === name)!;
const C = (name: string) => CORNERS.find((c) => c.name === name)!;
const U_EDGES = ["UF", "UR", "UB", "UL"].map(E);
const D_EDGES = ["DF", "DR", "DB", "DL"].map(E);
const MID_EDGES = ["FR", "FL", "BR", "BL"].map(E);
const U_CORNERS = ["UFR", "URB", "UBL", "ULF"].map(C);
const D_CORNERS = ["DRF", "DFL", "DLB", "DBR"].map(C);

const matches = (s: Flat, p: PiecePos) => p.stickers.every((i, k) => s[i] === center(s, p.faces[k]));
const sides = (p: PiecePos) => p.faces.filter((f) => f !== "U" && f !== "D").sort().join("");
const turnsName = (face: string, k: number) => (k === 0 ? "" : k === 1 ? face : k === 2 ? `${face}2` : `${face}'`);
const pieceName = (colors: Color[]) => colors.join("–");

/** A colors-only identity for the piece at `p` (what to highlight). */
const pieceAt = (s: Flat, p: PiecePos) => colorsAt(s, p);

// ---------------------------------------------------------------------------
// Stage predicates
// ---------------------------------------------------------------------------

export const crossCount = (s: Flat) => D_EDGES.filter((e) => matches(s, e)).length;
export const daisyScore = (s: Flat) => U_EDGES.filter((e) => s[e.stickers[0]] === BOTTOM).length + crossCount(s);
export const crossDone = (s: Flat) => crossCount(s) === 4;
export const firstLayerDone = (s: Flat) => crossDone(s) && D_CORNERS.every((c) => matches(s, c));
export const middleDone = (s: Flat) => firstLayerDone(s) && MID_EDGES.every((e) => matches(s, e));
export const yellowCrossDone = (s: Flat) => middleDone(s) && U_EDGES.every((e) => s[e.stickers[0]] === TOP);
export const yellowEdgesDone = (s: Flat) => yellowCrossDone(s) && U_EDGES.every((e) => matches(s, e));
const positioned = (s: Flat, c: PiecePos) => {
  const want = c.faces.map((f) => center(s, f));
  return colorsAt(s, c).every((x) => want.includes(x));
};
export const cornersPositionedDone = (s: Flat) => yellowEdgesDone(s) && U_CORNERS.every((c) => positioned(s, c));
export const solved = (s: Flat) => [0, 1, 2, 3, 4, 5].every((f) => s.slice(f * 9, f * 9 + 9).every((c) => c === s[f * 9 + 4]));

/** The stage a cube is at (the first goal not yet reached). */
export function detectStage(s: Flat): Stage {
  if (center(s, "U") !== TOP) return "orient";
  if (solved(s)) return "done";
  if (!crossDone(s)) return daisyScore(s) < 4 ? "daisy" : "cross";
  if (!firstLayerDone(s)) return "corners";
  if (!middleDone(s)) return "middle";
  if (!yellowCrossDone(s)) return "yellowCross";
  if (!yellowEdgesDone(s)) return "yellowEdges";
  if (!cornersPositionedDone(s)) return "cornerPosition";
  return "cornerOrient";
}

/** Has the cube reached the goal of `stage`? */
export function stageGoalReached(s: Flat, stage: Stage): boolean {
  switch (stage) {
    case "orient":
      return center(s, "U") === TOP;
    case "daisy":
      return center(s, "U") === TOP && (daisyScore(s) >= 4 || crossDone(s));
    case "cross":
      return crossDone(s);
    case "corners":
      return firstLayerDone(s);
    case "middle":
      return middleDone(s);
    case "yellowCross":
      return yellowCrossDone(s);
    case "yellowEdges":
      return yellowEdgesDone(s);
    case "cornerPosition":
      return cornersPositionedDone(s);
    case "cornerOrient":
    case "done":
      return solved(s);
  }
}

// ---------------------------------------------------------------------------
// Planner
// ---------------------------------------------------------------------------

export const SEXY = "R U R' U'";
export const RIGHT_INSERT = "U R U' R' U' F' U F";
export const LEFT_INSERT = "U' L' U L U F U' F'";
export const YELLOW_CROSS = "F R U R' U' F'";
export const SUNE_U = "R U R' U R U2 R' U";
export const NIKLAS = "U R U' L' U R' U' L";
export const CORNER_TWIST = "R' D' R D";

const ROTATIONS = ["", "z2", "x2", "x", "x'", "z", "z'"].flatMap((r) => ["", "y", "y2", "y'"].map((y) => `${r} ${y}`.trim()));

function step(p: Omit<Step, "times" | "focus"> & Partial<Pick<Step, "times" | "focus">>): Step {
  return { times: 1, focus: [], ...p };
}

/** The next step for a cube in `stage`. Returns null when the stage goal is reached. */
export function nextStep(s: Flat, stage: Stage = detectStage(s)): Step | null {
  if (stage !== "orient" && center(s, "U") !== TOP) return planOrient(s);
  if (stageGoalReached(s, stage)) return null;
  switch (stage) {
    case "orient":
      return planOrient(s);
    case "daisy":
      return planDaisy(s);
    case "cross":
      return planCross(s);
    case "corners":
      return planCorners(s);
    case "middle":
      return planMiddle(s);
    case "yellowCross":
      return withLastLayerDecision(s, planYellowCross(s));
    case "yellowEdges":
      return withLastLayerDecision(s, planYellowEdges(s));
    case "cornerPosition":
      return withLastLayerDecision(s, planCornerPosition(s));
    case "cornerOrient":
    case "done":
      return withLastLayerDecision(s, planCornerOrient(s));
  }
}

/** Last-layer decisions: recognise the case / pick the right algorithm. */
function withLastLayerDecision(s: Flat, st: Step): Step {
  const pick = (key: string, question: string, correct: string, wrong: string[], why: string): Step => {
    // Fixed option order per decision (answer position doesn't move between attempts).
    const options = [correct, ...wrong].sort();
    return { ...st, decision: { key, question, options, answer: options.indexOf(correct), why } };
  };
  if (st.alg === YELLOW_CROSS || (st.kind === "setup" && !yellowCrossDone(s) && middleDone(s))) {
    const n = U_EDGES.filter((e) => s[e.stickers[0]] === TOP).length;
    const shape = n === 0 ? "Dot" : isLine(s) ? "Line" : "L";
    return {
      ...st,
      decision: {
        key: "yc-shape",
        question: "Look at the top. Which shape do you see?",
        options: ["Dot", "L", "Line"],
        answer: ["Dot", "L", "Line"].indexOf(shape),
        why: shape === "Dot" ? "Only the yellow center is up: a dot." : shape === "L" ? "Two yellow edges side by side: an L." : "Two yellow edges straight across: a line.",
      },
    };
  }
  if (st.alg === SUNE_U) return pick("ye-alg", "Which algorithm swaps the yellow edges into place?", SUNE_U, [YELLOW_CROSS, NIKLAS], "R U R' U R U2 R' U swaps the front and left edges.");
  if (st.alg === NIKLAS) return pick("cp-alg", "Which algorithm moves the yellow corners around?", NIKLAS, [SUNE_U, SEXY], "U R U' L' U R' U' L cycles three corners and keeps the front-right one.");
  if (st.alg === CORNER_TWIST) return pick("co-alg", "Which algorithm twists the front-right corner?", CORNER_TWIST, [SEXY, YELLOW_CROSS], "R' D' R D, repeated until yellow faces up.");
  return st;
}

function planOrient(s: Flat): Step {
  const front = center(s, "F");
  const options = ROTATIONS.filter((r) => center(applyAlg(s, r || "y4"), "U") === TOP);
  const keepFront = options.find((r) => center(applyAlg(s, r || "y4"), "F") === front);
  const alg = keepFront ?? options[0];
  const after = applyAlg(s, alg);
  return step({
    alg,
    kind: "rotate",
    title: "Hold the cube with yellow on top",
    detail: `Turn the whole cube so the yellow center points up and the ${center(after, "F")} center faces you. We keep yellow on top for the whole solve.`,
  });
}

// --- Daisy: white edges around the yellow center -----------------------------

function planDaisy(s: Flat): Step {
  const start = daisyScore(s);
  const path = searchFaceTurns(s, (t) => daisyScore(t) > start, 6);
  if (!path) throw new Error("daisy search failed");
  const after = applyAlg(s, path.join(" "));
  const beforeTop = new Set(U_EDGES.filter((e) => s[e.stickers[0]] === BOTTOM).map((e) => s[e.stickers[1]]));
  const added = U_EDGES.find((e) => after[e.stickers[0]] === BOTTOM && !beforeTop.has(after[e.stickers[1]]));
  const other = added ? after[added.stickers[1]] : null;
  const makesRoom = path.length > 1 && path[0][0] === "U";
  return step({
    alg: path.join(" "),
    kind: "search",
    title: other ? `Bring the white–${other} edge up` : "Bring another white edge up",
    detail:
      `Lift this edge next to the yellow center with its white sticker facing up.` +
      (makesRoom ? " The first U turn moves a white edge that's already up out of the way, so nothing gets knocked down." : "") +
      ` ${start} of 4 done.`,
    focus: other ? [[BOTTOM, other]] : [],
  });
}

/** Iterative deepening over the 18 face turns (no repeated faces, opposite faces in a fixed order). */
function searchFaceTurns(s: Flat, goal: (t: Flat) => boolean, maxDepth: number): string[] | null {
  const opposite: Record<string, string> = { U: "D", D: "U", R: "L", L: "R", F: "B", B: "F" };
  const order = "UDRLFB";
  const path: string[] = [];
  const dfs = (t: Flat, depth: number, last: string | null): boolean => {
    if (depth === 0) return goal(t);
    for (const m of FACE_TURNS) {
      if (last && (m.face === last || (opposite[m.face] === last && order.indexOf(m.face) < order.indexOf(last)))) continue;
      path.push(m.name);
      if (dfs(applyGather(t, m.gather), depth - 1, m.face)) return true;
      path.pop();
    }
    return false;
  };
  for (let d = 1; d <= maxDepth; d++) if (dfs(s, d, null)) return [...path];
  return null;
}

// --- White cross: bring each daisy edge down ---------------------------------

function planCross(s: Flat): Step {
  let best: { k: number; e: PiecePos; colors: Color[] } | null = null;
  for (let k = 0; k < 4 && !best; k++) {
    const t = applyAlg(s, turnsName("U", k) || "U4");
    for (const e of U_EDGES) {
      if (t[e.stickers[0]] === BOTTOM && t[e.stickers[1]] === center(t, e.faces[1])) {
        best = { k, e, colors: [BOTTOM, t[e.stickers[1]]] };
        break;
      }
    }
  }
  if (!best) throw new Error("cross: no daisy edge to bring down");
  const face = best.e.faces[1];
  const color = best.colors[1];
  const alg = [turnsName("U", best.k), `${face}2`].filter(Boolean).join(" ");
  return step({
    alg,
    kind: "algorithm",
    title: `Bring the white–${color} edge down`,
    detail:
      (best.k ? `Turn the top (${turnsName("U", best.k)}) until the white–${color} edge sits right above the ${color} center. ` : `The white–${color} edge is already above the ${color} center. `) +
      `Then turn that face twice (${face}2) to bring it down next to the white center. ${crossCount(s)} of 4 done.`,
    focus: [best.colors],
    decision: (() => {
      const sidesNow = (["F", "R", "B", "L"] as Face[]).map((f) => center(s, f));
      return {
        key: "cross-face",
        question: `Which face do you turn twice to bring the white–${color} edge down?`,
        options: sidesNow.map((c) => `The ${c} face`),
        answer: sidesNow.indexOf(color),
        why: `It belongs next to the ${color} center, so once it's lined up above it, the ${color} face turns twice.`,
      };
    })(),
  });
}

// --- White corners -----------------------------------------------------------

function homeOf(s: Flat, colors: Color[]): PiecePos {
  return D_CORNERS.find((c) => {
    const want = c.faces.map((f) => center(s, f));
    return colors.every((x) => want.includes(x));
  })!;
}

/** The y-rotation that brings the D corner position with these side colors to front-right. */
function yToFrontRight(s: Flat, sideColors: Color[]): number {
  for (let j = 0; j < 4; j++) {
    const t = applyAlg(s, turnsName("y", j) || "y4");
    if (sideColors.includes(center(t, "F")) && sideColors.includes(center(t, "R"))) return j;
  }
  throw new Error("no rotation found");
}

function planCorners(s: Flat): Step {
  const whiteCornersTop = U_CORNERS.filter((c) => colorsAt(s, c).includes(BOTTOM));
  const solvedCount = D_CORNERS.filter((c) => matches(s, c)).length;
  const progress = ` ${solvedCount} of 4 corners done.`;

  // 1. A white corner is already right above its spot.
  for (const c of whiteCornersTop) {
    const colors = pieceAt(s, c);
    const home = homeOf(s, colors);
    if (sides(c) !== sides(home)) continue;
    const sideColors = colors.filter((x) => x !== BOTTOM);
    if (home.name !== "DRF") {
      const j = yToFrontRight(s, sideColors);
      return step({
        alg: turnsName("y", j),
        kind: "rotate",
        title: "Turn the whole cube",
        detail: `Turn the whole cube (keep yellow on top) so the white–${pieceName(sideColors)} corner is at the front-right, above the spot it belongs in.`,
        focus: [colors],
      });
    }
    for (let n = 1; n <= 5; n++) {
      const t = applyAlg(s, Array(n).fill(SEXY).join(" "));
      if (crossDone(t) && matches(t, C("DRF")) && D_CORNERS.filter((x) => matches(t, x)).length > solvedCount) {
        return step({
          alg: SEXY,
          times: n,
          kind: "algorithm",
          title: `Insert the white–${pieceName(sideColors)} corner`,
          detail: `Repeat R U R' U' (your algorithm from lesson 3!) until the corner drops into place with white facing down. Here it takes ${n} time${n > 1 ? "s" : ""}.` + progress,
          focus: [colors],
          decision: {
            key: "corner-insert",
            question: "The highlighted corner is right above its spot, at the front-right. What do you do?",
            options: ["Repeat R U R' U' until it drops in", "Turn the front twice (F2)", "U R U' R' U' F' U F"],
            answer: 0,
            why: "Corners go in with R U R' U', repeated until white faces down (at most 5 times).",
          },
        });
      }
    }
  }

  // 2. A white corner on top, not above its spot: turn the top.
  let best: { k: number; colors: Color[] } | null = null;
  for (let k = 1; k < 4 && !best; k++) {
    const t = applyAlg(s, turnsName("U", k));
    for (const c of U_CORNERS) {
      const colors = colorsAt(t, c);
      if (colors.includes(BOTTOM) && sides(c) === sides(homeOf(t, colors))) {
        best = { k, colors };
        break;
      }
    }
  }
  if (best) {
    const sideColors = best.colors.filter((x) => x !== BOTTOM);
    return step({
      alg: turnsName("U", best.k),
      kind: "setup",
      title: "Line up a white corner",
      detail: `Turn the top (${turnsName("U", best.k)}) so the white–${pieceName(sideColors)} corner sits right above the spot between the ${sideColors[0]} and ${sideColors[1]} centers.` + progress,
      focus: [best.colors],
    });
  }

  // 3. A white corner is stuck in the bottom layer in the wrong place or twisted: pop it out.
  const stuck = D_CORNERS.find((c) => !matches(s, c) && colorsAt(s, c).includes(BOTTOM))!;
  const colors = pieceAt(s, stuck);
  if (stuck.name !== "DRF") {
    const sideCenters = stuck.faces.filter((f) => f !== "D").map((f) => center(s, f));
    const j = yToFrontRight(s, sideCenters);
    return step({
      alg: turnsName("y", j),
      kind: "rotate",
      title: "Find the stuck corner",
      detail: `The white–${pieceName(colors.filter((x) => x !== BOTTOM))} corner is in the bottom layer but in the wrong spot (or twisted). Turn the whole cube so it's at the front-right.`,
      focus: [colors],
    });
  }
  return step({
    alg: SEXY,
    kind: "algorithm",
    title: "Pop the stuck corner out",
    detail: "Do R U R' U' once: this lifts the stuck corner to the top layer, where we can insert it properly.",
    focus: [colors],
  });
}

// --- Middle layer ------------------------------------------------------------

function planMiddle(s: Flat): Step {
  const midSolved = MID_EDGES.filter((e) => matches(s, e)).length;
  const progress = ` ${midSolved} of 4 middle edges done.`;
  const noYellow = (e: PiecePos, t: Flat) => !colorsAt(t, e).includes(TOP);
  const improves = (alg: string) => {
    const t = applyAlg(s, alg);
    return firstLayerDone(t) && MID_EDGES.filter((e) => matches(t, e)).length > midSolved;
  };

  // 1. Edge at the front, matching the front center: insert right or left.
  const uf = E("UF");
  if (noYellow(uf, s) && s[uf.stickers[1]] === center(s, "F")) {
    const top = s[uf.stickers[0]];
    const colors = pieceAt(s, uf);
    for (const [alg, dir] of [[RIGHT_INSERT, "right"], [LEFT_INSERT, "left"]] as const) {
      if (top === center(s, dir === "right" ? "R" : "L") && improves(alg)) {
        return step({
          alg,
          kind: "algorithm",
          title: `Insert the ${pieceName(colors.slice().reverse())} edge to the ${dir}`,
          detail: `Its top color (${top}) matches the ${dir} center, so it goes down to the ${dir}. Do the "${dir}" algorithm.` + progress,
          focus: [colors],
          decision: {
            key: "middle-dir",
            question: "The highlighted edge makes a T with the front center. Look at its top color: which way does it go?",
            options: [`Right: ${RIGHT_INSERT}`, `Left: ${LEFT_INSERT}`],
            answer: dir === "right" ? 0 : 1,
            why: `Its top color (${top}) matches the ${dir} center, so it goes ${dir}.`,
          },
        });
      }
    }
  }

  // 2. Some top edge is already above its matching center: rotate so it's in front.
  for (const e of U_EDGES) {
    if (noYellow(e, s) && s[e.stickers[1]] === center(s, e.faces[1])) {
      const color = s[e.stickers[1]];
      for (let j = 1; j < 4; j++) {
        if (center(applyAlg(s, turnsName("y", j)), "F") === color) {
          return step({
            alg: turnsName("y", j),
            kind: "rotate",
            title: "Turn the whole cube",
            detail: `The ${pieceName(pieceAt(s, e))} edge is lined up above the ${color} center. Turn the whole cube (yellow stays on top) so the ${color} side faces you.`,
            focus: [pieceAt(s, e)],
          });
        }
      }
    }
  }

  // 3. Turn the top so a top edge (without yellow) lines up with its center.
  for (let k = 1; k < 4; k++) {
    const t = applyAlg(s, turnsName("U", k));
    const e = U_EDGES.find((x) => noYellow(x, t) && t[x.stickers[1]] === center(t, x.faces[1]));
    if (e) {
      const colors = pieceAt(t, e);
      return step({
        alg: turnsName("U", k),
        kind: "setup",
        title: "Line up a middle edge",
        detail: `Find a top edge with no yellow on it. Turn the top (${turnsName("U", k)}) until the ${colors[1]} side of the ${pieceName(colors)} edge sits above the ${colors[1]} center, making an upside-down "T".` + progress,
        focus: [colors],
      });
    }
  }

  // 4. No usable edge on top: one is stuck in the middle layer. Pop it out.
  const stuck = MID_EDGES.find((e) => !matches(s, e))!;
  const colors = pieceAt(s, stuck);
  if (stuck.name === "FR" || stuck.name === "FL") {
    const alg = stuck.name === "FR" ? RIGHT_INSERT : LEFT_INSERT;
    return step({
      alg,
      kind: "algorithm",
      title: "Pop the stuck edge out",
      detail: `The ${pieceName(colors)} edge is in the middle layer but in the wrong place or flipped. Doing the ${stuck.name === "FR" ? "right" : "left"} algorithm once lifts it to the top so we can insert it properly.`,
      focus: [colors],
    });
  }
  const sideCenters = stuck.faces.map((f) => center(s, f));
  const j = yToFrontRight(s, sideCenters);
  return step({
    alg: turnsName("y", j),
    kind: "rotate",
    title: "Find the stuck edge",
    detail: `The ${pieceName(colors)} edge is stuck in the middle layer. Turn the whole cube so it's at the front-right.`,
    focus: [colors],
  });
}

// --- Yellow cross ------------------------------------------------------------

function planYellowCross(s: Flat): Step {
  const upEdges = (t: Flat) => U_EDGES.filter((e) => t[e.stickers[0]] === TOP);
  const n = upEdges(s).length;
  if (n === 0) {
    return step({
      alg: YELLOW_CROSS,
      kind: "algorithm",
      title: "Yellow dot: start the cross",
      detail: 'Only the yellow center is up (a "dot"). Do F R U R\' U\' F\' once; you\'ll get an L or a line.',
    });
  }
  const shape = isLine(s) ? "line" : "L";
  // Dot -> L -> line -> cross: with the right hold, the algorithm moves one shape forward.
  const goal = (t: Flat) => (shape === "line" ? upEdges(t).length === 4 : upEdges(t).length === 4 || isLine(t));
  for (let k = 0; k < 4; k++) {
    const setup = turnsName("U", k);
    if (!goal(applyAlg(s, `${setup} ${YELLOW_CROSS}`.trim()))) continue;
    const held = upEdges(applyAlg(s, setup || "U4")).map((e) => SIDE_NAME[e.faces[1]]);
    const where = shape === "line" ? `goes from ${held.join(" to ")}` : `is at the ${held.join(" and the ")}`;
    if (k) {
      return step({
        alg: setup,
        kind: "setup",
        title: shape === "line" ? "Hold the line the right way" : "Hold the L the right way",
        detail: `You have a yellow ${shape === "line" ? "line" : '"L" (yellow edges on two neighbouring sides)'}. Turn the top (${setup}) so it ${where}.`,
      });
    }
    return step({
      alg: YELLOW_CROSS,
      kind: "algorithm",
      title: shape === "line" ? "Finish the yellow cross" : "Turn the L into a line",
      detail: `With the ${shape} held so it ${where}, do F R U R' U' F'.` + (shape === "L" ? " You'll get a line; one more round finishes the cross." : ""),
    });
  }
  throw new Error("yellow cross: no step");
}

const SIDE_NAME: Record<Face, string> = { F: "front", B: "back", L: "left", R: "right", U: "top", D: "bottom" };

function isLine(s: Flat): boolean {
  const up = U_EDGES.map((e) => s[e.stickers[0]] === TOP);
  return (up[0] && up[2]) || (up[1] && up[3]);
}

// --- Yellow edges: match the side centers ------------------------------------

function planYellowEdges(s: Flat): Step {
  const matched = (t: Flat) => U_EDGES.filter((e) => t[e.stickers[1]] === center(t, e.faces[1])).length;
  const m = [0, 1, 2, 3].map((k) => matched(applyAlg(s, turnsName("U", k) || "U4")));
  const best = m.indexOf(Math.max(...m));
  if (m[best] === 4 || m[0] < m[best]) {
    return step({
      alg: turnsName("U", best),
      kind: "setup",
      title: m[best] === 4 ? "Turn the top: all edges match!" : "Turn the top until two edges match",
      detail: m[best] === 4 ? `Turn the top (${turnsName("U", best)}) and every yellow edge lines up with its center.` : `Turn the top (${turnsName("U", best)}) so two of the yellow edges match the center below them.`,
    });
  }
  const finishes = (alg: string) => [0, 1, 2, 3].some((k) => matched(applyAlg(s, `${alg} ${turnsName("U", k)}`.trim())) === 4);
  for (let j = 0; j < 4; j++) {
    const rot = turnsName("y", j);
    if (finishes(`${rot} ${SUNE_U}`.trim())) {
      if (j) {
        return step({
          alg: rot,
          kind: "rotate",
          title: "Turn the whole cube",
          detail: `Two neighbouring edges already match. Turn the whole cube (yellow on top) so those two are at the back and on the right.`,
        });
      }
      return step({
        alg: SUNE_U,
        kind: "algorithm",
        title: "Swap the other two edges",
        detail: "With the matching edges at the back and right, R U R' U R U2 R' U swaps the front and left edges into place.",
      });
    }
  }
  return step({
    alg: SUNE_U,
    kind: "algorithm",
    title: "Opposite edges match: do it once",
    detail: "The two matching edges are opposite each other. Do R U R' U R U2 R' U once from here; afterwards two neighbouring edges will match.",
  });
}

// --- Yellow corners: position ------------------------------------------------

function planCornerPosition(s: Flat): Step {
  const count = (t: Flat) => U_CORNERS.filter((c) => positioned(t, c)).length;
  for (let j = 0; j < 4; j++) {
    const rot = turnsName("y", j);
    for (const reps of [1, 2]) {
      if (count(applyAlg(s, `${rot} ${Array(reps).fill(NIKLAS).join(" ")}`.trim())) === 4) {
        const good = U_CORNERS.find((c) => positioned(s, c))!;
        if (j) {
          return step({
            alg: rot,
            kind: "rotate",
            title: "Turn the whole cube",
            detail: `The ${pieceName(pieceAt(s, good))} corner is already in the right place (its colors match the three centers around it, even if it's twisted). Turn the whole cube so it's at the front-right.`,
            focus: [pieceAt(s, good)],
          });
        }
        return step({
          alg: NIKLAS,
          kind: "algorithm",
          title: "Cycle the other three corners",
          detail: "Keep the correct corner at the front-right and do U R U' L' U R' U' L. It moves the other three corners around; repeat if they're not all in place yet.",
          focus: [pieceAt(s, C("UFR"))],
        });
      }
    }
  }
  return step({
    alg: NIKLAS,
    kind: "algorithm",
    title: "No corner in place yet",
    detail: "None of the yellow corners is in its right place. Do U R U' L' U R' U' L once from any side; then at least one will be.",
  });
}

// --- Yellow corners: twist (stateful by nature: the bottom looks scrambled midway) ---

function planCornerOrient(s: Flat): Step {
  const ufr = C("UFR");
  const yellowUp = (t: Flat, c: PiecePos) => t[c.stickers[0]] === TOP;
  if (U_CORNERS.every((c) => yellowUp(s, c))) {
    for (let k = 1; k < 4; k++) {
      if (solved(applyAlg(s, turnsName("U", k)))) {
        return step({ alg: turnsName("U", k), kind: "setup", title: "Last move!", detail: `Turn the top (${turnsName("U", k)}) and your cube is solved!` });
      }
    }
  }
  if (!yellowUp(s, ufr)) {
    for (const n of [2, 4]) {
      if (yellowUp(applyAlg(s, Array(n).fill(CORNER_TWIST).join(" ")), ufr)) {
        return step({
          alg: CORNER_TWIST,
          times: n,
          kind: "algorithm",
          title: "Twist this corner",
          detail: `Repeat R' D' R D until the front-right corner's yellow faces up (here: ${n} times). The bottom will look messed up: that's expected, it fixes itself at the end. Don't turn the whole cube during this step!`,
          focus: [pieceAt(s, ufr)],
        });
      }
    }
  }
  for (let k = 1; k < 4; k++) {
    const t = applyAlg(s, turnsName("U", k));
    if (!yellowUp(t, ufr)) {
      return step({
        alg: turnsName("U", k),
        kind: "setup",
        title: "Next twisted corner",
        detail: `Turn ONLY the top layer (${turnsName("U", k)}) to bring the next twisted corner to the front-right. Don't rotate the whole cube.`,
        focus: [pieceAt(t, ufr)],
      });
    }
  }
  throw new Error("corner orient: no step");
}

// ---------------------------------------------------------------------------
// Utilities for lessons and tests
// ---------------------------------------------------------------------------

/** Runs the coach until `stage`'s goal is reached. Returns the steps taken. */
export function runStage(s: Flat, stage: Stage, maxSteps = 60): { state: Flat; steps: Step[] } {
  const steps: Step[] = [];
  let cur = s;
  for (let i = 0; i < maxSteps; i++) {
    const st = nextStep(cur, stage);
    if (!st) return { state: cur, steps };
    steps.push(st);
    cur = applyAlg(cur, Array(st.times).fill(st.alg).join(" ") || "U4");
  }
  throw new Error(`Stage ${stage} did not finish in ${maxSteps} steps`);
}

/** Brings a cube to the start of `stage` by solving all earlier stages (for practice cubes). */
export function prepareFor(s: Flat, stage: Stage): Flat {
  let cur = s;
  for (const st of STAGES) {
    if (st === stage || st === "done") break;
    cur = runStage(cur, st).state;
  }
  return cur;
}

export { idx, findPiece };
export type { Face };
