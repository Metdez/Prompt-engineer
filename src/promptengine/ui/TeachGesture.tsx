// "Teach a gesture" (GEST-04): explain → capture (resting hand, then the sign) → review.
// The camera opens only from the explicit button, shows "Camera on" while open, and stop()
// runs on close, unmount, page hide, entering review and every failure. Only numbers are saved.
import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Video } from "../../components/icons";
import {
  MODES,
  type GestureTarget,
  type GestureTeacher,
  type GestureTemplate,
  type TeacherFrame,
} from "../contracts.ts";
import { captureTemplate } from "../gestures/teach.ts";
import type { HandObservation } from "../gestures/geometry.ts";
import { NONE_ID } from "../gestures/knn.ts";
import { GESTURE_DEFAULTS } from "../gestures/defaults.ts";
import { SNIPPET_DEFAULTS } from "../prompt/snippets.ts";
import { useModeLabel } from "./modes";
import { useSettings } from "./useSettings";
import { CAMERA_CHANNEL } from "../signals/capture/camera.ts";

export const SAMPLES = 24;

const HINTS: [RegExp, string][] = [
  [/^need at least/, "frames"],
  [/^hold the hand still/, "still"],
  [/^use the same hand/, "sameHand"],
  [/^keep all fingers/, "inFrame"],
  [/^move the hand closer/, "closer"],
  [/^samples are identical/, "identical"],
  [/^samples vary too much/, "vary"],
  [/^looks like /, "similar"],
];

/** Maps a captureTemplate reason to a translation key under promptEngine.teach.hint. */
export function hintFor(problem: string): { key: string; name?: string } {
  const key = HINTS.find(([re]) => re.test(problem))?.[1] ?? "retry";
  return key === "similar" ? { key, name: problem.slice("looks like ".length) } : { key };
}

/** gesture:<slug> from a typed name; names with no latin letters get a generated slug. */
export function gestureId(name: string, now = Date.now()): `gesture:${string}` {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .slice(0, 32);
  return `gesture:${slug || `g${now.toString(36)}`}`;
}

// K6 landmarks are 21 x,y pairs in frame space. A frame without a handedness label counts as a right hand.
const toHand = (f: TeacherFrame, aspect: number): { t: number; hand: HandObservation | null } => ({
  t: f.t,
  hand: f.landmarks
    ? {
        landmarks: Array.from({ length: f.landmarks.length / 2 }, (_, i) => ({
          x: f.landmarks![2 * i],
          y: f.landmarks![2 * i + 1],
        })),
        handedness: f.handedness ?? "Right",
        canned: f.recognized ? { label: f.recognized, score: 1 } : null,
        aspect,
      }
    : null,
});

/** Resting-hand samples kept across teaches; the newest win. Matches the library parser's per-template limit. */
export const REST_CAP = GESTURE_DEFAULTS.library.maxVectors;

/** Adds new resting samples to the saved ones instead of replacing them. */
export function mergeRest(
  saved: GestureTemplate | undefined,
  fresh: GestureTemplate
): GestureTemplate {
  return { ...fresh, vectors: [...(saved?.vectors ?? []), ...fresh.vectors].slice(-REST_CAP) };
}

const BONES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];

function drawHand(canvas: HTMLCanvasElement | null, landmarks: number[] | null) {
  const ctx = canvas?.getContext?.("2d");
  if (!canvas || !ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!landmarks) return;
  const p = (i: number) => [landmarks[2 * i] * canvas.width, landmarks[2 * i + 1] * canvas.height];
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const [a, b] of BONES) {
    ctx.beginPath();
    ctx.moveTo(...(p(a) as [number, number]));
    ctx.lineTo(...(p(b) as [number, number]));
    ctx.stroke();
  }
}

export function ProgressRing({ done, total }: { done: number; total: number }) {
  return (
    <div
      className="flex items-center gap-2"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <svg viewBox="0 0 40 40" className="size-10" aria-hidden>
        {Array.from({ length: total }, (_, i) => {
          const a = (i / total) * 2 * Math.PI - Math.PI / 2;
          return (
            <line
              key={i}
              x1={20 + 13 * Math.cos(a)}
              y1={20 + 13 * Math.sin(a)}
              x2={20 + 18 * Math.cos(a)}
              y2={20 + 18 * Math.sin(a)}
              strokeWidth={2}
              strokeLinecap="round"
              className={i < done ? "stroke-accent-solid" : "stroke-border-default"}
            />
          );
        })}
      </svg>
      <span className="text-xs font-medium tabular-nums text-primary">{`${done} / ${total}`}</span>
    </div>
  );
}

type Step = "explain" | "rest" | "pose" | "review";

function TeachFlow({ teacher, onDone }: { teacher: GestureTeacher; onDone: () => void }) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const library = useSettings((s) => s.library);
  const settings = useSettings((s) => s.settings);
  const { saveTemplates, update } = useSettings.getState();
  const [step, setStep] = useState<Step>("explain");
  const [cameraOn, setCameraOn] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [recording, setRecording] = useState(false); // a recording holds the camera
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [rest, setRest] = useState<GestureTemplate | null>(null);
  const [pose, setPose] = useState<ReturnType<typeof toHand>[]>([]);
  const [name, setName] = useState("");
  const [target, setTarget] = useState<GestureTarget>(MODES[0].id);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Every exit path releases the camera: unmount covers dialog close and save.
  useEffect(() => {
    const stop = () => teacher.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [teacher]);

  // A recording anywhere stops the teacher (and answers its start with "off"): show why, back to step 1.
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(CAMERA_CHANNEL);
      channel.onmessage = (e) => {
        if (e.data !== "recording") return;
        setRecording(true);
        setCameraOn(false);
        setBusy(false);
        setStep((s) => (s === "review" ? s : "explain"));
      };
    } catch {
      /* no BroadcastChannel: no recording can hold the camera */
    }
    return () => channel?.close();
  }, []);

  useEffect(() => {
    if (!cameraOn) return;
    if (videoRef.current) teacher.attachPreview(videoRef.current);
    return teacher.onFrame((f) => drawHand(canvasRef.current, f.landmarks));
  }, [cameraOn, teacher]);

  const stopCamera = () => {
    teacher.stop();
    setCameraOn(false);
  };

  const startCamera = async (next: Step) => {
    setUnavailable(false);
    setRecording(false);
    setProblems([]);
    try {
      const { camera } = await teacher.start({ camDeviceId: settings.camDeviceId });
      if (camera === "off") return setRecording(true);
      if (camera !== "live") throw new Error(camera);
      setCameraOn(true);
      setStep(next);
    } catch {
      stopCamera();
      setUnavailable(true);
    }
  };

  const capture = async () => {
    setBusy(true);
    setDone(0);
    setProblems([]);
    let got: TeacherFrame[];
    try {
      got = await teacher.captureSamples(SAMPLES, (n) => setDone(n));
    } catch {
      setBusy(false);
      stopCamera();
      setUnavailable(true);
      return;
    }
    const v = videoRef.current;
    const aspect = v?.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3;
    const hands = got.map((f) => toHand(f, aspect));
    setBusy(false);
    if (step === "rest") {
      const r = captureTemplate(hands, { id: NONE_ID, label: "Resting hand" }, []);
      if ("problems" in r) return setProblems(r.problems);
      setRest(r.template);
      setDone(0);
      setStep("pose");
    } else {
      const r = captureTemplate(hands, { id: "gesture:new", label: "new" }, [...library, rest!]);
      if ("problems" in r) return setProblems(r.problems);
      setPose(hands);
      stopCamera();
      setStep("review");
    }
  };

  const save = () => {
    const id = gestureId(name);
    const r = captureTemplate(pose, { id, label: name.trim(), target }, [...library, rest!]);
    if ("problems" in r) return setProblems(r.problems);
    saveTemplates([
      mergeRest(
        library.find((g) => g.id === NONE_ID),
        rest!
      ),
      r.template,
    ]);
    update({ gestureMap: { ...settings.gestureMap, [id]: target } });
    onDone();
  };

  const stepNumber = step === "explain" ? 1 : step === "review" ? 3 : 2;
  const capturing = step === "rest" || step === "pose";

  return (
    <>
      <DialogHeader>
        <div className="flex items-center justify-between gap-3 pe-6">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tertiary">
            {t("promptEngine.teach.step", { n: stepNumber, total: 3 })}
          </span>
          {cameraOn && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary"
              data-testid="pe-camera-on"
            >
              <span className="size-1.5 rounded-full bg-green-solid" aria-hidden />
              <Video className="size-3" aria-hidden />
              {t("promptEngine.cameraOn")}
            </span>
          )}
        </div>
        <DialogTitle>{t("promptEngine.teach.title")}</DialogTitle>
        <DialogDescription>
          {step === "explain"
            ? t("promptEngine.teach.explain")
            : step === "review"
              ? t("promptEngine.teach.reviewHelp")
              : t(`promptEngine.teach.${step}Instruction`)}
        </DialogDescription>
      </DialogHeader>

      {capturing && (
        <div className="space-y-3">
          {/* Mirrored for display only; the capture side reads the un-mirrored frame. */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-surface-tertiary -scale-x-100">
            <video ref={videoRef} className="size-full object-cover" muted playsInline autoPlay />
            <canvas
              ref={canvasRef}
              width={320}
              height={240}
              className="absolute inset-0 size-full"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <ProgressRing done={done} total={SAMPLES} />
            <Button size="sm" disabled={busy} onClick={() => void capture()}>
              {t("promptEngine.teach.record")}
            </Button>
          </div>
        </div>
      )}

      {step === "review" && (
        <div className="space-y-3">
          <label className="block space-y-1 text-xs font-medium text-primary">
            <span>{t("promptEngine.teach.name")}</span>
            <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block space-y-1 text-xs font-medium text-primary">
            <span>{t("promptEngine.teach.target")}</span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="h-9 w-full rounded-lg border border-default bg-surface-primary px-2 text-sm text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/60"
            >
              <optgroup label={t("promptEngine.teach.modesGroup")}>
                {MODES.map(({ id }) => (
                  <option key={id} value={id}>
                    {label(id)}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t("promptEngine.teach.snippetsGroup")}>
                {Object.entries(SNIPPET_DEFAULTS)
                  .filter(([, s]) => s.kind === "library")
                  .map(([id]) => (
                    <option key={id} value={id}>
                      {label(id)}
                    </option>
                  ))}
              </optgroup>
            </select>
          </label>
        </div>
      )}

      {(problems.length > 0 || unavailable || recording) && (
        <ul className="space-y-1 text-xs text-secondary" aria-live="polite" data-testid="pe-hints">
          {recording ? (
            <li>{t("promptEngine.teach.recording")}</li>
          ) : (
            unavailable && <li>{t("promptEngine.teach.unavailable")}</li>
          )}
          {[
            ...new Set(
              problems
                .map((p) => hintFor(p))
                .map((h) => t(`promptEngine.teach.hint.${h.key}`, { name: h.name }))
            ),
          ].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          {t("promptEngine.cancel")}
        </Button>
        {step === "explain" && (
          <Button onClick={() => void startCamera("rest")}>
            {t("promptEngine.teach.startCamera")}
          </Button>
        )}
        {step === "review" && (
          <>
            <Button variant="outline" onClick={() => void startCamera("pose")}>
              {t("promptEngine.teach.retake")}
            </Button>
            <Button disabled={!name.trim()} onClick={save}>
              {t("promptEngine.save")}
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  );
}

export function TeachGestureDialog({
  teacher,
  onClose,
}: {
  teacher: GestureTeacher;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="pe-root max-w-md">
        <TeachFlow teacher={teacher} onDone={onClose} />
      </DialogContent>
    </Dialog>
  );
}
