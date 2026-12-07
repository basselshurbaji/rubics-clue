import { useMemo } from "react";
import { Cube } from "../components/Cube";
import { fromFlat } from "../cube/facelets";
import { useProgress } from "../course/progress";
import { COURSE_1 } from "../course/lessons";

/** Landing: the cube, center stage, and one clear way in. */
export default function Home({ navigate }: { navigate: (to: string) => void }) {
  const { progress } = useProgress();
  const state = useMemo(() => (progress.cube ? fromFlat(progress.cube) : undefined), [progress.cube]);
  const started = progress.completed.length > 0 || progress.seen.length > 0;
  const next = COURSE_1.find((l) => !progress.completed.includes(l.id));

  return (
    <div className="home">
      <div className="home-cube">
        <Cube state={state} showHiddenStickers={false} />
      </div>
      <h1 className="home-title">
        Rubics <span>Clue</span>
      </h1>
      <p className="home-sub">Understand the Rubik's cube, then solve it, one step at a time.</p>
      {/* First visit goes straight into lesson 1: no extra decision before learning starts. */}
      <button className="primary hero" onClick={() => navigate(`#/lesson/${(next ?? COURSE_1[0]).id}`)}>
        {started && next ? `Continue: ${next.title}` : "Learn the cube"}
      </button>
      {started && (
        <button className="link" onClick={() => navigate("#/learn")}>
          See all lessons
        </button>
      )}
    </div>
  );
}
