import { useEffect, useMemo, useRef, useState } from "react";
import { WESTERN_SCHEME, cloneState, COLORS, FACES, type Color, type CubeState, type Face } from "../cube/model";
import { getKPuzzle } from "../cube/pattern";
import { analyzeCaptures, guessColor, identifyFaces, type ScanResult } from "../scan/classify";
import { AutoCapture, VERDICT_TEXT, type FrameVerdict } from "../scan/autocapture";
import { deltaE2000, rgbToLab, type RGB } from "../scan/color";
import { centeredGrid, combineFrames, sampleGrid } from "../scan/sampler";
import { CubeNet, STICKER_HEX } from "./CubeNet";
import type { SetStateResult } from "./Cube";

const scheme = WESTERN_SCHEME;
const FRAMES_PER_CAPTURE = 10;

interface Props {
  /** Applies a scanned state to the cube; validation messages come back if it is rejected. */
  onApply: (state: CubeState) => Promise<SetStateResult>;
  onClose: (scanned: boolean) => void;
}

/**
 * Camera scan: the user shows the 6 faces in any order and any rotation.
 * Each face is captured automatically once the photo is steady and clean
 * (or manually), then all 6 are analyzed together.
 */
export function Scanner({ onApply, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdx, setDeviceIdx] = useState(-1); // -1 = browser default (back camera on phones)
  const [camError, setCamError] = useState<CameraError | null>(null);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [ready, setReady] = useState(false);

  const [captures, setCaptures] = useState<RGB[][]>([]);
  const [capturing, setCapturing] = useState(false);
  const [autoCapture, setAutoCapture] = useState(true);
  const [verdict, setVerdict] = useState<FrameVerdict | null>(null);
  const [liveCenter, setLiveCenter] = useState<RGB | null>(null);

  const [result, setResult] = useState<ScanResult | null>(null);
  const [draft, setDraft] = useState<CubeState | null>(null);
  const [doubt, setDoubt] = useState<Set<string>>(new Set());
  const [brush, setBrush] = useState<Color>("white");
  const [applyIssues, setApplyIssues] = useState<string[]>([]);

  // Mutable state read by the animation loop.
  const loop = useRef({
    captures: [] as RGB[][],
    frames: null as RGB[][] | null,
    mirror: true,
    auto: true,
    active: true, // false while reviewing
    judge: new AutoCapture(),
  });
  loop.current.captures = captures;
  loop.current.auto = autoCapture;
  loop.current.active = !result && captures.length < 6;

  // --- Camera ---------------------------------------------------------------
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    setReady(false);
    setCamError(null);
    (async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw new DOMException("Camera API unavailable on this page", "InsecureContext");
        }
        const base: MediaTrackConstraints =
          deviceIdx >= 0 && devices[deviceIdx]
            ? { deviceId: { exact: devices[deviceIdx].deviceId } }
            : { facingMode: { ideal: "environment" } };
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { ...base, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (e) {
          // Some cameras reject the requested shape; anything is better than nothing.
          if ((e as DOMException).name !== "OverconstrainedError") throw e;
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        const settings = stream.getVideoTracks()[0].getSettings();
        loop.current.mirror = settings.facingMode !== "environment";
        const v = videoRef.current!;
        v.srcObject = stream;
        try {
          await v.play();
        } catch (e) {
          // "play() was interrupted" happens when React re-runs this effect; harmless if we were cancelled.
          if (cancelled) return;
          throw e;
        }
        if (cancelled) return;
        setReady(true);
        if (!devices.length) {
          const all = await navigator.mediaDevices.enumerateDevices();
          setDevices(all.filter((d) => d.kind === "videoinput"));
        }
      } catch (e) {
        if (cancelled) return;
        const err = e as DOMException;
        console.error("[Scanner] camera failed:", err.name, err.message, err);
        setCamError(await explainCameraError(err));
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceIdx, cameraAttempt]);

  // --- Frame loop: sample the grid, judge the photo, draw the overlay ---------
  const finishCaptureRef = useRef<(s: RGB[]) => void>(() => {});
  useEffect(() => {
    const work = document.createElement("canvas");
    const wctx = work.getContext("2d", { willReadFrequently: true })!;
    let raf = 0;
    let lastUi = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const v = videoRef.current;
      const canvas = canvasRef.current;
      if (!v || !canvas || v.readyState < 2 || !v.videoWidth) return;

      const w = Math.min(720, v.videoWidth);
      const h = Math.round((v.videoHeight * w) / v.videoWidth);
      if (work.width !== w || work.height !== h) {
        work.width = canvas.width = w;
        work.height = canvas.height = h;
      }
      wctx.drawImage(v, 0, 0, w, h);
      const grid = centeredGrid(w, h);
      const sample = sampleGrid(wctx.getImageData(grid.x, grid.y, grid.size, grid.size), { x: 0, y: 0, size: grid.size });

      const L = loop.current;
      const verdict = L.judge.update(now, sample, L.captures.map((c) => c[4]));
      if (L.frames) {
        L.frames.push(sample.colors);
        if (L.frames.length >= FRAMES_PER_CAPTURE) {
          const combined = combineFrames(L.frames);
          L.frames = null;
          L.judge.reset();
          finishCaptureRef.current(combined);
        }
      } else if (L.active && L.auto && verdict.ok && verdict.ready) {
        L.frames = [];
        setCapturing(true);
      }
      if (now - lastUi > 120) {
        lastUi = now;
        setVerdict(verdict);
        setLiveCenter(sample.colors[4]);
      }

      // --- overlay
      const ctx = canvas.getContext("2d")!;
      ctx.save();
      if (L.mirror) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, 0, 0, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, 0, w, grid.y);
      ctx.fillRect(0, grid.y + grid.size, w, h - grid.y - grid.size);
      ctx.fillRect(0, grid.y, grid.x, grid.size);
      ctx.fillRect(grid.x + grid.size, grid.y, w - grid.x - grid.size, grid.size);
      const cell = grid.size / 3;
      const good = verdict.ok;
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const x = grid.x + c * cell;
          const y = grid.y + r * cell;
          ctx.lineWidth = L.frames ? 4 : 2;
          ctx.strokeStyle = L.frames ? "#ffd500" : good ? "rgba(126,226,168,0.95)" : "rgba(255,255,255,0.8)";
          ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, Math.max(6, cell * 0.11), 0, Math.PI * 2);
          ctx.fillStyle = STICKER_HEX[guessColor(sample.colors[r * 3 + c]).color];
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "rgba(0,0,0,0.6)";
          ctx.stroke();
        }
      ctx.restore();

      // steadiness bar under the grid
      if (L.active && verdict.ok) {
        ctx.fillStyle = "rgba(255,255,255,0.2)";
        ctx.fillRect(grid.x, grid.y + grid.size + 10, grid.size, 6);
        ctx.fillStyle = "#7ee2a8";
        ctx.fillRect(grid.x, grid.y + grid.size + 10, grid.size * (L.frames ? 1 : verdict.progress), 6);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // --- Capture flow -----------------------------------------------------------
  function capture() {
    if (!ready || loop.current.frames || !loop.current.active) return;
    loop.current.frames = [];
    setCapturing(true);
  }

  finishCaptureRef.current = (samples: RGB[]) => {
    const next = [...loop.current.captures, samples];
    loop.current.captures = next;
    setCaptures(next);
    setCapturing(false);
    if (next.length === 6) analyze(next);
  };

  async function analyze(all: RGB[][]) {
    const r = analyzeCaptures(await getKPuzzle(), all, scheme);
    setResult(r);
    setDraft(cloneState(r.state));
    setDoubt(new Set(r.lowConfidence.map((s) => `${s.face}${s.index}`)));
    setApplyIssues([]);
    if (r.confident) {
      const applied = await onApply(r.state);
      if (applied.ok) return onClose(true);
      setApplyIssues(applied.messages);
    }
  }

  async function applyDraft() {
    if (!draft) return;
    const applied = await onApply(draft);
    if (applied.ok) onClose(true);
    else setApplyIssues(applied.messages);
  }

  function removeCapture(i: number) {
    setResult(null);
    setDraft(null);
    setCaptures((c) => c.filter((_, k) => k !== i));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
      if (e.key === " " && !result) {
        e.preventDefault();
        capture();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Which face each capture is (re-decided as captures come in) and which slot the face in view would fill.
  const faceOfCapture = useMemo(() => identifyFaces(captures.map((c) => c[4]), scheme)[0], [captures]);
  const target = useMemo((): Target | null => {
    if (!liveCenter || !verdict || (!verdict.ok && verdict.reason === "no-face") || captures.length >= 6) return null;
    if (!verdict.ok && verdict.reason === "already-scanned") {
      const live = rgbToLab(liveCenter);
      let best = 0;
      captures.forEach((c, i) => {
        if (deltaE2000(live, rgbToLab(c[4]), 2) < deltaE2000(live, rgbToLab(captures[best][4]), 2)) best = i;
      });
      return { face: faceOfCapture[best], already: true };
    }
    const pending = FACES.filter((f) => !faceOfCapture.includes(f));
    const color = guessColor(liveCenter, pending.map((f) => scheme[f])).color;
    return { face: pending.find((f) => scheme[f] === color)!, already: false };
  }, [liveCenter, verdict, captures, faceOfCapture]);

  const status = !ready
    ? null
    : capturing
      ? "Capturing… hold still"
      : verdict?.ok
        ? `Looks good. Hold steady…`
        : verdict
          ? VERDICT_TEXT[verdict.reason]
          : null;

  return (
    <div className="scanner-backdrop" role="dialog" aria-label="Scan your cube">
      <div className="scanner">
        <div className="scanner-head">
          <h2>Scan your cube</h2>
          <button onClick={() => onClose(false)} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="scanner-body">
          <div className="camera" hidden={!!result}>
            {/* Not display:none: Safari stops delivering frames to hidden videos. */}
            <video ref={videoRef} playsInline muted autoPlay className="offscreen-video" />
            {camError ? (
              <div className="cam-error">
                <p className="cam-error-title">{camError.title}</p>
                <ol>
                  {camError.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <p className="tip">
                  Browser said: <code>{camError.raw}</code>
                </p>
                <button className="primary" onClick={() => setCameraAttempt((n) => n + 1)}>
                  Try again
                </button>
              </div>
            ) : (
              <>
                <canvas ref={canvasRef} hidden={!ready} />
                {!ready && (
                  <p className="cam-status">
                    Starting camera… If your browser asks for camera access, choose <b>Allow</b>.
                  </p>
                )}
              </>
            )}
          </div>

          {!result ? (
            <div className="scanner-side">
              <p className="step-label">
                {captures.length} of 6 faces
                {target && !target.already && (
                  <>
                    {" "}· in view:{" "}
                    <b style={{ color: STICKER_HEX[scheme[target.face]] }}>{scheme[target.face]}</b>
                  </>
                )}
              </p>
              <p className="how">Show each face to the camera, in any order and any way up.</p>
              <p className="tip">
                Easy routine: the 4 sides by turning the cube, then the top and the bottom. Fill the grid; even light, no glare.
              </p>
              {status && <p className={verdict?.ok || capturing ? "notice" : "warn"}>{status}</p>}
              <button className="primary big" onClick={capture} disabled={!ready || capturing || captures.length >= 6}>
                {capturing ? "Hold still…" : "Capture now (Space)"}
              </button>
              <label className="check">
                <input type="checkbox" checked={autoCapture} onChange={(e) => setAutoCapture(e.target.checked)} />
                Capture automatically when steady
              </label>
              <FaceSlots
                captures={captures}
                faceOfCapture={faceOfCapture}
                target={target}
                onRemove={removeCapture}
              />
              {devices.length > 1 && (
                <button onClick={() => setDeviceIdx((deviceIdx + 1) % devices.length)}>Switch camera</button>
              )}
            </div>
          ) : (
            <div className="review">
              <ReviewSummary result={result} doubtCount={doubt.size} />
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
              <CubeNet
                state={draft!}
                size={30}
                highlight={doubt}
                measured={result.measured}
                onStickerClick={(face, index) => {
                  setDraft((d) => {
                    const n = cloneState(d!);
                    n[face][index] = brush;
                    return n;
                  });
                  setDoubt((s) => {
                    const n = new Set(s);
                    n.delete(`${face}${index}`);
                    return n;
                  });
                }}
              />
              <p className="tip">
                Big squares = detected color, small dot = what the camera saw. Pick a color, then tap a sticker to fix it.
              </p>
              {applyIssues.length > 0 && (
                <ul className="issues">
                  {applyIssues.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
              <div className="row">
                <button className="primary" onClick={applyDraft}>
                  Apply to cube
                </button>
                {FACES.map((f) => (
                  <button key={f} onClick={() => removeCapture(result.faceOfCapture.indexOf(f))}>
                    Retake {scheme[f]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type Target = { face: Face; already: boolean };

// Faces laid out as an unfolded cube: column, row.
const SLOT_POS: Record<Face, [number, number]> = { U: [2, 1], L: [1, 2], F: [2, 2], R: [3, 2], B: [4, 2], D: [2, 3] };

/** The 6 faces as a cube net: pending faces show only their center color, scanned ones what the camera saw. */
function FaceSlots({
  captures,
  faceOfCapture,
  target,
  onRemove,
}: {
  captures: RGB[][];
  faceOfCapture: Face[];
  target: Target | null;
  onRemove: (captureIndex: number) => void;
}) {
  return (
    <div className="slots">
      {FACES.map((face) => {
        const ci = faceOfCapture.indexOf(face);
        const cap = ci >= 0 ? captures[ci] : null;
        const isTarget = target?.face === face;
        const cls = ["slot", cap ? "done" : "pending", isTarget ? (target!.already ? "already" : "target") : ""].join(" ");
        return (
          <div key={face} className={cls} style={{ gridColumn: SLOT_POS[face][0], gridRow: SLOT_POS[face][1] }}>
            <span className="mini">
              {Array.from({ length: 9 }, (_, k) => (
                <span
                  key={k}
                  style={{
                    background: cap
                      ? `rgb(${cap[k].map(Math.round).join(",")})`
                      : k === 4
                        ? STICKER_HEX[scheme[face]]
                        : undefined,
                  }}
                />
              ))}
            </span>
            <span className="slot-label">{cap ? "✓ " : ""}{scheme[face]}</span>
            {cap && (
              <button className="thumb-x" aria-label={`Retake ${scheme[face]}`} onClick={() => onRemove(ci)}>
                ✕
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ReviewSummary({ result, doubtCount }: { result: ScanResult; doubtCount: number }) {
  return (
    <div className="summary">
      {result.valid ? (
        <p>
          {result.autoFix ? "Almost there. " : "This is a valid cube. "}
          {doubtCount > 0
            ? `${doubtCount} sticker${doubtCount > 1 ? "s are" : " is"} uncertain (outlined); please check ${doubtCount > 1 ? "them" : "it"} against your cube.`
            : "Please confirm it matches your cube."}
        </p>
      ) : (
        <>
          <p>The scan doesn't add up to a real cube yet. Fix the outlined stickers or retake a face.</p>
          <ul className="issues">
            {result.problems.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </>
      )}
      {result.autoFix && <p className="warn">{result.autoFix}</p>}
    </div>
  );
}

interface CameraError {
  title: string;
  steps: string[];
  raw: string;
}

async function explainCameraError(err: DOMException): Promise<CameraError> {
  const raw = `${err.name}: ${err.message}`;
  const isMac = /Mac/.test(navigator.platform);
  let sitePermission: PermissionState | "unknown" = "unknown";
  try {
    sitePermission = (await navigator.permissions.query({ name: "camera" as PermissionName })).state;
  } catch {
    /* not supported (Safari/Firefox) */
  }

  if (err.name === "InsecureContext") {
    return {
      title: "The camera only works on a secure page.",
      steps: ["Open the app at http://localhost:5174 (or over https), not a network IP address."],
      raw,
    };
  }
  if (err.name === "NotAllowedError" && /dismiss/i.test(err.message)) {
    return {
      title: "The camera permission prompt was closed.",
      steps: ["Click Try again, then choose Allow when the browser asks."],
      raw,
    };
  }
  if (err.name === "NotAllowedError" || err.name === "SecurityError") {
    // Chromium reports a macOS-level block as "Permission denied by system" without ever prompting.
    if (/system/i.test(err.message) || (isMac && sitePermission !== "denied")) {
      return {
        title: "macOS is blocking your browser from using the camera.",
        steps: [
          "Open System Settings → Privacy & Security → Camera.",
          "Turn on your browser (e.g. Arc, Chrome or Safari).",
          "Quit and reopen the browser (macOS requires this), then click Try again.",
        ],
        raw,
      };
    }
    return {
      title: "Camera access is blocked for this site.",
      steps: [
        "Click the site controls next to the address (the slider/lock icon; in Arc, the URL bar → site settings).",
        "Set Camera to Allow, then click Try again.",
      ],
      raw,
    };
  }
  if (err.name === "NotReadableError" || err.name === "AbortError") {
    return {
      title: "The camera is busy or couldn't start.",
      steps: ["Close other apps or tabs using the camera (Zoom, Meet, FaceTime, Photo Booth).", "Then click Try again."],
      raw,
    };
  }
  if (err.name === "NotFoundError" || err.name === "OverconstrainedError") {
    return { title: "No camera found.", steps: ["Connect a camera, then click Try again."], raw };
  }
  return { title: "Couldn't start the camera.", steps: ["Click Try again. If it keeps failing, reload the page."], raw };
}
