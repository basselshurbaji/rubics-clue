import { Alg, Move } from "cubing/alg";
import type { KPuzzle } from "cubing/kpuzzle";

export type ParsedMoves = { ok: true; moves: Move[] } | { ok: false; error: string };

/**
 * Parses standard cube notation into a flat list of moves, rejecting anything
 * the 3x3x3 can't do. Supports:
 *   face turns   R U F D L B  with ' (counter-clockwise), 2 (half turn), 1 (explicit single)
 *   wide turns   Rw r ... (lowercase = wide)
 *   slices       M E S
 *   rotations    x y z
 *   grouping     (R U)2,  commutators [R, U],  conjugates [R: U]
 */
export function parseMoves(kpuzzle: KPuzzle, input: string): ParsedMoves {
  let alg: Alg;
  try {
    alg = new Alg(input);
  } catch (e) {
    return { ok: false, error: `Can't read "${input}": ${(e as Error).message}` };
  }
  const moves = [...alg.experimentalLeafMoves()];
  for (const m of moves) {
    try {
      kpuzzle.moveToTransformation(m);
    } catch {
      return { ok: false, error: `"${m.toString()}" isn't a valid 3x3x3 move.` };
    }
  }
  return { ok: true, moves };
}

/** The 18 outer face turns, useful for move pads. */
export const FACE_TURNS = ["U", "D", "R", "L", "F", "B"].flatMap((f) => [f, `${f}'`, `${f}2`]);
