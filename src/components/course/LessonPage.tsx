import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Cube, type CubeHandle } from "../Cube";
import { Coach } from "./Coach";
import { MovePad, invertMove, moveFeedback, sameMove } from "./MovePad";
import { RichText } from "./RichText";
import { solvedState } from "../../cube/model";
import { applyAlg, fromFlat, invertAlg, toFlat, type Flat } from "../../cube/facelets";
import { prepareFor, runStage, type Stage } from "../../course/beginner";
import { COURSE_1, type Card, type CubeView } from "../../course/lessons";
import { useProgress } from "../../course/progress";

const SOLVED = toFlat(solvedState());

function seeded(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** A practice cube that has just reached `stage`'s goal (same every visit). */
const goalCache = new Map<Stage, Flat>();
export function goalState(stage: Stage): Flat {
  let s = goalCache.get(stage);
  if (!s) {
    const r = seeded(7);
    const moves = ["U", "D", "R", "L", "F", "B"].flatMap((f) => [f, f + "'", f + "2"]);
    const scramble = applyAlg(SOLVED, Array.from({ length: 30 }, () => moves[Math.floor(r() * moves.length)]).join(" "));
    s = runStage(prepareFor(scramble, stage), stage).state;
    goalCache.set(stage, s);
  }
  return s;
}

function viewState(view: CubeView): Flat {
  if (view.goal) return goalState(view.goal);
  return view.setup ? applyAlg(SOLVED, view.setup) : SOLVED;
}

type PlainCard = Exclude<Card, { kind: "coach" }>;

export function LessonPage({ lessonId, navigate }: { lessonId: string; navigate: (to: string) => void }) {
  const lessonIndex = COURSE_1.findIndex((l) => l.id === lessonId);
  const lesson = COURSE_1[lessonIndex];
  const nextLesson = COURSE_1[lessonIndex + 1];
  const { completeLesson, markSeen } = useProgress();

  const [cards, setCards] = useState<Card[]>(lesson?.cards ?? []);
  const [cardIdx, setCardIdx] = useState(0);
  const [finished, setFinished] = useState<null | "complete" | "partial">(null);
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [missed, setMissed] = useState<number[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [coachDone, setCoachDone] = useState(false);

  useEffect(() => {
    setCards(lesson?.cards ?? []);
    setCardIdx(0);
    setFinished(null);
    setSkipped(new Set());
    setMissed([]);
    setReviewed(false);
    setCoachDone(false);
  }, [lessonId, lesson]);

  if (!lesson) return <p>Lesson not found.</p>;
  const card = cards[cardIdx];
  // Cards without their own cube view keep the previous one.
  const view = cards.slice(0, cardIdx + 1).reduce<CubeView>((v, c) => ("cube" in c && c.cube ? c.cube : v), {});

  function finish() {
    const complete = skipped.size === 0 && (!lesson.stage || coachDone);
    if (complete) completeLesson(lesson.id);
    else markSeen(lesson.id);
    setFinished(complete ? "complete" : "partial");
  }

  function goNext(wasSkipped = false) {
    if (wasSkipped) setSkipped((s) => new Set(s).add(cardIdx));
    const nextIdx = cardIdx + 1;
    const nextIsCoachOrEnd = nextIdx >= cards.length || cards[nextIdx].kind === "coach";
    // Questions missed on the first try come back before the coach / the end (spaced retrieval).
    if (nextIsCoachOrEnd && !reviewed && missed.length) {
      const review = missed.map((i) => ({ ...(cards[i] as PlainCard), title: `Review: ${(cards[i] as PlainCard).title}` }) as Card);
      setCards([...cards.slice(0, nextIdx), ...review, ...cards.slice(nextIdx)]);
      setReviewed(true);
      setCardIdx(nextIdx);
      return;
    }
    if (nextIdx < cards.length) setCardIdx(nextIdx);
    else finish();
  }

  const header = (
    <div className="lesson-head">
      <button className="link" onClick={() => navigate("#/learn")}>
        ← Course
      </button>
      <div>
        <p className="lesson-part">
          Lesson {lessonIndex + 1} of {COURSE_1.length} · {lesson.part}
        </p>
        <h1 className="lesson-title">{lesson.title}</h1>
      </div>
      <div className="dots" role="img" aria-label={`Step ${cardIdx + 1} of ${cards.length}`}>
        {cards.map((_, i) => (
          <span key={i} className={i < cardIdx || finished ? "dot-step done" : i === cardIdx ? "dot-step now" : "dot-step"} />
        ))}
      </div>
    </div>
  );

  if (finished) {
    return (
      <div className="lesson">
        {header}
        <div className="card finish-card" role="status">
          {finished === "complete" ? (
            <>
              <h2>✓ Lesson complete</h2>
              <p>
                <b>You can now</b> {lesson.canNow}
              </p>
            </>
          ) : (
            <>
              <h2 className="partial">◐ Lesson seen, not finished</h2>
              <p>You skipped some exercises{lesson.stage && !coachDone ? " or the coached part" : ""}. Come back to them to complete this lesson.</p>
            </>
          )}
          {nextLesson && (
            <p className="muted">
              <b>Next:</b> {nextLesson.title}: {nextLesson.summary}
            </p>
          )}
          <div className="row">
            {nextLesson ? (
              <button className="primary big" onClick={() => navigate(`#/lesson/${nextLesson.id}`)}>
                Next lesson →
              </button>
            ) : (
              <button className="primary big" onClick={() => navigate("#/learn")}>
                Back to the course
              </button>
            )}
            <button
              onClick={() => {
                setFinished(null);
                setCardIdx(0);
                setSkipped(new Set());
              }}
            >
              Do it again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (card.kind === "coach") {
    return (
      <div className="lesson">
        {header}
        <Coach
          key={lesson.id}
          stage={card.stage}
          nextLessonTitle={nextLesson?.title}
          onComplete={() => {
            setCoachDone(true);
            completeLesson(lesson.id);
          }}
          onNext={() => finish()}
          onGoToStage={(stage) => {
            const target = COURSE_1.find((l) => l.stage === stage);
            if (target) navigate(`#/lesson/${target.id}`);
          }}
        />
        <div className="lesson-nav">
          <button onClick={() => setCardIdx(cardIdx - 1)}>← Back</button>
          {coachDone ? (
            <button className="primary" onClick={finish}>
              Finish lesson
            </button>
          ) : (
            <button
              onClick={() => {
                markSeen(lesson.id);
                navigate("#/learn");
              }}
            >
              Leave for now
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="lesson">
      {header}
      <CardView
        key={`${lesson.id}-${cardIdx}-${card.title}`}
        card={card}
        view={view}
        realCubeExercise={lessonIndex < 3}
        onBack={cardIdx > 0 ? () => setCardIdx(cardIdx - 1) : undefined}
        onNext={goNext}
        onMissed={() => setMissed((m) => (m.includes(cardIdx) || card.title.startsWith("Review") ? m : [...m, cardIdx]))}
        isLast={cardIdx === cards.length - 1}
      />
    </div>
  );
}

function CardView({
  card,
  view,
  realCubeExercise,
  onBack,
  onNext,
  onMissed,
  isLast,
}: {
  card: PlainCard;
  view: CubeView;
  /** Lessons 1-3: "do" exercises are meant to be copied on the real cube. */
  realCubeExercise: boolean;
  onBack?: () => void;
  onNext: (skipped?: boolean) => void;
  onMissed: () => void;
  isLast: boolean;
}) {
  const cubeRef = useRef<CubeHandle>(null);
  const base = useMemo(() => viewState(view), [view]);
  const baseState = useMemo(() => fromFlat(base), [base]);
  const [picked, setPicked] = useState<number | null>(null);
  const [doneMoves, setDoneMoves] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const busy = useRef(false);

  const expected = useMemo(() => (card.kind === "do" ? card.moves.split(/\s+/).filter(Boolean) : []), [card]);
  const rotations = useMemo(() => [...new Set(expected.filter((m) => /^[xyz]/.test(m)).flatMap((m) => [m[0], m[0] + "'"]))], [expected]);
  const complete =
    card.kind === "read" || (card.kind === "quiz" && picked === card.answer) || (card.kind === "do" && doneMoves >= expected.length);

  const playDemo = useCallback(async () => {
    if (!view.play || !cubeRef.current) return;
    await cubeRef.current.setState(baseState);
    await new Promise((r) => setTimeout(r, 350));
    await cubeRef.current.move(view.play);
  }, [view.play, baseState]);

  useEffect(() => {
    if (card.kind === "do") return; // exercises start from the setup, no demo
    const t = setTimeout(playDemo, 500);
    return () => clearTimeout(t);
  }, [playDemo, card.kind]);

  const onMove = useCallback(
    async (move: string) => {
      if (card.kind !== "do" || busy.current || doneMoves >= expected.length) return;
      busy.current = true;
      if (sameMove(move, expected[doneMoves])) {
        setFeedback(null);
        await cubeRef.current!.move(move);
        setDoneMoves((n) => n + 1);
      } else {
        setFeedback(moveFeedback(move, expected[doneMoves]));
        await cubeRef.current!.move(move);
        await cubeRef.current!.move(invertMove(move));
      }
      busy.current = false;
    },
    [card.kind, doneMoves, expected],
  );

  function pick(i: number) {
    if (card.kind !== "quiz") return;
    if (picked === null && i !== card.answer) onMissed();
    setPicked(i);
  }

  function skip() {
    // Skipping halfway through a real-cube exercise would leave the real cube out of sync: say how to undo.
    if (card.kind === "do" && realCubeExercise && !card.screenOnly && doneMoves > 0 && doneMoves < expected.length && !confirmSkip) {
      setConfirmSkip(true);
      return;
    }
    onNext(true);
  }

  const isDemo = !!view.play && card.kind !== "do";
  const badge =
    card.kind === "do"
      ? card.screenOnly || !realCubeExercise
        ? { cls: "badge screen", text: "📱 On screen only: leave your real cube as it is" }
        : { cls: "badge real", text: "🧊 Your turn: do it on your real cube too" }
      : isDemo
        ? { cls: "badge watch", text: "👀 Just watch: don't copy this on your cube" }
        : null;

  return (
    <div className="lesson-layout">
      <section className="stage">
        <Cube ref={cubeRef} state={baseState} highlight={view.highlight ?? null} showHiddenStickers />
        {isDemo && (
          <button className="replay" onClick={playDemo}>
            ↻ Replay
          </button>
        )}
      </section>
      <aside className="panel">
        <div className="card">
          {badge && <span className={badge.cls}>{badge.text}</span>}
          <h2 className="card-title">{card.title}</h2>
          {card.kind !== "quiz" &&
            card.body.map((p, i) => (
              <p key={i}>
                <RichText text={p} />
              </p>
            ))}

          {card.kind === "quiz" && (
            <>
              <p className="question">{card.question}</p>
              <div className="options">
                {card.options.map((o, i) => {
                  const state = picked === i ? (i === card.answer ? "right" : "wrong") : "";
                  return (
                    <button key={i} className={`option ${state}`} onClick={() => pick(i)} disabled={picked === card.answer} aria-pressed={picked === i}>
                      {state === "right" ? "✓ " : state === "wrong" ? "✗ " : ""}
                      {o}
                    </button>
                  );
                })}
              </div>
              <div role="status" aria-live="polite">
                {picked !== null && (
                  <p className={picked === card.answer ? "notice" : "warn"}>
                    {picked === card.answer ? `✓ ${card.explain}` : `✗ ${card.why?.[picked] ?? "Not quite."} Try again.`}
                  </p>
                )}
              </div>
            </>
          )}

          {card.kind === "do" && (
            <>
              <div className="chips" aria-label="Moves">
                {expected.map((m, i) => (
                  <span key={i} className={i < doneMoves ? "chip done" : i === doneMoves ? "chip now" : "chip"}>
                    {i < doneMoves ? `✓ ${m}` : card.recall ? "?" : m}
                  </span>
                ))}
              </div>
              {card.recall && doneMoves < expected.length && (
                <p className="muted small">From memory: press the moves in order. A wrong press shows the right one.</p>
              )}
              <MovePad onMove={onMove} disabled={doneMoves >= expected.length} extra={rotations} />
              <div role="status" aria-live="polite">
                {feedback && <p className="warn">{feedback}</p>}
                {doneMoves >= expected.length && <p className="notice">✓ Nice!</p>}
              </div>
            </>
          )}
        </div>
        {confirmSkip && card.kind === "do" && (
          <p className="warn" role="status">
            Your real cube is halfway through this exercise. To put it back, do: <code className="alg">{invertAlg(expected.slice(0, doneMoves).join(" "))}</code>
          </p>
        )}
        <div className="lesson-nav">
          {onBack ? <button onClick={onBack}>← Back</button> : <span />}
          {complete ? (
            <button className="primary" onClick={() => onNext(false)}>
              {isLast ? "Finish lesson" : "Next →"}
            </button>
          ) : (
            <button className="link" onClick={skip}>
              {confirmSkip ? "Skip anyway" : "Skip"}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
