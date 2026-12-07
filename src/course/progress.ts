import { useCallback, useEffect, useState } from "react";
import { COLORS, type Color } from "../cube/model";
import type { Flat } from "../cube/facelets";

/** What we remember between visits. Lives in this browser only. */
export interface Progress {
  /** Lessons finished properly: every exercise done, every quiz answered, coach goal reached. */
  completed: string[];
  /** Lessons opened and gone through, possibly skipping parts. */
  seen: string[];
  /** The learner's real cube as we last knew it (scanned, then updated by every coached step). */
  cube: Flat | null;
  cubeUpdatedAt: number | null;
}

const KEY = "rubics-clue.progress.v1";
const EMPTY: Progress = { completed: [], seen: [], cube: null, cubeUpdatedAt: null };

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const p = JSON.parse(raw) as Progress;
    const cubeOk = Array.isArray(p.cube) && p.cube.length === 54 && p.cube.every((c: Color) => COLORS.includes(c));
    return {
      completed: Array.isArray(p.completed) ? p.completed : [],
      seen: Array.isArray(p.seen) ? p.seen : [],
      cube: cubeOk ? p.cube : null,
      cubeUpdatedAt: p.cubeUpdatedAt ?? null,
    };
  } catch {
    return EMPTY;
  }
}

function save(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: progress lasts for this visit only */
  }
}

const listeners = new Set<(p: Progress) => void>();
let current: Progress | null = null;

/** Shared progress state (all components see the same value). */
export function useProgress() {
  const [p, setP] = useState<Progress>(() => (current ??= load()));
  useEffect(() => {
    listeners.add(setP);
    return () => void listeners.delete(setP);
  }, []);
  const update = useCallback((fn: (p: Progress) => Progress) => {
    current = fn(current ?? load());
    save(current);
    listeners.forEach((l) => l(current!));
  }, []);
  return {
    progress: p,
    completeLesson: (id: string) => update((x) => (x.completed.includes(id) ? x : { ...x, completed: [...x.completed, id] })),
    markSeen: (id: string) => update((x) => (x.seen.includes(id) ? x : { ...x, seen: [...x.seen, id] })),
    setCube: (cube: Flat | null) => update((x) => ({ ...x, cube, cubeUpdatedAt: cube ? Date.now() : null })),
    reset: () => update(() => EMPTY),
  };
}
