// Dictation-panel overlay: the camera preview and armed chip while recording, and the mode toast after paste.
// Rendered in the top 190 px of the panel window (208x264 for the pill, taller with a live transcript), and
// never through upstream toast(), which resizes the transparent window and flashes it.
import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Video } from "../../components/icons";
import { useCopyFeedback } from "../../hooks/useCopyFeedback";
import type { LiveState, PromptResult } from "../contracts.ts";
import { promptEngine } from "../host.ts";
import { subscribePreview, subscribePreviewHand } from "../signals/capture/camera.ts";
import { ModeIcon, modeStyle, useModeLabel } from "./modes";

export const TOAST_MS = 4000;

/** Fed by the host wiring: subscribe() → setLive, finalize() → setResult. */
export const usePELive = create<{ live: LiveState | null; result: PromptResult | null }>(() => ({
  live: null,
  result: null,
}));
export const setLive = (live: LiveState | null) => usePELive.setState({ live });
export const setResult = (result: PromptResult | null) => usePELive.setState({ result });

/** The id the toast names: the mode, or the library snippet a gesture picked. null = nothing fired. */
export const firedId = (r: PromptResult) =>
  r.decision.snippet ?? (r.decision.mode !== "none" ? r.decision.mode : null);

/** Every action a recording added, in the order its hand sign was shown. Empty = nothing fired. */
export const firedIds = (r: PromptResult): string[] => {
  const first = firedId(r);
  return first ? [first, ...(r.decision.also ?? [])] : [];
};

/** Icon and label for each action, in order, on one line. */
function ModeList({ ids, label, size }: { ids: string[]; label: (id: string) => string; size: string }) {
  return (
    <>
      {ids.map((id, i) => (
        <span key={`${i}:${id}`} className="inline-flex min-w-0 items-center gap-1" data-mode={i ? id : undefined}>
          {i > 0 && <span aria-hidden className="text-tertiary">·</span>}
          <ModeIcon id={id} className={`${size} shrink-0 ${modeStyle(id).text}`} />
          <span className="truncate">{label(id)}</span>
        </span>
      ))}
    </>
  );
}

const PILL =
  "pe-enter pointer-events-auto flex max-w-full items-center rounded-2xl border border-default bg-surface-secondary text-primary shadow-lg";

const NAMED_GESTURES = ["Victory", "Thumb_Up", "Open_Palm", "Thumb_Down", "l", "ok", "call_me"];
/** i18n key for what was detected: a built-in hand sign by name, a taught one as "hand", anything else as "signals". */
export const detectedKey = (signal: string) => {
  if (!signal.startsWith("gesture:")) return "promptEngine.detected.signals";
  const id = signal.slice("gesture:".length);
  return `promptEngine.detected.${NAMED_GESTURES.includes(id) ? id : "hand"}`;
};

// The hand's joints joined finger by finger, as in Teach a gesture: thumb, four fingers, then across the palm.
const HAND_LINES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];

/** White hand lines on a canvas laid over an object-cover video of size vw x vh; clears first, draws nothing for null. */
export function drawHandLines(canvas: HTMLCanvasElement, vw: number, vh: number, landmarks: number[] | null) {
  const ctx = canvas.getContext?.("2d");
  if (!ctx) return;
  const { width: W, height: H } = canvas;
  ctx.clearRect(0, 0, W, H);
  if (!landmarks || !vw || !vh) return;
  // object-cover scales the frame to fill the box and crops the overflow evenly; map 0..1 points the same way.
  const s = Math.max(W / vw, H / vh);
  const ox = (W - vw * s) / 2;
  const oy = (H - vh * s) / 2;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const line of HAND_LINES) {
    ctx.beginPath();
    line.forEach((i, n) => {
      const x = ox + landmarks[2 * i] * vw * s;
      const y = oy + landmarks[2 * i + 1] * vh * s;
      if (n) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.stroke();
  }
}

/** The live picture while recording, mirrored like a mirror. Shows the recording's own stream; keeps nothing. */
export function CameraPreview() {
  const { t } = useTranslation();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const lines = useRef<HTMLCanvasElement>(null);
  useEffect(() => subscribePreview(setStream), []);
  useEffect(() => {
    if (!stream) return;
    return subscribePreviewHand((hand) => {
      const v = ref.current;
      if (lines.current) drawHandLines(lines.current, v?.videoWidth ?? 0, v?.videoHeight ?? 0, hand);
    });
  }, [stream]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play?.()?.catch?.(() => {});
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  if (!stream) return null;
  return (
    <div className="pe-enter overflow-hidden rounded-xl border border-default bg-black shadow-lg">
      {/* Video and lines share one mirror, so the lines sit on the hand. */}
      <div className="relative h-[132px] w-[176px] [transform:scaleX(-1)]">
        <video
          ref={ref}
          muted
          playsInline
          aria-label={t("promptEngine.cameraPreview")}
          className="block size-full object-cover"
        />
        <canvas ref={lines} width={352} height={264} aria-hidden className="absolute inset-0 size-full" />
      </div>
    </div>
  );
}

export function ArmedChip({ live }: { live: LiveState }) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const cameraOn = live.camera === "live";
  const armed = live.armed !== "none" ? live.armed : null;
  const detected = armed && live.detected ? t(detectedKey(live.detected)) : null;
  if (!cameraOn && !armed) return null;
  return (
    // Keyed so the pill pops in again each time a different sign or mode takes the lead.
    <div
      key={`${armed}:${live.also?.join(",")}:${live.detected}`}
      className={`${PILL} flex-col items-start gap-0.5 px-2.5 py-1 text-[11px] font-medium leading-4`}
    >
      {(cameraOn || detected) && (
        <span className="inline-flex max-w-full items-center gap-1 text-secondary">
          {cameraOn && (
            <>
              <span className="size-1.5 shrink-0 rounded-full bg-green-solid" aria-hidden />
              <Video className="size-3 shrink-0" aria-hidden />
              <span className="shrink-0">{t("promptEngine.cameraOn")}</span>
            </>
          )}
          {cameraOn && detected && <span aria-hidden>·</span>}
          {detected && (
            <span className="truncate" data-detected={live.detected}>
              {detected}
            </span>
          )}
        </span>
      )}
      {armed && (
        <span className="inline-flex max-w-full items-center gap-1 text-xs" data-mode={armed}>
          <ModeList ids={[armed, ...(live.also ?? [])]} label={label} size="size-3.5" />
        </span>
      )}
    </div>
  );
}

export function PEToast({ result }: { result: PromptResult }) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const { copied, copy } = useCopyFeedback(result.rawTranscript);
  const ids = firedIds(result);
  const id = ids[0];
  if (!id) return null;
  return (
    <div className={`${PILL} w-full flex-col items-stretch gap-0.5 px-3 py-1.5`} data-mode={id}>
      <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium leading-4">
        <ModeList ids={ids} label={label} size="size-3.5" />
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] leading-4">
        <span className="truncate text-tertiary">{t(`promptEngine.via.${result.via}`)}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className="shrink-0 rounded px-1 font-medium text-secondary hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/60"
        >
          {copied ? t("promptEngine.copied") : t("promptEngine.copyOriginal")}
        </button>
      </div>
    </div>
  );
}

export function PEOverlay({
  onInteractiveChange,
  durationMs = TOAST_MS,
}: {
  /** The window is click-through; hovering the toast must capture the pointer to reach the button. */
  onInteractiveChange?: (interactive: boolean) => void;
  durationMs?: number;
}) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const live = usePELive((s) => s.live);
  const result = usePELive((s) => s.result);
  const [shown, setShown] = useState<PromptResult | null>(null);
  const [hovered, setHovered] = useState(false);
  const [announce, setAnnounce] = useState("");

  useEffect(() => promptEngine.subscribe(setLive), []);

  useEffect(() => {
    const ids = result ? firedIds(result) : [];
    setShown(ids.length ? result : null);
    setAnnounce(ids.length && result ? `${ids.map(label).join(", ")}. ${t(`promptEngine.via.${result.via}`)}` : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per result
  }, [result]);

  // Auto-dismiss; the clock restarts after the pointer leaves.
  useEffect(() => {
    if (!shown || hovered) return;
    const timer = setTimeout(() => setShown(null), durationMs);
    return () => clearTimeout(timer);
  }, [shown, hovered, durationMs]);

  const hover = (on: boolean) => {
    setHovered(on);
    onInteractiveChange?.(on);
  };

  return (
    // A fixed 178 px slot at the window top (132 preview + 6 gap + 40 chip), filled from its bottom edge:
    // the chip or toast always sits just above the pill or the live-transcript panel, the preview above that.
    // Both window shapes keep this much room (PILL_WINDOW_SIZE, PE_OVERLAY_ROOM in windowConfig.js).
    <div className="pe-root dark pointer-events-none absolute inset-x-3 top-3 z-50 flex h-[178px] flex-col items-center justify-end gap-1.5">
      {/* Mounted once and kept, so screen readers announce text changes. */}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>
      <CameraPreview />
      <div
        className="flex max-w-full justify-center"
        onMouseEnter={() => shown && hover(true)}
        onMouseLeave={() => hovered && hover(false)}
      >
        {shown ? <PEToast result={shown} /> : live ? <ArmedChip live={live} /> : null}
      </div>
    </div>
  );
}
