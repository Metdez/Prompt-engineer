// Dictation-panel overlay: the armed chip while recording and the mode toast after paste.
// Rendered inside the fixed 208x120 window (184 px usable) and never through upstream toast(),
// which resizes the transparent window and flashes it.
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Video } from "../../components/icons";
import { useCopyFeedback } from "../../hooks/useCopyFeedback";
import type { LiveState, PromptResult } from "../contracts.ts";
import { promptEngine } from "../host.ts";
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

const PILL =
  "pe-enter pointer-events-auto flex max-w-full items-center rounded-2xl border border-default bg-surface-secondary text-primary shadow-lg";

export function ArmedChip({ live }: { live: LiveState }) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const cameraOn = live.camera === "live";
  const armed = live.armed !== "none" ? live.armed : null;
  if (!cameraOn && !armed) return null;
  return (
    <div className={`${PILL} gap-2 px-2.5 py-1 text-[11px] font-medium leading-4`}>
      {cameraOn && (
        <span className="inline-flex items-center gap-1 text-secondary">
          <span className="size-1.5 rounded-full bg-green-solid" aria-hidden />
          <Video className="size-3" aria-hidden />
          <span>{t("promptEngine.cameraOn")}</span>
        </span>
      )}
      {armed && (
        <span className="inline-flex min-w-0 items-center gap-1" data-mode={armed}>
          <ModeIcon id={armed} className={`size-3 ${modeStyle(armed).text}`} />
          <span className="truncate">{label(armed)}</span>
        </span>
      )}
    </div>
  );
}

export function PEToast({ result }: { result: PromptResult }) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const { copied, copy } = useCopyFeedback(result.rawTranscript);
  const id = firedId(result);
  if (!id) return null;
  return (
    <div className={`${PILL} w-full flex-col items-stretch gap-0.5 px-3 py-1.5`} data-mode={id}>
      <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium leading-4">
        <ModeIcon id={id} className={`size-3.5 ${modeStyle(id).text}`} />
        <span className="truncate">{label(id)}</span>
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
    const id = result && firedId(result);
    setShown(id ? result : null);
    setAnnounce(id && result ? `${label(id)}. ${t(`promptEngine.via.${result.via}`)}` : "");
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
    <div className="pe-root dark pointer-events-none absolute inset-x-3 top-3 z-50 flex justify-center">
      {/* Mounted once and kept, so screen readers announce text changes. */}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>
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
