import { useEffect, useRef, useState } from "react";
import { randomScrambleForEvent } from "cubing/scramble";
import { Cube, type CubeHandle } from "../components/Cube";
import { CubeNet, STICKER_HEX } from "../components/CubeNet";
import { Scanner } from "../components/Scanner";
import {
  COLORS,
  cloneState,
  fromFaceletString,
  solvedState,
  toFaceletString,
  type Color,
  type CubeState,
  type Face,
} from "../cube/model";
import { applyAlgToState } from "../cube/pattern";
import { FACE_TURNS } from "../cube/moves";

const EXTRA_MOVES = ["M", "M'", "E", "E'", "S", "S'", "x", "y", "z", "r", "u", "f"];

// Keyboard: face letter = clockwise, Shift+letter = counter-clockwise.
const KEY_FACES = new Set(["u", "d", "r", "l", "f", "b", "m", "e", "s", "x", "y", "z"]);

export default function Playground() {
  const cube = useRef<CubeHandle>(null);
  const [live, setLive] = useState<CubeState>(solvedState());
  const [history, setHistory] = useState<string[]>([]);
  const [algInput, setAlgInput] = useState("R U R' U'");
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [showHidden, setShowHidden] = useState(true);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CubeState>(solvedState());
  const [brush, setBrush] = useState<Color>("white");
  const [issues, setIssues] = useState<string[]>([]);
  const [faceletText, setFaceletText] = useState("");
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(alg: string) {
    setError(null);
    try {
      await cube.current!.move(alg);
      setHistory((h) => [...h, alg]);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function setCubeState(state: CubeState, label: string) {
    const r = await cube.current!.setState(state);
    if (!r.ok) {
      setIssues(r.messages);
      return false;
    }
    setIssues([]);
    setHistory([label]);
    return true;
  }

  async function scramble() {
    cube.current!.cancelQueued();
    const alg = (await randomScrambleForEvent("333")).toString();
    await setCubeState(await applyAlgToState(solvedState(), alg), `scramble: ${alg}`);
  }

  async function reset() {
    cube.current!.cancelQueued();
    await cube.current!.reset();
    setHistory([]);
    setIssues([]);
  }

  function startEditing() {
    setDraft(cloneState(live));
    setIssues([]);
    setEditing(true);
  }

  function paint(face: Face, index: number) {
    setDraft((d) => {
      const next = cloneState(d);
      next[face][index] = brush;
      return next;
    });
  }

  async function applyDraft() {
    if (await setCubeState(draft, "custom state")) setEditing(false);
  }

  async function importFacelets() {
    try {
      const state = fromFaceletString(faceletText);
      if (editing) setDraft(state);
      else await setCubeState(state, "imported");
    } catch (e) {
      setIssues([(e as Error).message]);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (scanning || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (!KEY_FACES.has(k)) return;
      e.preventDefault();
      const base = /^[xyz]$/.test(k) ? k : k.toUpperCase();
      run(base + (e.shiftKey ? "'" : ""));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="playground">
      <main>
        <section className="stage">
          <Cube
            ref={cube}
            speed={speed}
            showHiddenStickers={showHidden}
            onStateChange={setLive}
          />
          <div className="stage-hint">Drag to look around · keys U D R L F B M E S X Y Z (Shift = ')</div>
        </section>

        <aside className="panel">
          <div className="card">
            <h2>Moves</h2>
            <div className="pad">
              {FACE_TURNS.map((m) => (
                <button key={m} className="move" onClick={() => run(m)}>
                  {m}
                </button>
              ))}
            </div>
            <div className="pad pad-extra">
              {EXTRA_MOVES.map((m) => (
                <button key={m} className="move ghost" onClick={() => run(m)}>
                  {m}
                </button>
              ))}
            </div>
            <form
              className="alg-form"
              onSubmit={(e) => {
                e.preventDefault();
                run(algInput);
              }}
            >
              <input
                value={algInput}
                onChange={(e) => setAlgInput(e.target.value)}
                placeholder="e.g. R U R' U' or (R U)2 or [R, U]"
                spellCheck={false}
              />
              <button type="submit" className="primary">
                Play
              </button>
            </form>
            {error && <p className="error">{error}</p>}
            <button className="primary big" onClick={() => { setNotice(null); setScanning(true); }}>
              Scan my cube
            </button>
            {notice && <p className="notice">{notice}</p>}
            <div className="row">
              <button onClick={scramble}>Scramble</button>
              <button onClick={reset}>Reset</button>
              <button onClick={() => (editing ? setEditing(false) : startEditing())}>
                {editing ? "Cancel edit" : "Edit stickers"}
              </button>
            </div>
            <label className="slider">
              Speed <input type="range" min={0.25} max={4} step={0.25} value={speed} onChange={(e) => setSpeed(+e.target.value)} />
              <span>{speed}×</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
              Show hidden stickers
            </label>
          </div>

          <div className="card">
            <h2>{editing ? "Paint a state" : "State"}</h2>
            {editing && (
              <div className="palette">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    aria-label={c}
                    className={c === brush ? "swatch active" : "swatch"}
                    style={{ background: STICKER_HEX[c] }}
                    onClick={() => setBrush(c)}
                  />
                ))}
              </div>
            )}
            <CubeNet state={editing ? draft : live} onStickerClick={editing ? paint : undefined} />
            {editing && (
              <div className="row">
                <button className="primary" onClick={applyDraft}>
                  Apply to cube
                </button>
                <button onClick={() => setDraft(solvedState())}>Clear to solved</button>
              </div>
            )}
            {issues.length > 0 && (
              <ul className="issues">
                {issues.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            )}
            <details>
              <summary>Facelet string (URFDLB)</summary>
              <code className="facelets">{toFaceletString(editing ? draft : live)}</code>
              <div className="alg-form">
                <input
                  value={faceletText}
                  onChange={(e) => setFaceletText(e.target.value)}
                  placeholder="Paste 54 letters…"
                  spellCheck={false}
                />
                <button onClick={importFacelets}>Load</button>
              </div>
            </details>
          </div>

          {history.length > 0 && (
            <div className="card">
              <h2>History</h2>
              <p className="history">{history.join("  ·  ")}</p>
            </div>
          )}
        </aside>
      </main>
      {scanning && (
        <Scanner
          onApply={async (state) => {
            cube.current!.cancelQueued();
            const r = await cube.current!.setState(state);
            if (r.ok) {
              setHistory(["scanned"]);
              setIssues([]);
              setEditing(false);
            }
            return r;
          }}
          onClose={(scanned) => {
            setScanning(false);
            if (scanned) setNotice("Your cube is on screen. Check it matches.");
          }}
        />
      )}
    </div>
  );
}
