// Settings > Prompt Engine: master switches, privacy status, one sensitivity slider,
// the six modes with per-mode snippet editing, and the entry to "Teach a gesture".
import React, { useState } from "react";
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
import { Textarea } from "../../components/ui/textarea";
import { Toggle } from "../../components/ui/toggle";
import {
  SettingsPanel,
  SettingsPanelRow,
  SettingsRow,
  SectionHeader,
} from "../../components/ui/SettingsSection";
import { Lock, RotateCcw } from "../../components/icons";
import { MODES, type GestureTeacher, type PESettings } from "../contracts.ts";
import { SNIPPET_DEFAULTS, setSnippet, snippetFor, resetSnippet } from "../prompt/snippets.ts";
import { PASTE_TARGET_CHARS } from "../prompt/normalize.ts";
import { isNegative } from "../gestures/knn.ts";
import { ModeChip, modeStyle, ModeIcon, useModeLabel } from "./modes";
import { cameraMayOpen, useSettings } from "./useSettings";
import { TeachGestureDialog } from "./TeachGesture";
import { gestureTeacher } from "../signals/capture/teacher.ts";

export const sensitivityZone = (v: number) => (v < 0.34 ? "fewer" : v < 0.67 ? "balanced" : "more");

export function SnippetEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation();
  const label = useModeLabel()(id);
  const overrides = useSettings((s) => s.settings.snippets);
  const update = useSettings((s) => s.update);
  const [text, setText] = useState(() => snippetFor(id, overrides) ?? "");
  const isDefault = text.trim() === (SNIPPET_DEFAULTS[id]?.text ?? "");
  const over = text.length > PASTE_TARGET_CHARS;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="pe-root max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ModeChip id={id} />
            <span className="sr-only">{t("promptEngine.editor.title", { mode: label })}</span>
          </DialogTitle>
          <DialogDescription>{t("promptEngine.editor.help")}</DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label={t("promptEngine.editor.title", { mode: label })}
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="text-sm leading-relaxed"
        />
        <div className="flex items-center justify-between gap-3">
          <span
            className={`text-xs tabular-nums ${over ? "text-amber" : "text-tertiary"}`}
            aria-live="polite"
          >
            {t("promptEngine.editor.count", { chars: text.length, max: PASTE_TARGET_CHARS })}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={isDefault}
            onClick={() => setText(SNIPPET_DEFAULTS[id]?.text ?? "")}
          >
            <RotateCcw aria-hidden />
            {t("promptEngine.editor.reset")}
          </Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("promptEngine.cancel")}
          </Button>
          <Button
            onClick={() => {
              update({
                snippets: isDefault ? resetSnippet(overrides, id) : setSnippet(overrides, id, text),
              });
              onClose();
            }}
          >
            {t("promptEngine.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Turning the camera on asks the OS first (macOS shows its prompt once); the camera never opens before that. */
export async function switchCamera(on: boolean, update: (patch: Partial<PESettings>) => void) {
  if (on) await window.electronAPI?.peRequestCameraAccess?.().catch(() => false);
  update(on ? { cameraEnabled: true, cameraAsked: true } : { cameraEnabled: false });
}

export function PromptEngineSettings({
  teacher = gestureTeacher,
}: {
  teacher?: GestureTeacher | null;
}) {
  const { t } = useTranslation();
  const label = useModeLabel();
  const settings = useSettings((s) => s.settings);
  const library = useSettings((s) => s.library);
  const update = useSettings((s) => s.update);
  const [editing, setEditing] = useState<string | null>(null);
  const [teaching, setTeaching] = useState(false);
  const zone = sensitivityZone(settings.sensitivity);
  const taught = library.filter((g) => !isNegative(g.id));
  const camera = cameraMayOpen(settings);

  return (
    <div className="pe-root space-y-6">
      <section className="space-y-3">
        <SectionHeader
          title={t("promptEngine.settings.title")}
          description={t("promptEngine.settings.description")}
        />
        <SettingsPanel>
          <SettingsPanelRow>
            <SettingsRow label={t("promptEngine.settings.enabled")}>
              <Toggle
                checked={settings.enabled}
                onChange={(enabled) => update({ enabled })}
                ariaLabel={t("promptEngine.settings.enabled")}
              />
            </SettingsRow>
          </SettingsPanelRow>
          <SettingsPanelRow>
            <SettingsRow
              label={t("promptEngine.settings.camera")}
              description={t("promptEngine.settings.cameraDescription")}
            >
              <Toggle
                checked={camera}
                onChange={(on) => void switchCamera(on, update)}
                ariaLabel={t("promptEngine.settings.camera")}
              />
            </SettingsRow>
          </SettingsPanelRow>
          <SettingsPanelRow>
            <SettingsRow
              label={t("promptEngine.settings.rewrite")}
              description={t("promptEngine.settings.rewriteDescription")}
            >
              <Toggle
                checked={settings.llmRewrite}
                onChange={(llmRewrite) => update({ llmRewrite })}
                ariaLabel={t("promptEngine.settings.rewrite")}
              />
            </SettingsRow>
          </SettingsPanelRow>
          <SettingsPanelRow>
            <p className="flex items-center gap-2 text-xs text-secondary" data-testid="pe-privacy">
              <Lock className="size-3.5 shrink-0" aria-hidden />
              {t("promptEngine.settings.privacy")}
            </p>
          </SettingsPanelRow>
        </SettingsPanel>
      </section>

      <section className="space-y-3">
        <SectionHeader title={t("promptEngine.sensitivity.title")} />
        <SettingsPanel>
          <SettingsPanelRow className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="pe-sensitivity" className="font-medium text-primary">
                {t("promptEngine.sensitivity.title")}
              </label>
              <span className="text-secondary">{t(`promptEngine.sensitivity.zone.${zone}`)}</span>
            </div>
            <input
              id="pe-sensitivity"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sensitivity}
              aria-valuetext={t(`promptEngine.sensitivity.zone.${zone}`)}
              onChange={(e) => update({ sensitivity: Number(e.target.value) })}
              className="w-full accent-accent-solid focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 rounded"
            />
            <div className="flex justify-between text-[11px] text-tertiary" aria-hidden>
              <span>{t("promptEngine.sensitivity.fewer")}</span>
              <span>{t("promptEngine.sensitivity.more")}</span>
            </div>
            <p className="text-xs text-secondary" aria-live="polite">
              {t(`promptEngine.sensitivity.hint.${zone}`)}
            </p>
          </SettingsPanelRow>
        </SettingsPanel>
      </section>

      <section className="space-y-3">
        <SectionHeader
          title={t("promptEngine.settings.modesTitle")}
          description={t("promptEngine.settings.modesDescription")}
        />
        <SettingsPanel>
          {MODES.map(({ id }) => {
            const on = !settings.disabled.includes(id);
            const edited = Object.hasOwn(settings.snippets, id);
            return (
              <SettingsPanelRow key={id}>
                <div className="flex items-center gap-3" data-mode={id}>
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${modeStyle(id).text} ${modeStyle(id).surface}`}
                  >
                    <ModeIcon id={id} className="size-4" />
                  </span>
                  <div className={`min-w-0 flex-1 ${on ? "" : "opacity-60"}`}>
                    <p className="flex items-center gap-2 text-xs font-medium text-primary">
                      {label(id)}
                      {edited && (
                        <span className="rounded-full bg-surface-tertiary px-1.5 text-[10px] font-medium text-secondary">
                          {t("promptEngine.settings.edited")}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-secondary">
                      {t(`promptEngine.modes.${id}.description`, { defaultValue: "" })}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(id)}
                    aria-label={t("promptEngine.settings.editMode", { mode: label(id) })}
                  >
                    {t("promptEngine.settings.edit")}
                  </Button>
                  <Toggle
                    checked={on}
                    onChange={(next) =>
                      update({
                        disabled: next
                          ? settings.disabled.filter((d) => d !== id)
                          : [...settings.disabled, id],
                      })
                    }
                    ariaLabel={t("promptEngine.settings.toggleMode", { mode: label(id) })}
                  />
                </div>
              </SettingsPanelRow>
            );
          })}
        </SettingsPanel>
      </section>

      <section className="space-y-3">
        <SectionHeader
          title={t("promptEngine.teach.title")}
          description={t("promptEngine.teach.intro")}
        />
        <SettingsPanel>
          {taught.map((g) => (
            <SettingsPanelRow key={g.id}>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-medium text-primary">{g.label}</span>
                {settings.gestureMap[g.id] && <ModeChip id={settings.gestureMap[g.id]} />}
              </div>
            </SettingsPanelRow>
          ))}
          <SettingsPanelRow>
            <Button
              variant="outline"
              size="sm"
              disabled={!teacher || !camera}
              onClick={() => setTeaching(true)}
            >
              {t("promptEngine.teach.open")}
            </Button>
          </SettingsPanelRow>
        </SettingsPanel>
      </section>

      {editing && <SnippetEditor id={editing} onClose={() => setEditing(null)} />}
      {teaching && teacher && (
        <TeachGestureDialog teacher={teacher} onClose={() => setTeaching(false)} />
      )}
    </div>
  );
}
