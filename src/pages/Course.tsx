import { useState } from "react";
import { Scanner } from "../components/Scanner";
import { validateScan } from "../components/course/Coach";
import { ScrambleFlow } from "../components/course/ScrambleFlow";
import { toFlat } from "../cube/facelets";
import { COURSE_1 } from "../course/lessons";
import { useProgress } from "../course/progress";

export default function Course({ navigate }: { navigate: (to: string) => void }) {
  const { progress, setCube } = useProgress();
  const [scanning, setScanning] = useState(false);
  const [scrambling, setScrambling] = useState(false);
  const next = COURSE_1.find((l) => !progress.completed.includes(l.id));
  const parts = [...new Set(COURSE_1.map((l) => l.part))];

  return (
    <div className="course">
      <header className="course-head">
        <p className="lesson-part">Course 1</p>
        <h1>Your first solve</h1>
        <p className="sub">
          By the end you'll know how the cube is built, what every move does, and how to solve it with the beginner (daisy) method.
        </p>
      </header>

      <div className="card cube-status">
        <div>
          <h2>Your cube</h2>
          <p>
            {progress.cube
              ? "Scanned ✓ Lessons 4 to 11 coach you through solving it."
              : "Lessons 1 to 3 use a cube on screen. From lesson 4 the coach uses your real cube: scramble it with the app, or scan it if it's already mixed."}
          </p>
        </div>
        <div className="row">
          <button onClick={() => setScrambling(true)}>Scramble with me</button>
          <button onClick={() => setScanning(true)}>{progress.cube ? "Rescan" : "Scan"}</button>
        </div>
      </div>

      {parts.map((part) => (
        <section key={part} className="part">
          <h2>{part}</h2>
          <ol className="lessons">
            {COURSE_1.map((l, i) =>
              l.part !== part ? null : (
                <li key={l.id}>
                  <button
                    className={[
                      "lesson-row",
                      progress.completed.includes(l.id) ? "done" : progress.seen.includes(l.id) ? "seen" : "",
                      next?.id === l.id ? "next" : "",
                    ].join(" ")}
                    onClick={() => navigate(`#/lesson/${l.id}`)}
                  >
                    <span className="num" aria-label={progress.completed.includes(l.id) ? "completed" : progress.seen.includes(l.id) ? "started" : undefined}>
                      {progress.completed.includes(l.id) ? "✓" : progress.seen.includes(l.id) ? "◐" : i + 1}
                    </span>
                    <span className="text">
                      <span className="t">{l.title}</span>
                      <span className="s">{l.summary}</span>
                    </span>
                    {next?.id === l.id && <span className="go">{progress.completed.length ? "Continue" : "Start"} →</span>}
                  </button>
                </li>
              ),
            )}
          </ol>
        </section>
      ))}

      <section className="part">
        <h2>Keep it fresh</h2>
        <button className="lesson-row" onClick={() => navigate("#/practice")}>
          <span className="num">↻</span>
          <span className="text">
            <span className="t">Mixed practice</span>
            <span className="s">A random cube at a random step: recognise the step, then solve it. Best after lesson 4.</span>
          </span>
        </button>
      </section>

      {scrambling && (
        <ScrambleFlow
          onDone={(cube) => {
            setCube(cube);
            setScrambling(false);
          }}
          onCancel={() => setScrambling(false)}
        />
      )}
      {scanning && (
        <Scanner
          onApply={async (s) => {
            const r = await validateScan(s);
            if (r.ok) setCube(toFlat(s));
            return r;
          }}
          onClose={() => setScanning(false)}
        />
      )}
    </div>
  );
}
