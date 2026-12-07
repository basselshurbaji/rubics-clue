import { useEffect, useMemo, useRef, useState } from "react";
import { Alg } from "cubing/alg";
import { Cube, piecesWithColors, type CubeHandle, type SetStateResult } from "../Cube";
import { Scanner } from "../Scanner";
import { RichText } from "./RichText";
import { solvedState, type CubeState } from "../../cube/model";
import { applyAlg, center, fromFlat, invertAlg, toFlat, type Flat } from "../../cube/facelets";
import { describeIssue, getKPuzzle, stateToPattern } from "../../cube/pattern";
import { STAGES, detectStage, nextStep, prepareFor, solved, stageGoalReached, type Stage, type Step } from "../../course/beginner";
import { useProgress } from "../../course/progress";
import { STICKER_HEX } from "../CubeNet";
import { ScrambleFlow } from "./ScrambleFlow";

/** Validates a scanned state; used as the Scanner's onApply. */
export async function validateScan(state: CubeState): Promise<SetStateResult> {
  const r = stateToPattern(await getKPuzzle(), state);
  return r.ok ? { ok: true } : { ok: false, issues: r.issues, messages: r.issues.map(describeIssue) };
}

export function randomCube(): Flat {
  const moves = ["U", "D", "R", "L", "F", "B"].flatMap((f) => [f, f + "'", f + "2"]);
  const alg = Array.from({ length: 30 }, () => moves[Math.floor(Math.random() * moves.length)]).join(" ");
  return applyAlg(toFlat(solvedState()), alg);
}

/** Stage the cube is effectively at (after holding it yellow-up, which the coach asks first). */
function effectiveStage(flat: Flat): Stage {
  const orient = nextStep(flat, "orient");
  return detectStage(orient ? applyAlg(flat, orient.alg) : flat);
}

const tokens = (step: Step) => Array.from({ length: step.times }, () => [...new Alg(step.alg).experimentalLeafMoves()].map((m) => m.toString())).flat();

interface Props {
  stage: Stage;
  onComplete: () => void;
  /** Go on after the stage is done (finishes the lesson). */
  onNext: () => void;
  nextLessonTitle?: string;
  onGoToStage: (stage: Stage) => void;
  /** Start on this virtual cube instead of the learner's real one (mixed practice). */
  practiceCube?: Flat;
}

/** Interactive solving session on the learner's own (scanned) cube. */
export function Coach({ stage, onComplete, onNext, nextLessonTitle, onGoToStage, practiceCube }: Props) {
  const { progress, setCube } = useProgress();
  const cubeRef = useRef<CubeHandle>(null);
  const [practice, setPractice] = useState<Flat | null>(practiceCube ?? null);
  const [scanning, setScanning] = useState(false);
  const [scrambling, setScrambling] = useState(false);
  const [history, setHistory] = useState<Flat[]>([]);
  const [shown, setShown] = useState(false); // current step has been animated
  const [playing, setPlaying] = useState(false);
  const [chip, setChip] = useState(-1);
  const [checkedEntry, setCheckedEntry] = useState(false); // false = still check the cube is at this lesson's stage
  // Fading: how often each decision / algorithm has come up in this session.
  const [decisionsSeen, setDecisionsSeen] = useState<Record<string, number>>({});
  const [algSeen, setAlgSeen] = useState<Record<string, number>>({});
  const [answer, setAnswer] = useState<{ picked: number | null; wrongs: number }>({ picked: null, wrongs: 0 });
  const [revealed, setRevealed] = useState(false);
  // Sync check after an algorithm: does the real cube still match the screen?
  const [check, setCheck] = useState<null | { undo: string; failed: boolean }>(null);

  const usingPractice = practice !== null;
  const flat = practice ?? progress.cube;
  const cubeState = useMemo(() => (flat ? fromFlat(flat) : null), [flat]);
  const done = flat ? stageGoalReached(flat, stage) && center(flat, "U") === "yellow" : false;
  const step = useMemo(() => {
    if (!flat || done) return null;
    try {
      return nextStep(flat, stage);
    } catch (e) {
      console.error("[Coach] no step", e);
      return null;
    }
  }, [flat, stage, done]);
  useEffect(() => {
    if (done) onComplete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  const entry = useMemo(() => (flat ? effectiveStage(flat) : null), [flat]);
  const highlight = useMemo(() => (step?.focus.length ? piecesWithColors(step.focus) : null), [step]);
  useEffect(() => {
    setAnswer({ picked: null, wrongs: 0 });
    setRevealed(false);
  }, [flat]);

  const decision = step?.decision;
  const decided = decision && answer.picked === decision.answer;
  // Worked example the first time; from the second time, the learner decides first.
  const ask = !!decision && (decisionsSeen[decision.key] ?? 0) >= 1 && !decided && answer.wrongs < 2;
  const recallAlg = !!step && step.kind === "algorithm" && (algSeen[step.alg] ?? 0) >= 2 && !revealed && !shown;

  function commit(next: Flat) {
    if (!flat) return;
    setHistory((h) => [...h, flat]);
    if (usingPractice) setPractice(next);
    else setCube(next);
    setShown(false);
    setChip(-1);
  }

  async function play() {
    if (!step || !flat || playing) return;
    setPlaying(true);
    if (shown) await cubeRef.current!.setState(fromFlat(flat)); // replay from the start
    const ts = tokens(step);
    for (let i = 0; i < ts.length; i++) {
      setChip(i);
      await cubeRef.current!.move(ts[i]);
    }
    setChip(ts.length);
    setShown(true);
    setPlaying(false);
  }

  function next() {
    if (!step || !flat) return;
    const full = Array(step.times).fill(step.alg).join(" ");
    const after = applyAlg(flat, full);
    commit(after);
    setCheckedEntry(true); // once coaching has started, don't re-judge the stage (the last step scrambles the bottom midway)
    if (step.decision) setDecisionsSeen((d) => ({ ...d, [step.decision!.key]: (d[step.decision!.key] ?? 0) + 1 }));
    if (step.kind === "algorithm") setAlgSeen((a) => ({ ...a, [step.alg]: (a[step.alg] ?? 0) + 1 }));
    // Longer sequences are where a slip happens: check the real cube before moving on.
    if ((step.kind === "algorithm" || step.kind === "search") && tokens(step).length >= 3) setCheck({ undo: invertAlg(full), failed: false });
  }

  function choose(i: number) {
    if (!decision) return;
    setAnswer((a) => ({ picked: i, wrongs: a.wrongs + (i === decision.answer ? 0 : 1) }));
  }

  function undo() {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    if (usingPractice) setPractice(prev);
    else setCube(prev);
    setShown(false);
    setChip(-1);
  }

  const scanner = scanning && (
    <Scanner
      onApply={async (s) => {
        const r = await validateScan(s);
        if (r.ok) {
          setPractice(null);
          setCube(toFlat(s));
          setHistory([]);
          setCheckedEntry(false);
        }
        return r;
      }}
      onClose={() => setScanning(false)}
    />
  );

  const scrambler = scrambling && (
    <ScrambleFlow
      onDone={(cube) => {
        setPractice(null);
        setCube(cube);
        setHistory([]);
        setCheckedEntry(false);
        setScrambling(false);
      }}
      onCancel={() => setScrambling(false)}
    />
  );

  // --- No cube yet --------------------------------------------------------------
  if (!flat) {
    return (
      <div className="coach-empty card">
        <h2>Get your cube ready</h2>
        <p>The coach works with your real cube, so it needs to know how yours looks right now.</p>
        <div className="choices">
          <button className="choice" onClick={() => setScrambling(true)}>
            <b>My cube is solved</b>
            <span>Scramble it together with the app, move by move. No camera needed.</span>
          </button>
          <button className="choice" onClick={() => setScanning(true)}>
            <b>My cube is already mixed up</b>
            <span>Scan its 6 faces with your camera.</span>
          </button>
          <button className="choice" onClick={() => setPractice(prepareFor(randomCube(), stage))}>
            <b>No cube at hand</b>
            <span>Practice on a virtual cube.</span>
          </button>
        </div>
        {scanner}
        {scrambler}
      </div>
    );
  }

  // --- Cube not at this lesson's stage -------------------------------------------
  const behind = entry && STAGES.indexOf(entry) < STAGES.indexOf(stage) && !checkedEntry;
  const ahead = entry && STAGES.indexOf(entry) > STAGES.indexOf(stage) && !checkedEntry && history.length === 0 && stage !== "cornerOrient";

  const holdFront = center(flat, "F");
  const holdTop = center(flat, "U");

  return (
    <div className="lesson-layout">
      <section className="stage">
        {cubeState && <Cube ref={cubeRef} state={cubeState} highlight={highlight} showHiddenStickers />}
        <div className="hold-badge">
          Hold: <Dot color={holdTop} /> {holdTop} on top · <Dot color={holdFront} /> {holdFront} facing you
          {usingPractice && <span className="practice-tag">practice cube</span>}
        </div>
      </section>

      <aside className="panel">
        {behind ? (
          <div className="card">
            <h2>Your cube isn't ready for this lesson yet</h2>
            <p>
              Your cube is at the <b>{STAGE_LABEL[entry!]}</b> stage. Do that lesson first, or practice this one on a virtual cube.
            </p>
            <div className="row">
              <button className="primary" onClick={() => onGoToStage(entry!)}>
                Go to {STAGE_LABEL[entry!]}
              </button>
              <button onClick={() => setPractice(prepareFor(randomCube(), stage))}>Practice here</button>
            </div>
          </div>
        ) : ahead ? (
          <div className="card">
            {solved(applyAlg(flat, nextStep(flat, "orient")?.alg ?? "")) ? (
              <>
                <h2>Your cube is solved</h2>
                <p>To learn, start from a mixed-up cube. Scramble it together with the app: you'll follow 20 moves and the app will know exactly how your cube looks.</p>
                <div className="row">
                  <button className="primary big" onClick={() => setScrambling(true)}>
                    Scramble with me
                  </button>
                  <button onClick={() => setPractice(prepareFor(randomCube(), stage))}>Practice on a virtual cube</button>
                </div>
              </>
            ) : (
              <>
                <h2>Your cube is already past this step</h2>
                <p>Nice! Practice it on a virtual cube, or continue with your cube.</p>
                <div className="row">
                  <button className="primary" onClick={() => setPractice(prepareFor(randomCube(), stage))}>
                    Practice this step
                  </button>
                  <button onClick={() => onGoToStage(entry!)}>Continue: {STAGE_LABEL[entry!]}</button>
                </div>
              </>
            )}
          </div>
        ) : check ? (
          <div className="card check-card" role="status">
            <p className="step-kind">Quick check</p>
            <h2 className="step-title">Does your cube look like this now?</h2>
            <div className="faces">
              <FaceGrid colors={flat.slice(0, 9)} label="Top" />
              <FaceGrid colors={flat.slice(18, 27)} label={`Front (${center(flat, "F")})`} />
            </div>
            {!check.failed ? (
              <div className="row">
                <button className="primary big" onClick={() => setCheck(null)}>
                  ✓ Yes, it matches
                </button>
                <button onClick={() => setCheck({ ...check, failed: true })}>✗ No</button>
              </div>
            ) : (
              <>
                <p>
                  No problem, slips happen. Undo what you just did by doing <code className="alg">{check.undo}</code> on your cube, then we'll show the step again.
                </p>
                <div className="row">
                  <button
                    className="primary"
                    onClick={() => {
                      setCheck(null);
                      undo();
                    }}
                  >
                    I undid it: show the step again
                  </button>
                  <button
                    onClick={() => {
                      setCheck(null);
                      setScanning(true);
                    }}
                  >
                    Rescan my cube instead
                  </button>
                </div>
              </>
            )}
          </div>
        ) : done ? (
          <div className="card done-card" role="status">
            <h2>{stage === "cornerOrient" ? "🎉 You solved the cube!" : "✓ Step complete"}</h2>
            <p>
              {stage === "cornerOrient"
                ? "That's a full solve, layer by layer. Scramble it and do it again: every time gets easier."
                : `${STAGE_LABEL[stage]} is done. On to the next lesson.`}
            </p>
            {stage !== "cornerOrient" && (
              <div className="faces">
                <FaceGrid colors={flat.slice(27, 36)} label="Bottom" />
                <FaceGrid colors={flat.slice(18, 27)} label={`Front (${center(flat, "F")})`} />
              </div>
            )}
            <div className="row">
              <button className="primary big" onClick={onNext}>
                {nextLessonTitle ? `Next: ${nextLessonTitle} →` : practiceCube ? "Another one →" : "Finish the course →"}
              </button>
              {usingPractice && <button onClick={() => setPractice(prepareFor(randomCube(), stage))}>Practice again</button>}
            </div>
          </div>
        ) : step ? (
          <div className="card step-card" aria-live="polite">
            {ask ? (
              <>
                <p className="step-kind">Your call</p>
                <h2 className="step-title">{decision!.question}</h2>
                <div className="options single">
                  {decision!.options.map((o, i) => (
                    <button key={i} className={answer.picked === i ? "option wrong" : "option"} onClick={() => choose(i)}>
                      {answer.picked === i ? "✗ " : ""}
                      {o}
                    </button>
                  ))}
                </div>
                {answer.wrongs > 0 && <p className="warn">✗ Not quite. Look at the highlighted piece on your cube again.</p>}
                <button className="link" onClick={() => setAnswer((a) => ({ ...a, wrongs: 2 }))}>
                  I'm not sure: show me
                </button>
              </>
            ) : (
              <>
                <p className="step-kind">{KIND_LABEL[step.kind]}</p>
                <h2 className="step-title">{step.title}</h2>
                {decided && <p className="notice">✓ Right! {decision!.why}</p>}
                {decision && !decided && answer.wrongs >= 2 && <p className="warn">{decision.why}</p>}
                <p>
                  <RichText text={step.detail} />
                </p>
                <div className="chips">
                  {tokens(step).map((t, i) => (
                    <span key={i} className={i < chip ? "chip done" : i === chip && playing ? "chip now" : "chip"}>
                      {recallAlg && !playing && i >= chip ? "?" : i < chip ? `✓ ${t}` : t}
                    </span>
                  ))}
                  {step.times > 1 && !recallAlg && <span className="times">({step.alg}) × {step.times}</span>}
                </div>
                {recallAlg && (
                  <p className="muted small">
                    You've done this one before: try it from memory.{" "}
                    <button className="link" onClick={() => setRevealed(true)}>
                      Show the moves
                    </button>
                  </p>
                )}
                {decision && (decisionsSeen[decision.key] ?? 0) === 0 && (
                  <p className="muted small">💡 Next time, you'll make this call yourself: “{decision.question}”</p>
                )}
                <div className="row">
                  <button className={shown ? "" : "primary big"} onClick={play} disabled={playing}>
                    {shown ? "↻ Replay" : "▶ Show me"}
                  </button>
                  <button className={shown ? "primary big" : ""} onClick={next} disabled={playing}>
                    {shown ? "Done on my cube → Next" : "I did it → Next"}
                  </button>
                </div>
              </>
            )}
            <div className="row small-links">
              <button className="link" onClick={undo} disabled={!history.length || playing}>
                ← Undo last step
              </button>
              <button className="link" onClick={() => setScanning(true)}>
                My cube looks different: rescan
              </button>
              {usingPractice && (
                <button className="link" onClick={() => setPractice(null)} disabled={!progress.cube}>
                  Back to my cube
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="card">
            <h2>Hmm, I can't find the next step</h2>
            <p>Your cube may have changed. Rescan it and we'll pick up from there.</p>
            <button className="primary" onClick={() => setScanning(true)}>
              Rescan my cube
            </button>
          </div>
        )}
      </aside>
      {scanner}
      {scrambler}
    </div>
  );
}

const LETTER: Record<string, string> = { white: "W", yellow: "Y", green: "G", blue: "B", red: "R", orange: "O" };

/** One face as a 3x3 grid, with letters so color isn't the only cue. */
function FaceGrid({ colors, label }: { colors: readonly string[]; label: string }) {
  return (
    <figure className="face-grid">
      <div className="grid3">
        {colors.map((c, i) => (
          <span key={i} style={{ background: STICKER_HEX[c as keyof typeof STICKER_HEX] }}>
            {LETTER[c]}
          </span>
        ))}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function Dot({ color }: { color: string }) {
  return <span className="dot" style={{ background: STICKER_HEX[color as keyof typeof STICKER_HEX] }} />;
}

export const STAGE_LABEL: Record<Stage, string> = {
  orient: "Hold the cube",
  daisy: "The daisy",
  cross: "The white cross",
  corners: "White corners",
  middle: "Middle layer",
  yellowCross: "Yellow cross",
  yellowEdges: "Match the yellow edges",
  cornerPosition: "Yellow corners: placement",
  cornerOrient: "Yellow corners: twist",
  done: "Solved",
};

const KIND_LABEL: Record<Step["kind"], string> = {
  rotate: "Turn the whole cube",
  setup: "Set up",
  algorithm: "Algorithm",
  search: "Move",
};
