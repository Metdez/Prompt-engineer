import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useHotkeyRegistration } from "../../hooks/useHotkeyRegistration";
import { useSettingsStore } from "../../stores/settingsStore";
import { validateHotkeyForSlot } from "../../utils/hotkeyValidation";
import { formatHotkeyListLabel, parseHotkeyList } from "../../utils/hotkeys";
import logger from "../../utils/logger";
import { BIDI_VALUE_TOKEN, BidiInterpolatedText } from "../ui/BidiInterpolatedText";
import { HotkeyInput } from "../ui/HotkeyInput";
import { SettingsPanel, SettingsPanelRow, SectionHeader } from "../ui/SettingsSection";
import { KeepAlive } from "./KeepAlive";

interface Props {
  active: boolean;
  linuxPttAvailable: boolean;
  showAlertDialog: (options: { title: string; description?: string }) => void;
  onOpenTransforms?: () => void;
}

// Mirrors modeOf in src/helpers/hotkeyManager.js (main is CommonJS and cannot be
// imported here): a key with no regular key in it is held, anything else toggles.
const HOLD_PART =
  /^(Right)?(Control|Ctrl|Alt|Option|Shift|Command|Cmd|Super|Meta|Win)$|^(GLOBE|Fn|MouseButton[45])$/i;
const isHoldKey = (hotkey: string) => hotkey.split("+").every((part) => HOLD_PART.test(part));

const HOLD_TITLE = "onboarding.activation.holdDescription";
const TOGGLE_TITLE = "onboarding.activation.tapDescription";

// Prompt Engine: the one dictation slot stores "<hold>,<toggle>"; each field edits one.
function HotkeysControls({ active, showAlertDialog }: Props) {
  const { t } = useTranslation();
  const dictationKey = useSettingsStore((settings) => settings.dictationKey);
  const setDictationKey = useSettingsStore((settings) => settings.setDictationKey);
  const { registerHotkey, isRegistering } = useHotkeyRegistration({
    onSuccess: setDictationKey,
    showSuccessToast: false,
    showErrorToast: true,
    showAlert: showAlertDialog,
  });
  const [effectiveDefaultHotkey, setEffectiveDefaultHotkey] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let current = true;
    const loadEffectiveDefaultHotkey = async () => {
      try {
        const key = await window.electronAPI?.getEffectiveDefaultHotkey?.();
        if (current && key) setEffectiveDefaultHotkey(key);
      } catch (error) {
        if (current) logger.error("Failed to get effective default hotkey", error, "settings");
      }
    };
    void loadEffectiveDefaultHotkey();
    return () => {
      current = false;
    };
  }, [active]);

  if (!active) return null;

  const keys = parseHotkeyList(dictationKey);
  const hold = keys.find(isHoldKey) ?? "";
  const toggle = keys.find((key) => !isHoldKey(key)) ?? "";
  // Hold first: main checks the first key for hold support.
  const save = (nextHold: string, nextToggle: string) =>
    registerHotkey([nextHold, nextToggle].filter(Boolean).join(","));

  const fields = [
    {
      title: HOLD_TITLE,
      value: hold,
      onChange: (key: string) => save(key, toggle),
      onClear: toggle ? () => save("", toggle) : undefined,
      validate: (key: string) =>
        isHoldKey(key)
          ? validateHotkeyForSlot(key, { [TOGGLE_TITLE]: toggle }, t)
          : t("hotkey.errors.holdFieldNeedsHoldKey"),
    },
    {
      title: TOGGLE_TITLE,
      value: toggle,
      onChange: (key: string) => save(hold, key),
      onClear: hold ? () => save(hold, "") : undefined,
      validate: (key: string) =>
        isHoldKey(key)
          ? t("hotkey.errors.toggleFieldNeedsRegularKey")
          : validateHotkeyForSlot(key, { [HOLD_TITLE]: hold }, t),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <SectionHeader
          title={t("settingsPage.general.hotkey.title")}
          description={t("settingsPage.general.hotkey.description")}
        />
        <SettingsPanel>
          {fields.map((field) => (
            <SettingsPanelRow key={field.title}>
              <span className="mb-2 block text-xs text-secondary/80">{t(field.title)}</span>
              <HotkeyInput
                value={field.value}
                onChange={field.onChange}
                onClear={field.onClear}
                validate={field.validate}
                disabled={isRegistering}
              />
            </SettingsPanelRow>
          ))}
          {effectiveDefaultHotkey && dictationKey && dictationKey !== effectiveDefaultHotkey && (
            <SettingsPanelRow className="flex justify-end">
              <button
                type="button"
                onClick={() => registerHotkey(effectiveDefaultHotkey)}
                disabled={isRegistering}
                className="text-xs text-secondary/70 hover:text-primary transition-colors disabled:opacity-50"
              >
                <BidiInterpolatedText
                  text={t("settingsPage.general.hotkey.resetToDefault", {
                    hotkey: BIDI_VALUE_TOKEN,
                  })}
                  value={formatHotkeyListLabel(effectiveDefaultHotkey)}
                />
              </button>
            </SettingsPanelRow>
          )}
        </SettingsPanel>
      </div>
    </div>
  );
}

export default function HotkeysSection(props: Props) {
  return (
    <KeepAlive active={props.active}>
      <HotkeysControls {...props} />
    </KeepAlive>
  );
}
