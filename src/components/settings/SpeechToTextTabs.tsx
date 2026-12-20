import { useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { useTranslation } from "react-i18next";
import { Mic } from "../icons";
import { ProviderTabs } from "../ui/ProviderTabs";
import { SectionHeader } from "../ui/SettingsSection";
import type { SettingsNavigationStore, SpeechTab } from "../../stores/settingsNavigationStore";
import { TabPanel } from "../ui/TabPanel";
import { LocalOffInstalledModels } from "./LocalOffInstalledModels";

export default function SpeechToTextTabs({
  navigation,
  dictation,
}: {
  navigation: SettingsNavigationStore;
  dictation: ReactNode;
}) {
  const { t } = useTranslation();
  const tab = useStore(navigation, (state) => state.speechTab ?? "dictation");
  const setTab = useStore(navigation, (state) => state.selectSpeechTab);
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<SpeechTab>>(() => new Set([tab]));
  if (!visitedTabs.has(tab)) setVisitedTabs(new Set(visitedTabs).add(tab));

  // A new list would make ProviderTabs re-measure its indicator on every render.
  const subTabs = useMemo(
    () => [{ id: "dictation", name: t("settingsPage.speechToText.tabs.dictation") }],
    [t]
  );

  return (
    <div className="space-y-4">
      <SectionHeader
        title={t("settingsPage.speechToText.title")}
        description={t("settingsPage.speechToText.description")}
      />
      <ProviderTabs
        providers={subTabs}
        selectedId={tab}
        onSelect={setTab}
        renderIcon={() => <Mic className="w-3.5 h-3.5" />}
      />
      {(tab === "dictation" || visitedTabs.has("dictation")) && (
        <TabPanel active={tab === "dictation"}>{dictation}</TabPanel>
      )}
      <LocalOffInstalledModels scope="transcription" />
    </div>
  );
}
