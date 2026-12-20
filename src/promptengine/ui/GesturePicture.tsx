// A small hand-skeleton picture of a gesture, drawn from joint numbers (built-in pose or the user's
// saved samples). Shown mirrored, as in the camera preview. Without a pose it renders nothing.
// Decorative: the gesture's name is always printed beside it, which is what screen readers read.
import React from "react";
import { useTranslation } from "react-i18next";
import type { GestureTemplate } from "../contracts.ts";
import { BONES, TIPS, fitPose, gesturePose, gesturesFor } from "../gestures/picture.ts";
import { useSettings } from "./useSettings";

export function GesturePicture({
  id,
  name,
  library,
  className = "size-7",
}: {
  id: string;
  name: string;
  library: GestureTemplate[];
  className?: string;
}) {
  const pose = gesturePose(id, library);
  if (!pose) return null;
  const p = fitPose(pose);
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      data-gesture={id}
      className={`shrink-0 rounded-md bg-surface-tertiary text-primary ${className}`}
    >
      <title>{name}</title>
      <g fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
        {BONES.map(([a, b]) => (
          <line key={`${a}-${b}`} x1={p[a][0]} y1={p[a][1]} x2={p[b][0]} y2={p[b][1]} />
        ))}
      </g>
      {TIPS.map((i) => (
        <circle key={i} cx={p[i][0]} cy={p[i][1]} r={1.1} fill="currentColor" />
      ))}
    </svg>
  );
}

/** The hand signs that currently fire a mode or skill (built-in or taught), drawn large with their names. */
export function ModeHandSigns({ id }: { id: string }) {
  const { t } = useTranslation();
  const gestureMap = useSettings((s) => s.settings.gestureMap);
  const library = useSettings((s) => s.library);
  const ids = gesturesFor(id, gestureMap, library);
  if (!ids.length) return null;
  // Taught gestures show their own name; built-ins use the overlay's names.
  const name = (g: string) =>
    library.find((x) => x.id === g)?.label ??
    t(`promptEngine.detected.${g.replace(/^gesture:/, "")}`, {
      defaultValue: t("promptEngine.detected.hand"),
    });
  return (
    <ul
      aria-label={t("promptEngine.detected.hand")}
      data-testid="pe-mode-gestures"
      className="flex flex-wrap gap-3"
    >
      {ids.map((g) => (
        <li key={g} className="flex flex-col items-center gap-1 text-[11px] text-secondary">
          <GesturePicture id={g} name={name(g)} library={library} className="size-20" />
          <span>{name(g)}</span>
        </li>
      ))}
    </ul>
  );
}
