import { useMemo, useState } from "react";
import { Cube } from "../components/Cube";
import { Coach, STAGE_LABEL, randomCube } from "../components/course/Coach";
import { fromFlat, type Flat } from "../cube/facelets";
import { detectStage, prepareFor, type Stage } from "../course/beginner";

const PRACTICE_STAGES: Stage[] = ["daisy", "cross", "corners", "middle", "yellowCross", "yellowEdges", "cornerPosition", "cornerOrient"];

function newRound(): { cube: Flat; stage: Stage; options: Stage[] } {
  for (;;) {
    const stage = PRACTICE_STAGES[Math.floor(Math.random() * PRACTICE_STAGES.length)];
    const cube = prepareFor(randomCube(), stage);
    if (detectStage(cube) !== stage) continue; // already past it by chance: pick again
    const others = PRACTICE_STAGES.filter((s) => s !== stage).sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [stage, ...others].sort((a, b) => PRACTICE_STAGES.indexOf(a) - PRACTICE_STAGES.indexOf(b));
    return { cube, stage, options };
  }
}

/**
 * Mixed practice (interleaving): a random cube at a random stage. The learner first
 * says which step it's at, then gets coached through that step on the virtual cube.
 */
export default function Practice() {
  const [round, setRound] = useState(newRound);
  const [picked, setPicked] = useState<Stage | null>(null);
  const [key, setKey] = useState(0);
  const state = useMemo(() => fromFlat(round.cube), [round]);
  const right = picked === round.stage;

  function another() {
    setRound(newRound());
    setPicked(null);
    setKey((k) => k + 1);
  }

  if (right) {
    return (
      <div className="lesson">
        <div className="lesson-head">
          <div>
            <p className="lesson-part">Mixed practice</p>
            <h1 className="lesson-title">{STAGE_LABEL[round.stage]}</h1>
          </div>
        </div>
        <Coach key={key} stage={round.stage} practiceCube={round.cube} onComplete={() => {}} onNext={another} onGoToStage={() => another()} />
      </div>
    );
  }

  return (
    <div className="lesson">
      <div className="lesson-head">
        <div>
          <p className="lesson-part">Mixed practice</p>
          <h1 className="lesson-title">Which step is this cube at?</h1>
        </div>
      </div>
      <div className="lesson-layout">
        <section className="stage">
          <Cube key={key} state={state} showHiddenStickers />
        </section>
        <aside className="panel">
          <div className="card">
            <p>Look at the cube (drag to turn it, yellow is on top). What's the next step to work on?</p>
            <div className="options single">
              {round.options.map((s) => (
                <button key={s} className={picked === s ? "option wrong" : "option"} onClick={() => setPicked(s)}>
                  {picked === s ? "✗ " : ""}
                  {STAGE_LABEL[s]}
                </button>
              ))}
            </div>
            <div role="status" aria-live="polite">
              {picked && !right && <p className="warn">✗ Not quite: check the layers from the bottom up. What's the first thing that isn't done yet?</p>}
            </div>
            <button className="link" onClick={another}>
              Skip: give me another cube
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
