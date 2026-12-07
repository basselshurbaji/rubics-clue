/**
 * Course #1: Your first solve (beginner / daisy method).
 *
 * Lessons 1-3 run on an on-screen practice cube; their "Your turn" exercises end
 * where they started, so a learner copying them on a real cube stays in sync.
 * Lessons 4-11 coach the learner through their own cube. Each solving lesson:
 * recall warm-up -> goal -> recognise the case -> practise the algorithm on
 * screen -> coach on the real cube.
 *
 * Learning-design notes (see the review): retrieval practice (warm-ups, recall
 * cards), segmenting + pre-training (one idea per card), worked examples then
 * fading (coach), elaborated feedback (`why` per quiz option).
 */
import type { PieceFilter } from "../components/Cube";
import { piecesWithColors } from "../components/Cube";
import { invertAlg } from "../cube/facelets";
import {
  CORNER_TWIST,
  LEFT_INSERT,
  NIKLAS,
  RIGHT_INSERT,
  SEXY,
  SUNE_U,
  YELLOW_CROSS,
  type Stage,
} from "./beginner";

export interface CubeView {
  /** Moves applied to a solved practice cube (white top, green front). */
  setup?: string;
  /** Show a practice cube that has just reached this stage's goal (yellow on top). */
  goal?: Stage;
  highlight?: PieceFilter;
  /** Animate these moves when the card opens (with a replay button). Shown as "just watch". */
  play?: string;
}

export type Card =
  | { kind: "read"; title: string; body: string[]; cube?: CubeView }
  | {
      kind: "quiz";
      title: string;
      question: string;
      options: string[];
      answer: number;
      explain: string;
      /** Why each wrong option is wrong (shown when picked). */
      why?: (string | null)[];
      cube?: CubeView;
    }
  | {
      kind: "do";
      title: string;
      body: string[];
      moves: string;
      cube?: CubeView;
      /** Recall from memory: upcoming moves are hidden as "?" until pressed. */
      recall?: boolean;
      /** Practice is on screen only (lessons 4+), keep the real cube untouched. */
      screenOnly?: boolean;
    }
  | { kind: "coach"; stage: Stage; title: string };

export interface Lesson {
  id: string;
  part: string;
  title: string;
  summary: string;
  /** Shown when the lesson is finished: what the learner can now do. */
  canNow: string;
  cards: Card[];
  stage?: Stage;
}

const only = (kind: "center" | "edge" | "corner"): PieceFilter => (p) => p.kind === kind;
const withColor = (color: string): PieceFilter => (p) => p.kind === "center" || p.colors.includes(color as never);
const withoutColor = (color: string): PieceFilter => (p) => !p.colors.includes(color as never);
const yellowEdges: PieceFilter = (p) => p.kind === "center" || (p.kind === "edge" && p.colors.includes("yellow"));

/** Yellow on top (z2), then the inverse of `alg`: doing `alg` on this cube solves it. */
const before = (alg: string) => `z2 ${invertAlg(alg)}`;
const times = (alg: string, n: number) => Array(n).fill(alg).join(" ");

export const COURSE_1: Lesson[] = [
  // ---------------------------------------------------------------------------
  {
    id: "meet",
    part: "Foundations",
    title: "Meet the cube",
    summary: "Centers, edges and corners: see pieces, not stickers.",
    canNow: "tell centers, edges and corners apart, and know where any piece belongs from its colors.",
    cards: [
      {
        kind: "read",
        title: "26 pieces, not 54 stickers",
        body: [
          "A Rubik's cube has 6 faces with 9 stickers each. But it's really built from **26 small pieces** that move around.",
          "The first secret of solving: stop thinking about stickers and **start seeing pieces**. Drag the cube to look around it.",
        ],
        cube: {},
      },
      {
        kind: "read",
        title: "Centers stay put",
        body: [
          "The piece in the middle of each face is a **center**. It has just one sticker.",
          "Centers are fixed to the core: turning a face only spins its center in place. So **the center tells you the face's color**: the face with the red center will be all red when solved.",
        ],
        cube: { highlight: only("center"), play: "R U F'" },
      },
      {
        kind: "quiz",
        title: "Quick check",
        question: "When you turn faces, which pieces never leave their place?",
        options: ["Edges", "Corners", "Centers", "None of them"],
        answer: 2,
        explain: "Centers only spin in place; every other piece travels around.",
        why: ["Edges travel: watch one while you turn a face.", "Corners travel too.", null, "One kind of piece stays put. Look at the middle of each face."],
        cube: { highlight: only("center") },
      },
      {
        kind: "read",
        title: "Edges: 2 colors",
        body: [
          "The 12 **edges** sit between two centers and have **2 stickers**.",
          "The white–red edge belongs between the white and the red centers. Its colors tell you its home.",
        ],
        cube: { highlight: only("edge") },
      },
      {
        kind: "read",
        title: "Corners: 3 colors",
        body: ["The 8 **corners** sit where three faces meet and have **3 stickers**. The white–green–red corner lives where the white, green and red centers meet."],
        cube: { highlight: only("corner") },
      },
      {
        kind: "quiz",
        title: "Quick check",
        question: "How many stickers does a corner piece have?",
        options: ["1", "2", "3", "4"],
        answer: 2,
        explain: "Corners touch three faces, so they have three stickers.",
        why: ["One sticker: that's a center.", "Two stickers: that's an edge.", null, "No piece touches four faces."],
        cube: { highlight: only("corner") },
      },
      {
        kind: "read",
        title: "Opposite colors",
        body: [
          "Colors come in opposite pairs that never touch: **white–yellow**, **green–blue**, **red–orange**.",
          "That's why there's no white–yellow edge: those centers are on opposite sides.",
        ],
        cube: { highlight: only("center"), play: "x2" },
      },
      {
        kind: "quiz",
        title: "Quick check",
        question: "Which color is opposite white?",
        options: ["Green", "Yellow", "Red", "Blue"],
        answer: 1,
        explain: "White and yellow are always opposite. We'll solve with yellow on top and white on the bottom.",
        why: ["Green is opposite blue.", null, "Red is opposite orange.", "Blue is opposite green."],
      },
      {
        kind: "quiz",
        title: "Quick check",
        question: "Which color is opposite red?",
        options: ["Orange", "Yellow", "Blue", "White"],
        answer: 0,
        explain: "Red and orange are opposite (and look alike in dim light: careful when scanning!).",
        why: [null, "Yellow is opposite white.", "Blue is opposite green.", "White is opposite yellow."],
      },
      {
        kind: "read",
        title: "What solving means",
        body: [
          "**Solving = putting every piece in its home, turned the right way.** Each piece's colors tell you where home is.",
          "The highlighted white–green–red corner belongs where the white, green and red centers meet. On a scrambled cube it could be anywhere; your job is to bring it home.",
        ],
        cube: { setup: "R U R' F2 D L'", highlight: piecesWithColors([["white", "green", "red"], ["white"], ["green"], ["red"]]) },
      },
    ],
  },
  // ---------------------------------------------------------------------------
  {
    id: "moves",
    part: "Foundations",
    title: "Moves and notation",
    summary: "U D R L F B, primes, doubles and whole-cube turns.",
    canNow: "read any move in cube notation and do it on your cube.",
    cards: [
      {
        kind: "read",
        title: "Every face has a letter",
        body: [
          "Hold the cube with one face toward you: that's **F** (Front). The others are **B** (Back), **U** (Up), **D** (Down), **L** (Left) and **R** (Right).",
          "A letter alone means: **turn that face a quarter turn clockwise, as if you were looking straight at that face.**",
          "Do the **Your turn** exercises on your real cube too: they end where they started. Demos marked **Just watch** are only for watching.",
        ],
        cube: {},
      },
      {
        kind: "do",
        title: "Your first move: R",
        body: ["Turn the right face clockwise: press `R` (button or keyboard). On a real cube, the right side turns **away from you** (the front stickers go up)."],
        moves: "R",
      },
      {
        kind: "do",
        title: "Undo it: R'",
        body: ["An apostrophe means **counter-clockwise** (say \"R prime\"). `R'` undoes `R`. Press `R'` (or Shift+R)."],
        moves: "R'",
        cube: { setup: "R" },
      },
      {
        kind: "do",
        title: "Up: U and U'",
        body: ["`U` turns the top layer clockwise when you look down on it: the front stickers move to the **left**. Then undo with `U'`."],
        moves: "U U'",
      },
      {
        kind: "do",
        title: "Front: F and F'",
        body: ["`F` turns the face toward you clockwise, like a steering wheel turning right. Then `F'`."],
        moves: "F F'",
      },
      {
        kind: "do",
        title: "Left: L and L'",
        body: ["`L` is clockwise as seen from the left: the front stickers go **down** (the opposite of `R`). Then `L'`."],
        moves: "L L'",
      },
      {
        kind: "do",
        title: "Down and Back",
        body: [
          "`D` is clockwise seen from below: the front stickers move **right**.",
          "`B` is clockwise seen from behind. From the front, that means the **top row moves to the left**. Do `D D' B B'`.",
        ],
        moves: "D D' B B'",
      },
      {
        kind: "do",
        title: "Double turns",
        body: ["A **2** means a half turn: `R2` = `R R`. Direction doesn't matter. Do `R2` twice to get back."],
        moves: "R2 R2",
      },
      {
        kind: "read",
        title: "Turning the whole cube: x, y, z",
        body: [
          "Sometimes you turn the **whole cube** in your hands, not one face. `y` turns the whole cube like `U` (the front goes to the left). `x` turns it like `R`, `z` like `F`.",
          "Nothing gets scrambled: you're just looking at the cube from another side. The coach will ask for this later, e.g. \"turn the whole cube so red faces you\".",
        ],
        cube: { play: "y" },
      },
      {
        kind: "do",
        title: "Your turn: y and y'",
        body: ["Turn the whole cube with `y`, then back with `y'`. (Keyboard: Y, Shift+Y.)"],
        moves: "y y'",
      },
      {
        kind: "quiz",
        title: "Read the cube",
        question: "Watch the cube. Which move was that?",
        options: ["U", "U'", "D", "R'"],
        answer: 1,
        explain: "The top layer turned counter-clockwise (front stickers went right): U'.",
        why: ["Close! U moves the front stickers to the left; here they went right.", null, "D turns the bottom layer; here the top moved.", "R' turns the right side; here the top moved."],
        cube: { play: "U'" },
      },
      {
        kind: "quiz",
        title: "Read the cube",
        question: "And this one?",
        options: ["F'", "B", "F", "R"],
        answer: 2,
        explain: "The front face turned clockwise: F.",
        why: ["Right face, other direction: F' turns counter-clockwise.", "B turns the back; here the face toward you moved.", null, "R turns the right side; here the front face moved."],
        cube: { play: "F" },
      },
      {
        kind: "quiz",
        title: "Read the cube",
        question: "Last one: which move?",
        options: ["L", "R", "L'", "R'"],
        answer: 3,
        explain: "The right face turned toward you (front stickers went down): R'.",
        why: ["L turns the left side; here the right moved.", "Right face, other direction: R sends the front stickers up.", "L' turns the left side; here the right moved.", null],
        cube: { play: "R'" },
      },
    ],
  },
  // ---------------------------------------------------------------------------
  {
    id: "algorithm",
    part: "Foundations",
    title: "Your first algorithm",
    summary: "R U R' U': the move you'll use the most.",
    canNow: "do R U R' U' from memory, and you know it returns to the start after 6 times.",
    cards: [
      {
        kind: "read",
        title: "What's an algorithm?",
        body: [
          "An **algorithm** is a recipe: a fixed sequence of moves that does something useful.",
          "Your first one is `R U R' U'`. Cubers call it the \"sexy move\". You'll use it to put corners in place in lesson 6.",
        ],
        cube: {},
      },
      {
        kind: "read",
        title: "Watch it",
        body: ["Watch `R U R' U'` once. Most of the cube didn't change: only a few pieces on the **top and right** moved."],
        cube: { play: SEXY },
      },
      {
        kind: "do",
        title: "Your turn",
        body: ["Do `R U R' U'` (here and on your real cube). Say it as you go: \"right up, top left, right down, top right\"."],
        moves: SEXY,
      },
      {
        kind: "do",
        title: "Now from memory",
        body: ["Do it **5 more times** (6 in total). The moves are hidden: say them in your head. Watch what happens at the end…"],
        moves: times(SEXY, 5),
        recall: true,
        cube: { setup: SEXY },
      },
      {
        kind: "read",
        title: "Back where you started!",
        body: [
          "Six times `R U R' U'` brings the cube **exactly back** to where it started. That's handy: if you lose count, keep going and nothing is ruined.",
          "In lesson 6 you'll repeat it until a white corner drops into place.",
        ],
        cube: {},
      },
      {
        kind: "quiz",
        title: "Quick check",
        question: "How many times do you repeat R U R' U' to get back to the start?",
        options: ["2", "4", "6", "8"],
        answer: 2,
        explain: "Six times. Remember it: it's your safety net.",
        why: ["After 2 times the cube is still mixed up.", "Not yet, keep counting!", null, "You'd already have been back at the start after 6."],
      },
    ],
  },
  // ---------------------------------------------------------------------------
  {
    id: "daisy",
    part: "First layer",
    title: "The daisy",
    summary: "Four white edges around the yellow center.",
    canNow: "build the daisy: all four white edges around the yellow center.",
    stage: "daisy",
    cards: [
      {
        kind: "quiz",
        title: "Warm-up",
        question: "Which color is opposite white? (From lesson 1.)",
        options: ["Yellow", "Green", "Orange", "Blue"],
        answer: 0,
        explain: "White and yellow are opposite: so we solve with yellow on top and white on the bottom.",
        why: [null, "Green is opposite blue.", "Orange is opposite red.", "Blue is opposite green."],
      },
      {
        kind: "read",
        title: "Now: your cube",
        body: [
          "From here on, we solve **your** cube, layer by layer, with **yellow on top** and white on the bottom.",
          "Step one is the **daisy**: the four white edges around the yellow center, white facing up, like petals around a flower.",
        ],
        cube: { goal: "daisy", highlight: piecesWithColors([["yellow"], ["white", "green"], ["white", "red"], ["white", "blue"], ["white", "orange"]]) },
      },
      {
        kind: "read",
        title: "How",
        body: [
          "Work **one petal at a time**. Find a white edge and turn faces to lift it next to the yellow center.",
          "If lifting it would knock down a petal that's already up, first turn the top (`U`) to move that petal out of the way.",
          "The coach shows each step. Do it on your real cube, then press **Done**. Later it will ask you to decide first.",
        ],
      },
      { kind: "coach", stage: "daisy", title: "Build the daisy" },
    ],
  },
  {
    id: "cross",
    part: "First layer",
    title: "The white cross",
    summary: "Bring each petal down to the white center.",
    canNow: "turn a daisy into a white cross with every edge matching its side center.",
    stage: "cross",
    cards: [
      {
        kind: "quiz",
        title: "Warm-up",
        question: "What does U' do? (From lesson 2.)",
        options: ["Top layer, front stickers go right", "Top layer, front stickers go left", "Right side, front stickers go down", "Whole cube turns"],
        answer: 0,
        explain: "U' turns the top counter-clockwise: the front stickers move right.",
        why: [null, "That's U (clockwise).", "That's R'.", "That's y'."],
      },
      {
        kind: "read",
        title: "Goal: a white cross",
        body: [
          "Bring each petal down to the white side, matching its other color with the centers.",
          "Turn the top until a petal's side color matches the center below it, then turn that face **twice**: the edge drops to the bottom. Repeat for all four.",
        ],
        cube: { goal: "cross", highlight: (p) => p.kind === "center" || (p.kind === "edge" && p.colors.includes("white")) },
      },
      {
        kind: "quiz",
        title: "Think it through",
        question: "A petal's side color matches the center right below it. What's next?",
        options: ["Turn that face twice", "Turn the top once more", "Do R U R' U'", "Turn the whole cube"],
        answer: 0,
        explain: "Turning that face twice (e.g. F2) drops the edge to the white side, right where it belongs.",
        why: [null, "It's already lined up: turning the top would undo that.", "That's for corners (lesson 6).", "No need: the face is right there."],
      },
      {
        kind: "do",
        title: "Practice: drop a petal",
        body: ["On screen only: the white–green petal is above the green center. Bring it down with a double turn of the front: `F2`."],
        moves: "F2",
        screenOnly: true,
        cube: { setup: "z2 F2", highlight: piecesWithColors([["white", "green"], ["green"], ["white"]]) },
      },
      { kind: "coach", stage: "cross", title: "Bring the petals down" },
    ],
  },
  {
    id: "corners",
    part: "First layer",
    title: "White corners",
    summary: "Finish the first layer with R U R' U'.",
    canNow: "insert white corners with R U R' U' and finish the whole first layer.",
    stage: "corners",
    cards: [
      {
        kind: "do",
        title: "Warm-up: from memory",
        body: ["Do `R U R' U'` from memory (lesson 3). On screen only."],
        moves: SEXY,
        recall: true,
        screenOnly: true,
      },
      {
        kind: "read",
        title: "Goal: the whole white layer",
        body: [
          "Find a white corner on top. Turn the top until it's right **above its spot** (between the two centers that match its colors).",
          "Turn the whole cube so that spot is at the **front-right**, then repeat `R U R' U'` until the corner drops in with white facing down.",
          "If no white corner is on top but one sits in the bottom layer in the wrong spot (or twisted), bring it to the front-right and do `R U R' U'` once to lift it out.",
        ],
        cube: { goal: "corners", highlight: withColor("white") },
      },
      {
        kind: "do",
        title: "Practice: insert a corner",
        body: ["On screen only: the white corner is above its spot at the front-right. Repeat `R U R' U'` until it drops in. Here it takes **3** times."],
        moves: times(SEXY, 3),
        screenOnly: true,
        cube: { setup: before(times(SEXY, 3)), highlight: piecesWithColors([["white", "green", "orange"]]) },
      },
      { kind: "coach", stage: "corners", title: "Insert the white corners" },
    ],
  },
  {
    id: "middle",
    part: "Second layer",
    title: "Middle layer",
    summary: "Insert the four middle edges left or right.",
    canNow: "spot a middle-layer edge and insert it left or right: two layers solved.",
    stage: "middle",
    cards: [
      {
        kind: "quiz",
        title: "Warm-up",
        question: "How many times does R U R' U' take to get back to the start?",
        options: ["4", "6", "8", "12"],
        answer: 1,
        explain: "Six. Lesson 3's safety net.",
        why: ["Not yet: keep counting.", null, "You'd be back at the start after 6.", "Too many."],
      },
      {
        kind: "read",
        title: "Goal: two layers done",
        body: [
          "Find a top edge **without yellow**. Turn the top until its front color matches the center below it: an upside-down **T**.",
          "Now look at its **top** color. It tells you where the edge goes: to the right or to the left.",
        ],
        cube: { goal: "middle", highlight: withoutColor("yellow") },
      },
      {
        kind: "quiz",
        title: "Recognise the case",
        question: "The highlighted edge makes a T with the green center. Its top color is orange. Where does it go?",
        options: ["Right (orange is on the right)", "Left", "It's already in place"],
        answer: 0,
        explain: "Its top color matches the right-hand center, so it goes down to the right.",
        why: [null, "The left center is red; the top color (orange) matches the right one.", "It's still on top: it needs to go down into the middle layer."],
        cube: { setup: before(RIGHT_INSERT), highlight: piecesWithColors([["green", "orange"], ["green"], ["orange"], ["red"]]) },
      },
      {
        kind: "do",
        title: "Practice: right insert",
        body: ["On screen only. Edge goes right: `U R U' R' U' F' U F`. (Away, up, back, then fix the corner from the front.)"],
        moves: RIGHT_INSERT,
        screenOnly: true,
        cube: { setup: before(RIGHT_INSERT), highlight: piecesWithColors([["green", "orange"]]) },
      },
      {
        kind: "do",
        title: "Practice: left insert",
        body: ["On screen only. Edge goes left: the mirror image, `U' L' U L U F U' F'`."],
        moves: LEFT_INSERT,
        screenOnly: true,
        cube: { setup: before(LEFT_INSERT), highlight: piecesWithColors([["green", "red"]]) },
      },
      { kind: "coach", stage: "middle", title: "Insert the middle edges" },
    ],
  },
  {
    id: "yellow-cross",
    part: "Last layer",
    title: "Yellow cross",
    summary: "Dot, L, line, cross with F R U R' U' F'.",
    canNow: "recognise dot, L and line, and make the yellow cross.",
    stage: "yellowCross",
    cards: [
      {
        kind: "do",
        title: "Warm-up: from memory",
        body: ["Do the **right insert** from lesson 7, from memory. On screen only."],
        moves: RIGHT_INSERT,
        recall: true,
        screenOnly: true,
        cube: { setup: before(RIGHT_INSERT) },
      },
      {
        kind: "read",
        title: "Goal: a yellow cross on top",
        body: [
          "Look at the top: you'll see a yellow **dot**, an **L**, a **line**, or already a cross.",
          "One algorithm moves you one shape forward each time: `F R U R' U' F'`. Dot → L → line → cross.",
        ],
        cube: { goal: "yellowCross", highlight: yellowEdges },
      },
      {
        kind: "quiz",
        title: "Recognise the case",
        question: "Look at the top. Which shape is this?",
        options: ["Dot", "L", "Line", "Cross"],
        answer: 1,
        explain: "Two yellow edges side by side, plus the center: an L. Hold it at the back and left before the algorithm.",
        why: ["A dot has only the yellow center up.", null, "A line goes straight across, through the center.", "A cross has all four edges up."],
        cube: { setup: before(`${YELLOW_CROSS} ${YELLOW_CROSS}`), highlight: yellowEdges },
      },
      {
        kind: "quiz",
        title: "Recognise the case",
        question: "And this one?",
        options: ["Dot", "L", "Line", "Cross"],
        answer: 2,
        explain: "Straight across: a line. Hold it left-to-right and one algorithm finishes the cross.",
        why: ["A dot has only the yellow center up.", "An L bends at the center; this one goes straight across.", null, "Two edges are still missing."],
        cube: { setup: before(YELLOW_CROSS), highlight: yellowEdges },
      },
      {
        kind: "do",
        title: "Practice: line to cross",
        body: ["On screen only. The line is held left-to-right: do `F R U R' U' F'`."],
        moves: YELLOW_CROSS,
        screenOnly: true,
        cube: { setup: before(YELLOW_CROSS), highlight: yellowEdges },
      },
      { kind: "coach", stage: "yellowCross", title: "Make the yellow cross" },
    ],
  },
  {
    id: "yellow-edges",
    part: "Last layer",
    title: "Match the yellow edges",
    summary: "Line the cross up with the side centers.",
    canNow: "line up the yellow cross with its side centers.",
    stage: "yellowEdges",
    cards: [
      {
        kind: "quiz",
        title: "Warm-up",
        question: "Which algorithm makes the yellow cross? (Lesson 8.)",
        options: ["F R U R' U' F'", "R U R' U'", "U R U' L' U R' U' L", "R' D' R D"],
        answer: 0,
        explain: "F R U R' U' F': dot → L → line → cross.",
        why: [null, "That's your corner-inserting move from lesson 3.", "That one is coming in lesson 10.", "That one is for the last lesson."],
      },
      {
        kind: "read",
        title: "Goal: edges match their centers",
        body: [
          "Turn the top until **two** yellow edges match the centers below them.",
          "Hold those two at the **back and right**, then do `R U R' U R U2 R' U`. If the matching two are **opposite** each other, do it once from anywhere, then turn the top until two neighbouring edges match.",
        ],
        cube: { goal: "yellowEdges", highlight: yellowEdges, play: SUNE_U },
      },
      {
        kind: "do",
        title: "Practice: swap two edges",
        body: ["On screen only. Matching edges are at the back and right: do `R U R' U R U2 R' U`."],
        moves: SUNE_U,
        screenOnly: true,
        cube: { setup: before(SUNE_U), highlight: yellowEdges },
      },
      { kind: "coach", stage: "yellowEdges", title: "Match the yellow edges" },
    ],
  },
  {
    id: "corner-position",
    part: "Last layer",
    title: "Yellow corners: placement",
    summary: "Get each corner to its home with U R U' L' U R' U' L.",
    canNow: "move every yellow corner to its home with U R U' L' U R' U' L.",
    stage: "cornerPosition",
    cards: [
      {
        kind: "do",
        title: "Warm-up: from memory",
        body: ["Do the **yellow cross** algorithm from lesson 8, from memory. On screen only."],
        moves: YELLOW_CROSS,
        recall: true,
        screenOnly: true,
        cube: { setup: before(YELLOW_CROSS) },
      },
      {
        kind: "read",
        title: "Goal: every corner at home",
        body: [
          "A corner is **at home** when its colors match the three centers around it, even if it's twisted.",
          "Hold a correct corner at the **front-right** and do `U R U' L' U R' U' L`: it cycles the other three. Repeat until all are home. If none is home yet, do it once from anywhere.",
        ],
        cube: { goal: "cornerPosition", highlight: withColor("yellow"), play: NIKLAS },
      },
      {
        kind: "do",
        title: "Practice: cycle the corners",
        body: ["On screen only. The front-right corner is home: do `U R U' L' U R' U' L`."],
        moves: NIKLAS,
        screenOnly: true,
        cube: { setup: before(NIKLAS), highlight: withColor("yellow") },
      },
      { kind: "coach", stage: "cornerPosition", title: "Place the yellow corners" },
    ],
  },
  {
    id: "corner-orient",
    part: "Last layer",
    title: "Yellow corners: twist",
    summary: "R' D' R D, corner by corner. Your first solve!",
    canNow: "solve a Rubik's cube from any scramble. Congratulations!",
    stage: "cornerOrient",
    cards: [
      {
        kind: "do",
        title: "Warm-up: from memory",
        body: ["Do the **edge-swap** algorithm from lesson 9, from memory. On screen only."],
        moves: SUNE_U,
        recall: true,
        screenOnly: true,
        cube: { setup: before(SUNE_U) },
      },
      {
        kind: "read",
        title: "The final step",
        body: [
          "Hold a twisted corner at the **front-right** and repeat `R' D' R D` until its yellow faces up (2 or 4 times).",
          "The bottom layers will look **scrambled** midway: that's normal! Then turn **only the top layer** (`U`) to bring the next twisted corner to the front-right, and repeat. At the end everything falls into place.",
        ],
        cube: { goal: "cornerOrient" },
      },
      {
        kind: "do",
        title: "Practice: twist one corner",
        body: ["On screen only. Repeat `R' D' R D` twice and watch the front-right corner turn yellow-up, and the bottom fix itself."],
        moves: times(CORNER_TWIST, 2),
        screenOnly: true,
        cube: { setup: before(times(CORNER_TWIST, 2)) },
      },
      { kind: "coach", stage: "cornerOrient", title: "Finish your cube" },
    ],
  },
];
