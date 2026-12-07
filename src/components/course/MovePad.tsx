import { useEffect } from "react";
import { FACE_TURNS } from "../../cube/moves";

/** The 18 face turns as buttons, plus keyboard input (letter = clockwise, Shift = prime). */
export function MovePad({
  onMove,
  disabled,
  extra = [],
}: {
  onMove: (move: string) => void;
  disabled?: boolean;
  /** Extra buttons, e.g. whole-cube rotations ["y", "y'"]. Keys x/y/z work when present. */
  extra?: string[];
}) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (k.length !== 1) return;
      const prime = e.shiftKey ? "'" : "";
      if ("UDRLFB".includes(k)) {
        e.preventDefault();
        onMove(k + prime);
      } else if ("XYZ".includes(k) && extra.some((m) => m[0] === k.toLowerCase())) {
        e.preventDefault();
        onMove(k.toLowerCase() + prime);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onMove, disabled, extra]);

  return (
    <div className="pad">
      {FACE_TURNS.map((m) => (
        <button key={m} className="move" disabled={disabled} onClick={() => onMove(m)}>
          {m}
        </button>
      ))}
      {extra.map((m) => (
        <button key={m} className="move ghost" disabled={disabled} onClick={() => onMove(m)}>
          {m}
        </button>
      ))}
    </div>
  );
}

/** Same move? (R2 and R2' count as equal; R1 equals R.) */
export function sameMove(a: string, b: string): boolean {
  const norm = (m: string) => {
    const match = /^([A-Za-z]+)(\d*)('?)$/.exec(m.trim());
    if (!match) return m;
    const n = (match[2] ? parseInt(match[2], 10) : 1) * (match[3] ? -1 : 1);
    return `${match[1]}:${((n % 4) + 4) % 4}`;
  };
  return norm(a) === norm(b);
}

export function invertMove(m: string): string {
  if (m.endsWith("2")) return m;
  return m.endsWith("'") ? m.slice(0, -1) : m + "'";
}

const DIRECTION: Record<string, [string, string]> = {
  R: ["the front stickers go up", "the front stickers go down"],
  L: ["the front stickers go down", "the front stickers go up"],
  U: ["the front stickers go left", "the front stickers go right"],
  D: ["the front stickers go right", "the front stickers go left"],
  F: ["it turns like a steering wheel to the right", "it turns like a steering wheel to the left"],
  B: ["seen from the front, the top row goes left", "seen from the front, the top row goes right"],
  x: ["the whole cube turns like R", "the whole cube turns like R'"],
  y: ["the whole cube turns like U (front goes left)", "the whole cube turns like U' (front goes right)"],
  z: ["the whole cube turns like F", "the whole cube turns like F'"],
};

/** Specific feedback for a wrong move: same face but wrong direction gets a "how", not just a "no". */
export function moveFeedback(pressed: string, expected: string): string {
  const face = (m: string) => m.replace(/[2']/g, "");
  if (face(pressed) === face(expected)) {
    const d = DIRECTION[face(expected)];
    if (expected.endsWith("2")) return `Right face! This one is a half turn: ${expected}. Undoing yours…`;
    const ccw = expected.endsWith("'");
    return `Right face, other direction: in ${expected}, ${d ? d[ccw ? 1 : 0] : "turn it the other way"}. Undoing yours…`;
  }
  return `That was ${pressed}; this step is ${expected}. Undoing it…`;
}
