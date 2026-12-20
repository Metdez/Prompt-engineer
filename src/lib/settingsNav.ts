import { plansBillingTarget } from "../helpers/settingsTargets.js";

export type SettingsSectionType =
  | "general"
  | "toneStyle"
  | "hotkeys"
  | "promptEngine" // PE-SEAM UI3
  | "speechToText"
  | "llms"
  | "privacyData"
  | "system";

export type SettingsNavGroup = "account" | "aiModels" | "system";

export interface SettingsNavEntry {
  id: SettingsSectionType;
  group: SettingsNavGroup;
}

// The old AI Models sidebar had four items (transcription, meetings,
// intelligence, agentMode) — they now collapse into two: speechToText + llms.
// Legacy deep-links land on the matching sub-tab via LEGACY_SUB_TAB.
// "dictationAgent" (the Home GPU banner) and "noteFormatting" (a note action's
// error toast) are live deep-links, not legacy aliases.
export const SECTION_ALIASES: Record<string, SettingsSectionType> = {
  aiModels: "llms",
  agentConfig: "llms",
  agentMode: "llms",
  dictationAgent: "llms",
  dictationCleanup: "llms",
  intelligence: "llms",
  meetings: "llms",
  noteFormatting: "llms",
  prompts: "llms",
  transcription: "speechToText",
  uploadTranscription: "speechToText",
  noteRecording: "speechToText",
  softwareUpdates: "system",
  privacy: "privacyData",
  permissions: "privacyData",
  developer: "system",
};

export const LEGACY_SUB_TAB: Record<string, string> = {
  transcription: "dictation",
  uploadTranscription: "upload",
  noteRecording: "noteRecording",
  dictationAgent: "dictationAgent",
  dictationCleanup: "dictationCleanup",
  meetings: "noteFormatting",
  noteFormatting: "noteFormatting",
  intelligence: "dictationCleanup",
  agentMode: "chatIntelligence",
  agentConfig: "chatIntelligence",
  aiModels: "dictationCleanup",
  prompts: "dictationCleanup",
};

// Prompt Engine has no accounts, workspaces or billing, so every page is always shown.
export const SETTINGS_NAV: SettingsNavEntry[] = [
  { id: "general", group: "account" },
  { id: "toneStyle", group: "account" },
  { id: "hotkeys", group: "account" },
  { id: "promptEngine", group: "account" }, // PE-SEAM UI3
  { id: "speechToText", group: "aiModels" },
  { id: "llms", group: "aiModels" },
  { id: "privacyData", group: "system" },
  { id: "system", group: "system" },
];

export function resolveSettingsSection(requested: string | undefined): SettingsSectionType {
  const section = (requested && SECTION_ALIASES[requested]) ?? requested;
  return SETTINGS_NAV.some((entry) => entry.id === section)
    ? (section as SettingsSectionType)
    : "general";
}

export type WorkspacePlanSection = `plansBilling:workspace:${string}`;

// plansBillingTarget is untyped JS (shared with main); this gives openSettingsSection its literal.
export function workspacePlanSection(workspaceId: string): WorkspacePlanSection {
  return plansBillingTarget(workspaceId) as WorkspacePlanSection;
}
