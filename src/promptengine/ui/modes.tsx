import React from "react";
import { useTranslation } from "react-i18next";
import {
  Bug,
  ListChecks,
  MessageCircleQuestion,
  Search,
  Sparkles,
  Zap,
} from "../../components/icons";
import type { IconComponent } from "../../components/icons/createIcon";
import { MODES } from "../contracts.ts";
import { SNIPPET_DEFAULTS } from "../prompt/snippets.ts";
import { useSettings } from "./useSettings";
import "./tokens.css";

function ChevronsRight(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M6 7l5 5-5 5" />
      <path d="M13 7l5 5-5 5" />
    </svg>
  );
}

// Full class names so Tailwind emits the --color-mode-* tokens. An id not listed
// here (a seventh mode, a library snippet) gets the neutral style and icon.
const STYLES: Record<string, { icon: IconComponent; text: string; surface: string }> = {
  swarm: { icon: Zap, text: "text-mode-swarm", surface: "bg-mode-swarm-surface" },
  research_first: {
    icon: Search,
    text: "text-mode-research-first",
    surface: "bg-mode-research-first-surface",
  },
  keep_going: {
    icon: ChevronsRight as IconComponent,
    text: "text-mode-keep-going",
    surface: "bg-mode-keep-going-surface",
  },
  plan_first: {
    icon: ListChecks,
    text: "text-mode-plan-first",
    surface: "bg-mode-plan-first-surface",
  },
  grill_me: {
    icon: MessageCircleQuestion,
    text: "text-mode-grill-me",
    surface: "bg-mode-grill-me-surface",
  },
  review_it: { icon: Bug, text: "text-mode-review-it", surface: "bg-mode-review-it-surface" },
};
const NEUTRAL = { icon: Sparkles, text: "text-secondary", surface: "bg-surface-tertiary" };

export const modeStyle = (id: string) => STYLES[id] ?? NEUTRAL;

/** Display name for a mode, library snippet or own skill id, translated, falling back to the data label. */
export function useModeLabel(): (id: string) => string {
  const { t } = useTranslation();
  const skills = useSettings((s) => s.settings.skills);
  const modes = useSettings((s) => s.settings.modes);
  return (id) => {
    const own = skills?.[id as keyof typeof skills] ?? modes?.[id as keyof typeof modes];
    if (own) return own; // the user's own name, shown as typed
    const data = MODES.find((m) => m.id === id)?.label ?? SNIPPET_DEFAULTS[id]?.label ?? id;
    return SNIPPET_DEFAULTS[id]?.kind === "library"
      ? t(`promptEngine.snippets.${id}`, { defaultValue: data })
      : t(`promptEngine.modes.${id}.label`, { defaultValue: data });
  };
}

export function ModeIcon({ id, className = "size-3.5" }: { id: string; className?: string }) {
  const Icon = modeStyle(id).icon;
  return <Icon className={`shrink-0 ${className}`} aria-hidden />;
}

/** Icon + label on the mode's own opaque surface, so colour is never the only cue. */
export function ModeChip({ id, className = "" }: { id: string; className?: string }) {
  const label = useModeLabel()(id);
  return (
    <span
      data-mode={id}
      className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 ${modeStyle(id).text} ${modeStyle(id).surface} ${className}`}
    >
      <ModeIcon id={id} className="size-3" />
      <span className="truncate">{label}</span>
    </span>
  );
}
