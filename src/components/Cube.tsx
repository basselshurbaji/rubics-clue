import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { TwistyPlayer } from "cubing/twisty";
import type { Move } from "cubing/alg";
import { WESTERN_SCHEME, type Color, type CubeState, type Face } from "../cube/model";
import { parseMoves } from "../cube/moves";
import {
  CENTER_SLOTS,
  CORNER_SLOTS,
  EDGE_SLOTS,
  describeIssue,
  getKPuzzle,
  patternToState,
  patternToTransformation,
  stateToPattern,
  type ValidationIssue,
} from "../cube/pattern";
import { solvedState } from "../cube/model";

export type SetStateResult = { ok: true } | { ok: false; issues: ValidationIssue[]; messages: string[] };

export interface CubeHandle {
  /** Instantly shows `state` (no animation). Invalid states are rejected and the cube is left unchanged. */
  setState(state: CubeState): Promise<SetStateResult>;
  /** Animates moves in standard notation, e.g. "R U R' U'". Calls are queued and play in order. */
  move(alg: string): Promise<void>;
  /** Back to solved, instantly. */
  reset(): Promise<void>;
  /** Current state (after any queued moves have finished). */
  getState(): Promise<CubeState>;
  /** Drops queued moves that haven't started yet. */
  cancelQueued(): void;
}

export interface CubeProps {
  ref?: Ref<CubeHandle>;
  /** Initial state; defaults to solved. Later changes are applied instantly. */
  state?: CubeState;
  /** Animation speed multiplier (1 = ~0.5s per quarter turn). */
  speed?: number;
  /** Show the hidden back-side stickers floating behind the cube. */
  showHiddenStickers?: boolean;
  /** Pieces to show in full color; everything else is dimmed. Omit to show all. */
  highlight?: PieceFilter | null;
  /** Let the user orbit the camera by dragging. */
  draggable?: boolean;
  /** Fired after every state change (setState, each animated move, reset). */
  onStateChange?: (state: CubeState) => void;
  className?: string;
}

const BASE_MOVE_MS = 500; // cubing.js catch-up duration at tempoScale 1

/**
 * 3D Rubik's cube backed by cubing.js's <twisty-player>.
 *
 * The player shows `setupTransformation` (the state we set) followed by
 * `alg` (moves made since then). Moves are animated one at a time.
 */
export function Cube({
  ref,
  state,
  speed = 1,
  showHiddenStickers = true,
  draggable = true,
  highlight = null,
  onStateChange,
  className,
}: CubeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<TwistyPlayer | null>(null);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const generationRef = useRef(0); // bumped by cancelQueued() to drop pending work
  const speedRef = useRef(speed);
  const onChangeRef = useRef(onStateChange);
  speedRef.current = speed;
  onChangeRef.current = onStateChange;

  // Mount the player once.
  useEffect(() => {
    const player = new TwistyPlayer({
      puzzle: "3x3x3",
      alg: "",
      visualization: "3D",
      background: "none",
      controlPanel: "none",
      hintFacelets: showHiddenStickers ? "floating" : "none",
      experimentalDragInput: draggable ? "auto" : "none",
      tempoScale: speedRef.current,
    });
    player.style.width = "100%";
    player.style.height = "100%";
    containerRef.current!.appendChild(player);
    playerRef.current = player;
    return () => {
      player.remove();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (playerRef.current) playerRef.current.tempoScale = speed;
  }, [speed]);
  useEffect(() => {
    if (playerRef.current) playerRef.current.hintFacelets = showHiddenStickers ? "floating" : "none";
  }, [showHiddenStickers]);
  useEffect(() => {
    if (playerRef.current) playerRef.current.experimentalDragInput = draggable ? "auto" : "none";
  }, [draggable]);

  // Highlighting: dim every piece the filter rejects. Masks follow piece identity, so a
  // highlighted piece stays highlighted wherever it moves.
  const maskJson = JSON.stringify(buildMask(highlight));
  useEffect(() => {
    if (playerRef.current) playerRef.current.experimentalStickeringMaskOrbits = JSON.parse(maskJson);
  }, [maskJson]);

  /** Runs `task` after everything already queued; skipped if cancelQueued() happens first. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const gen = generationRef.current;
    const run = queueRef.current.then(() => {
      if (gen !== generationRef.current) throw new CancelledError();
      return task();
    });
    queueRef.current = run.catch(() => undefined);
    return run;
  }

  async function currentState(): Promise<CubeState> {
    const pattern = await playerRef.current!.experimentalModel.currentPattern.get();
    return patternToState(pattern);
  }

  async function emitChange() {
    if (onChangeRef.current) onChangeRef.current(await currentState());
  }

  async function applyStateNow(next: CubeState): Promise<SetStateResult> {
    const player = playerRef.current;
    if (!player) return { ok: false, issues: [], messages: ["Cube is not mounted."] };
    const kpuzzle = await getKPuzzle();
    const parsed = stateToPattern(kpuzzle, next);
    if (!parsed.ok) return { ok: false, issues: parsed.issues, messages: parsed.issues.map(describeIssue) };
    player.alg = "";
    player.experimentalModel.setupTransformation.set(patternToTransformation(parsed.pattern));
    await emitChange();
    return { ok: true };
  }

  function animateMove(move: Move): Promise<void> {
    const player = playerRef.current!;
    const model = player.experimentalModel;
    return new Promise((resolve) => {
      let started = false;
      const listener = (c: { move: Move | null }) => {
        if (c.move) started = true;
        else if (started) done();
      };
      // Safety net in case the animation is interrupted (tab hidden, etc).
      const timeout = setTimeout(done, BASE_MOVE_MS / Math.max(speedRef.current, 0.05) + 400);
      function done() {
        clearTimeout(timeout);
        model.catchUpMove.removeFreshListener(listener);
        resolve();
      }
      model.catchUpMove.addFreshListener(listener);
      player.experimentalAddMove(move);
    });
  }

  useImperativeHandle(ref, () => ({
    setState: (next) => enqueue(() => applyStateNow(next)),
    reset: () => enqueue(async () => void (await applyStateNow(solvedState()))),
    getState: () => enqueue(currentState),
    cancelQueued: () => {
      generationRef.current++;
    },
    move: async (alg) => {
      const parsed = parseMoves(await getKPuzzle(), alg);
      if (!parsed.ok) throw new Error(parsed.error);
      const gen = generationRef.current;
      await Promise.all(
        parsed.moves.map((m) =>
          enqueue(async () => {
            if (gen !== generationRef.current) return;
            await animateMove(m);
            await emitChange();
          }).catch((e) => {
            if (!(e instanceof CancelledError)) throw e;
          }),
        ),
      );
    },
  }));

  // Apply the `state` prop on mount and whenever it changes.
  useEffect(() => {
    if (!state) return;
    enqueue(() => applyStateNow(state)).then((r) => {
      if (!r.ok) console.warn("[Cube] invalid state prop:", r.messages);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return <div ref={containerRef} className={className} style={{ width: "100%", height: "100%" }} />;
}

class CancelledError extends Error {}

export type PieceKind = "center" | "edge" | "corner";
export type PieceFilter = (piece: { kind: PieceKind; colors: Color[] }) => boolean;

/** Highlight pieces whose colors are exactly one of `sets` (order ignored). */
export function piecesWithColors(sets: readonly (readonly Color[])[]): PieceFilter {
  return ({ colors }) => sets.some((set) => set.length === colors.length && set.every((c) => colors.includes(c)));
}

function buildMask(filter: PieceFilter | null) {
  const orbit = (names: string[], kind: PieceKind) => ({
    pieces: names.map((name) => {
      const colors = [...name].map((f) => WESTERN_SCHEME[f as Face]);
      const m = !filter || filter({ kind, colors }) ? "regular" : "dim";
      return { facelets: colors.map(() => m) };
    }),
  });
  return {
    orbits: {
      EDGES: orbit(EDGE_SLOTS, "edge"),
      CORNERS: orbit(CORNER_SLOTS, "corner"),
      CENTERS: orbit(CENTER_SLOTS, "center"),
    },
  };
}
