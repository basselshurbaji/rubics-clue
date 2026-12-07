# Rubics Clue

Helps people understand the Rubik's cube and solve it, from beginner to advanced.

Open it and you see the cube. Press **Learn the cube** and a short course takes you from "what is a corner?" to solving your own cube, coached step by step.

![Home: the cube, center stage](docs/screenshots/01-home.png)

## Course 1: Your first solve

Eleven short lessons, using the beginner (daisy) method.

![Course overview](docs/screenshots/02-course.png)

| Part | Lessons | Taught on |
|---|---|---|
| Foundations | Meet the cube · Moves and notation · Your first algorithm (`R U R' U'`) | a cube on screen. Every exercise ends where it started, so you can copy the moves on your real cube |
| First layer | The daisy · The white cross · White corners | **your own cube** |
| Second layer | Middle layer | your own cube |
| Last layer | Yellow cross · Match the yellow edges · Yellow corners: placement · Yellow corners: twist | your own cube |

### Learn by seeing and doing

Pieces light up while the rest of the cube dims. Demos are labelled **Just watch**. Exercises make you press the real moves, and a wrong move gets specific feedback, such as "Right face, other direction: in R', the front stickers go down."

| Pieces, not stickers | Moves and notation |
|---|---|
| ![Lesson 1: centers highlighted](docs/screenshots/03-lesson-pieces.png) | ![Lesson 2: your first move](docs/screenshots/04-lesson-moves.png) |

Each solving lesson follows the same rhythm:
1. a **recall warm-up** from an earlier lesson
2. the **goal**
3. **recognise the case** (a quiz)
4. **practise** the algorithm on screen
5. the coach on your real cube

![Lesson 7: recognise the case](docs/screenshots/05-lesson-recognise.png)

### The coach

The coach works with your real cube, which it gets in one of three ways: you scramble it along with the app (20 moves, no camera), you scan it, or you use a virtual practice cube.

At each step the coach looks at your cube's current state and gives the next small step: what to do and why, which piece to watch, and how to hold the cube.
- **Show me** animates it; you copy it and press **Done**.
- The first time a decision comes up, the coach shows it as a worked example. After that it asks you first ("Left or right algorithm?", "Dot, L or line?").
- Algorithms you've done before start hidden, as a from-memory challenge.

![Coach: next step on your cube](docs/screenshots/06-coach-step.png)

After each algorithm, a **quick check** shows what your cube's top and front should look like. If yours doesn't match, it tells you how to undo the step, or offers a rescan.

![Coach: does your real cube still match?](docs/screenshots/07-coach-check.png)

### Camera scan

Show the 6 faces in any order, any way up.
- The scanner captures automatically once the face is steady and clean.
- A cube-shaped map shows which centers are still left to scan.
- Colors are matched against your own cube's centers in your lighting.
- Any sticker it isn't sure about is outlined for you to check.

![Scanning (headless browser test camera feed)](docs/screenshots/08-scan.png)

### Mixed practice

A random cube at a random step. Say which step it's at, then the coach takes you through it.

![Mixed practice](docs/screenshots/09-practice.png)

## Run

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # 59 tests: cube engine, scan, coach, lesson content
```

To regenerate the screenshots, start the dev server, then:

```bash
npx playwright install chromium   # once
node scripts/screenshots.mjs http://localhost:5173
```

## How it works

**Rendering and animation:** [cubing.js](https://github.com/cubing/cubing.js) `TwistyPlayer`, the engine behind alg.cubing.net and Twizzle.

**Cube model:** `src/cube/`
- `model.ts`: a `CubeState` is the 54 visible stickers, grouped by face. It converts to and from Kociemba facelet strings.
- `pattern.ts`: converts stickers to and from cubing.js `KPattern`, and validates that a state is physically reachable. It catches impossible pieces, a twisted corner, a flipped edge, two swapped pieces, and impossible center arrangements.
- `facelets.ts`: a fast sticker engine used for searches, checked against cubing.js on random sequences, including slices, wide moves and whole-cube rotations.

**Cube component:** `src/components/Cube.tsx`

```tsx
<Cube ref={cube} speed={1} highlight={piecesWithColors([["white", "red"]])} onStateChange={setState} />

await cube.current.setState(state);                       // instant, validated
await cube.current.move("R U R' U'");                     // animated, queued
await cube.current.move("R1 U1' (R U)2 [R, U] M2 x y' Rw");
```

**Scan:** `src/scan/`
- Colors are matched against the cube's own centers using a perceptual color distance (CIEDE2000), with exactly 9 stickers per color.
- Each photo's exposure and white balance are estimated and corrected.
- Faces are identified from all 6 centers together.
- Orientation comes from trying all 4,096 face rotations and keeping the ones that form a real cube. If more than one fits, the face is flagged for review, not guessed.

**Coach:** `src/course/beginner.ts` plans the next explainable step for any cube state. A test solves 300 random cubes end to end, stage by stage, checking that no stage undoes an earlier one.

**Lessons:** `src/course/lessons.ts`. `lessons.test.ts` checks that every practice setup starts on the case its text describes and that the highlighted pieces are the ones named.

The learning design follows a review against published guidance: cognitive load and worked examples, Mayer's multimedia principles, retrieval and spaced practice, interleaving, Hattie & Timperley and Shute on feedback, and WCAG.
