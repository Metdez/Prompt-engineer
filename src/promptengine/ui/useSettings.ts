// K5 data at rest: PESettings in "pe.settings.v1" and the taught gesture library in "pe.gestures.v1".
// Anything unreadable, from another version or of the wrong type falls back to a safe default.
import { create } from "zustand";
import {
  DEFAULT_GESTURE_MAP,
  type GestureTemplate,
  type ModeId,
  type PESettings,
  type OwnModeId,
  type SkillId,
} from "../contracts.ts";
import { parseGestureLibrary } from "../gestures/library.ts";

export const SETTINGS_KEY = "pe.settings.v1";
export const LIBRARY_KEY = "pe.gestures.v1";

export const DEFAULT_SETTINGS: PESettings = {
  version: 1,
  enabled: true,
  sensitivity: 0.6,
  cameraEnabled: true,
  llmRewrite: true,
  snippets: {},
  gestureMap: { ...DEFAULT_GESTURE_MAP },
  disabled: [],
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const strings = (v: unknown): Record<string, string> | null =>
  isObj(v)
    ? Object.fromEntries(
        Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string")
      )
    : null;
/** Only named `<prefix>` entries (own skills or own modes); null when there are none. */
const own = <K extends string>(v: unknown, prefix: string): Record<K, string> | null => {
  const kept = Object.entries(strings(v) ?? {}).filter(([id, name]) => id.startsWith(prefix) && name.trim());
  return kept.length ? (Object.fromEntries(kept) as Record<K, string>) : null;
};
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

export function readSettings(raw: string | null): PESettings {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "");
  } catch {
    v = null;
  }
  const d = DEFAULT_SETTINGS;
  if (!isObj(v) || v.version !== 1) return { ...d, gestureMap: { ...d.gestureMap } };
  const s = v.sensitivity;
  return {
    version: 1,
    enabled: bool(v.enabled, d.enabled),
    sensitivity:
      typeof s === "number" && Number.isFinite(s) ? Math.min(1, Math.max(0, s)) : d.sensitivity,
    cameraEnabled: bool(v.cameraEnabled, d.cameraEnabled),
    ...(typeof v.camDeviceId === "string" ? { camDeviceId: v.camDeviceId } : {}),
    ...(v.cameraAsked === true ? { cameraAsked: true } : {}),
    llmRewrite: bool(v.llmRewrite, d.llmRewrite),
    ...(v.cues === true ? { cues: true } : {}),
    ...(own(v.skills, "skill:") ? { skills: own<SkillId>(v.skills, "skill:")! } : {}),
    ...(own(v.modes, "mode:") ? { modes: own<OwnModeId>(v.modes, "mode:")! } : {}),
    snippets: strings(v.snippets) ?? {},
    gestureMap: strings(v.gestureMap) ?? { ...d.gestureMap },
    disabled: Array.isArray(v.disabled)
      ? v.disabled.filter((x): x is ModeId => typeof x === "string")
      : [],
  };
}

export function readLibrary(raw: string | null): GestureTemplate[] {
  if (!raw) return [];
  const parsed = parseGestureLibrary(raw);
  return parsed.ok ? parsed.library.templates : [];
}

/** The camera may open only when it is switched on AND the OS permission has been asked (onboarding or the Settings switch). */
export const cameraMayOpen = (s: Partial<PESettings> | null) =>
  s?.cameraEnabled !== false && s?.cameraAsked === true;

const read = (key: string) => {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: the in-memory value still applies for this session
  }
};

interface SettingsState {
  settings: PESettings;
  library: GestureTemplate[];
  update: (patch: Partial<Omit<PESettings, "version">>) => void;
  /** Adds templates; one with an id already saved replaces it in place. */
  saveTemplates: (templates: GestureTemplate[]) => void;
}

export const useSettings = create<SettingsState>((set, get) => ({
  settings: readSettings(read(SETTINGS_KEY)),
  library: readLibrary(read(LIBRARY_KEY)),
  update: (patch) => {
    const settings = { ...get().settings, ...patch, version: 1 as const };
    write(SETTINGS_KEY, settings);
    set({ settings });
  },
  saveTemplates: (templates) => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    const old = get().library;
    const library = [
      ...old.map((t) => byId.get(t.id) ?? t),
      ...templates.filter((t) => !old.some((o) => o.id === t.id)),
    ];
    write(LIBRARY_KEY, { version: 1, templates: library });
    set({ library });
  },
}));

// The Settings window can add a skill or change settings while the dictation panel stays open: keep each window's copy current.
globalThis.window?.addEventListener?.("storage", (e: StorageEvent) => {
  if (e.key === SETTINGS_KEY) useSettings.setState({ settings: readSettings(e.newValue) });
});
