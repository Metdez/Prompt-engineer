import type React from "react";
import { useTranslation } from "react-i18next";
import { Home, BarChart3, MessageSquare, Pencil, Blocks } from "./icons";
import { isAgentAllowed } from "../stores/policyRules";
import { usePolicyStore } from "../stores/policyStore";

export type ControlPanelView =
  "home" | "insights" | "chat" | "dictionary" | "integrations";

export interface ControlPanelNavItem {
  id: ControlPanelView;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

/**
 * Single source of truth for main-window navigation. The sidebar renders these
 * rows and the top bar shows the active item's label as the page title, so the
 * two can never disagree.
 */
export function useControlPanelNavItems(): ControlPanelNavItem[] {
  const { t } = useTranslation();
  const agentAllowed = usePolicyStore(isAgentAllowed);

  return [
    { id: "home", label: t("sidebar.home"), icon: Home },
    { id: "insights", label: t("sidebar.insights"), icon: BarChart3 },
    ...(agentAllowed
      ? [{ id: "chat" as const, label: t("sidebar.chat"), icon: MessageSquare }]
      : []),
    { id: "dictionary", label: t("sidebar.writing"), icon: Pencil },
    { id: "integrations", label: t("sidebar.integrations"), icon: Blocks },
  ];
}
