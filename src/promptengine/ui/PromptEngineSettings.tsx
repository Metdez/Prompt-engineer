// Settings > Prompt Engine: master switches, privacy status, one sensitivity slider,
// the six modes plus any the user added, with per-mode snippet editing, and the entry to "Teach a gesture".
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
import { Input } from "../../components/ui/input";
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
import { addMode, SNIPPET_DEFAULTS, setSnippet, snippetFor, resetSnippet } from "../prompt/snippets.ts";
import { isNegative } from "../gestures/knn.ts";
import { ModeChip, modeStyle, ModeIcon, useModeLabel } from "./modes";
import { cameraMayOpen, useSettings } from "./useSettings";
import { EditGestureDialog, TeachGestureDialog } from "./TeachGesture";
import { ModeHandSigns } from "./GesturePicture";
import { gestureTeacher } from "../signals/capture/teacher.ts";

export const sensitivityZone = (v: number) => (v < 0.34 ? "fewer" : v < 0.67 ? "balanced" : "more");

/** Edits a mode's or snippet's text; with id null it creates a new mode of the user's own. No length limit. */
export function SnippetEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const label = useModeLabel()(id ?? "");
  const settings = useSettings((s) => s.settings);
  const overrides = settings.snippets;
  const update = useSettings((s) => s.update);
  const [name, setName] = useState("");
  const [text, setText] = useState(() => (id && snippetFor(id, overrides)) || "");
  const preset = id !== null && Object.hasOwn(SNIPPET_DEFAULTS, id);
  const isDefault = preset && text.trim() === SNIPPET_DEFAULTS[id!].text;
  // A mode or skill of the user's own has no default to fall back to, so it can't be saved blank.
  const canSave = preset || (!!text.trim() && (id !== null || !!name.trim()));
  const title = id ? t("promptEngine.editor.title", { mode: label }) : t("promptEngine.editor.newTitle");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="pe-root max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {id ? <ModeChip id={id} /> : title}
            {id && <span className="sr-only">{title}</span>}
          </DialogTitle>
          <DialogDescription>
            {t(id ? "promptEngine.editor.help" : "promptEngine.editor.newHelp")}
          </DialogDescription>
        </DialogHeader>
        {id && <ModeHandSigns id={id} />}
        {!id && (
          <label className="block space-y-1 text-xs font-medium text-primary">
            <span>{t("promptEngine.teach.name")}</span>
            <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <Textarea
          aria-label={title}
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="text-sm leading-relaxed"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-tertiary" aria-live="polite">
            {t("promptEngine.editor.count", { chars: text.length })}
          </span>
          {preset && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isDefault}
              onClick={() => setText(SNIPPET_DEFAULTS[id!].text)}
            >
              <RotateCcw aria-hidden />
              {t("promptEngine.editor.reset")}
            </Button>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("promptEngine.cancel")}
          </Button>
          <Button
            disabled={!canSave}
            onClick={() => {
              if (id === null) {
                const made = addMode(settings, name, text);
                update({ modes: made.modes, snippets: made.snippets });
              } else {
                update({
                  snippets: isDefault ? resetSnippet(overrides, id) : setSnippet(overrides, id, text),
                });
              }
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
  // A mode or snippet id, "" for a new mode, or null when no editor is open.
  const [editing, setEditing] = useState<string | null>(null);
  const [teaching, setTeaching] = useState(false);
  const [editingGesture, setEditingGesture] = useState<string | null>(null);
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
              label={t("promptEngine.settings.cues")}
              description={t("promptEngine.settings.cuesDescription")}
            >
              <Toggle
                checked={settings.cues === true}
                onChange={(cues) => update({ cues })}
                ariaLabel={t("promptEngine.settings.cues")}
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
          {[...MODES.map((m) => m.id), ...Object.keys(settings.modes ?? {})].map((id) => {
            const on = !settings.disabled.includes(id);
            // A mode of the user's own has no default, so its text is never shown as "Edited".
            const edited = Object.hasOwn(SNIPPET_DEFAULTS, id) && Object.hasOwn(settings.snippets, id);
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
                      {/* Clicking the name opens the same editor as Edit, with the mode's hand signs. */}
                      <button
                        type="button"
                        className="rounded text-left hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/60"
                        onClick={() => setEditing(id)}
                      >
                        {label(id)}
                      </button>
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
          <SettingsPanelRow>
            <Button variant="outline" size="sm" onClick={() => setEditing("")}>
              {t("promptEngine.settings.addMode")}
            </Button>
          </SettingsPanelRow>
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
              <div className="flex items-center gap-3 text-xs" data-gesture={g.id}>
                <span className="min-w-0 flex-1 truncate font-medium text-primary">{g.label}</span>
                {settings.gestureMap[g.id] && <ModeChip id={settings.gestureMap[g.id]} />}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingGesture(g.id)}
                  aria-label={t("promptEngine.teach.editGesture", { name: g.label })}
                >
                  {t("promptEngine.settings.edit")}
                </Button>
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

      {editing !== null && (
        <SnippetEditor id={editing || null} onClose={() => setEditing(null)} />
      )}
      {editingGesture && taught.some((g) => g.id === editingGesture) && (
        <EditGestureDialog
          gesture={taught.find((g) => g.id === editingGesture)!}
          onClose={() => setEditingGesture(null)}
        />
      )}
      {teaching && teacher && (
        <TeachGestureDialog teacher={teacher} onClose={() => setTeaching(false)} />
      )}
    </div>
  );
}
