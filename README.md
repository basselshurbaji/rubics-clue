# Rubics Clue

Helps people understand the Rubik's cube and solve it, from beginner to advanced.

**Step 1 (this commit): the cube component.** A 3D animated cube that can be set to any state and turned with standard notation.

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

## Next

Camera scan: detect sticker colors per face → `CubeState` → validate → `cube.setState(...)`.
