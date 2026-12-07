import { useMemo, useRef, useState } from "react";
import { Cube, type CubeHandle } from "../Cube";
import { solvedState } from "../../cube/model";
import { applyAlg, toFlat, type Flat } from "../../cube/facelets";

/** 20 random face turns, never the same face twice in a row. */
export function randomScramble(length = 20): string[] {
  const faces = ["U", "D", "R", "L", "F", "B"];
  const out: string[] = [];
  while (out.length < length) {
    const f = faces[Math.floor(Math.random() * 6)];
    if (out.length && out[out.length - 1][0] === f) continue;
    out.push(f + ["", "'", "2"][Math.floor(Math.random() * 3)]);
  }
  return out;
}

/**
 * Scramble along with the app: the learner starts from a solved cube and follows
 * the moves one by one on their real cube. The app then knows the exact state,
 * no camera needed (and it's notation practice).
 */
export function ScrambleFlow({ onDone, onCancel }: { onDone: (cube: Flat) => void; onCancel: () => void }) {
  const moves = useMemo(() => randomScramble(), []);
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const cubeRef = useRef<CubeHandle>(null);
  const solved = useMemo(() => solvedState(), []);

  async function nextMove() {
    if (busy || i >= moves.length) return;
    setBusy(true);
    await cubeRef.current!.move(moves[i]);
    setI(i + 1);
    setBusy(false);
  }

  async function restart() {
    await cubeRef.current!.setState(solved);
    setI(0);
  }

  return (
    <div className="scanner-backdrop" role="dialog" aria-label="Scramble your cube">
      <div className="scanner">
        <div className="scanner-head">
          <h2>Scramble your cube with me</h2>
          <button onClick={onCancel} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="scanner-body">
          <div className="camera scramble-cube">
            <Cube ref={cubeRef} state={solved} showHiddenStickers={false} />
          </div>
          <div className="scanner-side">
            <p className="how">
              Start with a <b>solved</b> cube: <b>white on top, green facing you</b>. Do each move on your cube, then press <b>Next move</b>.
            </p>
            <div className="chips" aria-live="polite">
              {moves.map((m, k) => (
                <span key={k} className={k < i ? "chip done" : k === i ? "chip now" : "chip"}>
                  {k < i ? `✓ ${m}` : m}
                </span>
              ))}
            </div>
            <p className="muted small">
              {i < moves.length ? `Move ${i + 1} of ${moves.length}: ${moves[i]}` : "All done! Your cube should look like the one on screen."}
            </p>
            {i < moves.length ? (
              <button className="primary big" onClick={nextMove} disabled={busy}>
                Next move ({moves[i]})
              </button>
            ) : (
              <button className="primary big" onClick={() => onDone(applyAlg(toFlat(solved), moves.join(" ")))}>
                ✓ My cube matches: let's go
              </button>
            )}
            <div className="row small-links">
              <button className="link" onClick={restart} disabled={busy || i === 0}>
                Lost track? Start over (solve it first)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
