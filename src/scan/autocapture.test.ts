import { describe, expect, it } from "vitest";
import { AutoCapture, STEADY_MS } from "./autocapture";
import { TYPICAL_CAMERA_RGB } from "./classify";
import type { RGB } from "./color";
import type { GridSample } from "./sampler";

const T = TYPICAL_CAMERA_RGB;
const face = (colors: RGB[], spread = 2): GridSample => ({ colors, spread: colors.map(() => spread) });
const scrambledGreen = face([T.red, T.white, T.blue, T.yellow, T.green, T.orange, T.green, T.white, T.red]);

function run(judge: AutoCapture, sample: GridSample, ms: number, scanned: RGB[] = []) {
  let v = judge.update(0, sample, scanned);
  for (let t = 16; t <= ms; t += 16) v = judge.update(t, sample, scanned);
  return v;
}

describe("auto-capture", () => {
  it("fires after the face has been steady long enough", () => {
    const j = new AutoCapture();
    expect(run(j, scrambledGreen, STEADY_MS / 2)).toMatchObject({ ok: true, ready: false });
    expect(run(new AutoCapture(), scrambledGreen, STEADY_MS + 150)).toMatchObject({ ok: true, ready: true, center: "green" });
  });

  it("waits while the cube moves", () => {
    const j = new AutoCapture();
    let v = j.update(0, scrambledGreen, []);
    for (let t = 16; t < 2000; t += 16) {
      const wobble = Math.sin(t / 30) * 40;
      v = j.update(t, face(scrambledGreen.colors.map(([r, g, b]) => [r + wobble, g, b - wobble] as RGB)), []);
    }
    expect(v).toMatchObject({ ok: false, reason: "moving" });
  });

  it("rejects uneven cells, non-cube colors, already-scanned faces and blank walls", () => {
    expect(run(new AutoCapture(), face(scrambledGreen.colors, 15), 1000)).toMatchObject({ reason: "uneven" });
    expect(run(new AutoCapture(), face(Array(9).fill([15, 15, 15] as RGB)), 1000)).toMatchObject({ reason: "no-face" });
    expect(run(new AutoCapture(), scrambledGreen, 1000, [T.white, T.green])).toMatchObject({ reason: "already-scanned" });
    expect(run(new AutoCapture(), face(Array(9).fill([200, 200, 200] as RGB)), 1000)).toMatchObject({ reason: "one-color" });
  });

  it("accepts a solved (one-color) face when it is clearly colored", () => {
    expect(run(new AutoCapture(), face(Array(9).fill(T.blue)), 1000)).toMatchObject({ ok: true, ready: true });
  });
});
