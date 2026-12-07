# Rubics Clue

Helps people understand the Rubik's cube and solve it, from beginner to advanced.

What's in it:

- **Cube component:** a 3D animated cube that can be set to any state and turned with standard notation.
- **Camera scan:** show the 6 faces in any order and any rotation. Auto-capture when steady, lighting correction, and a review step with uncertain stickers outlined.
- **Course 1, "Your first solve":** 11 lessons. Lessons 1–3 cover pieces, notation and R U R' U'. In lessons 4–11 a coach takes you through solving your own cube with the beginner (daisy) method.
- **Mixed practice:** a random cube at a random step; name the step, then solve it.

## Run

```bash
npm install
npm run dev     # playground at http://localhost:5173
npm test        # conversion + validation tests
```

## How it works

- **Rendering and animation:** [cubing.js](https://github.com/cubing/cubing.js) `TwistyPlayer` (the engine behind alg.cubing.net / Twizzle).
- **State model:** `src/cube/model.ts`. A `CubeState` is the 54 visible stickers, grouped by face (`U R F D L B`, 9 each, row-major, standard unfolded-net layout). It's what a person (or a camera) sees, and it converts to/from Kociemba facelet strings.
- **Bridge:** `src/cube/pattern.ts` converts stickers ⇄ cubing.js `KPattern` (pieces + orientations) and validates that a state is physically reachable. Validation catches:
  - wrong color counts
  - impossible pieces
  - duplicate pieces
  - a twisted corner
  - a flipped edge
  - swap parity
  - invalid center arrangement

  Any whole-cube orientation is allowed.
- **Component:** `src/components/Cube.tsx`

```tsx
const cube = useRef<CubeHandle>(null);
<Cube ref={cube} speed={1} showHiddenStickers onStateChange={setState} />

await cube.current.setState(state);        // instant, validated → { ok } | { ok: false, messages }
await cube.current.move("R U R' U'");      // animated, queued
await cube.current.move("R1 U1' (R U)2 [R, U] M2 x y' Rw");
await cube.current.reset();
```

Conversions are tested against an independent 3D sticker simulator on random scrambles (`src/cube/pattern.test.ts`).

- **Course engine:** `src/course/beginner.ts` gives the next explainable step for any cube state. A test solves 300 random cubes end to end.
  - `src/cube/facelets.ts` is a fast sticker engine used for searching, checked against cubing.js.
  - `src/course/lessons.ts` holds the lesson content. Its practice setups and claims are tested in `lessons.test.ts`.
- **Scan:** `src/scan/`. Colors are matched against the cube's own centers, with per-photo gain correction and exactly 9 stickers per color. The face orientation is solved by checking which arrangements make a real cube.
