// History additions (UI-06): the mode tag for a row and "Copy original" for the spoken words.
// The overlay window cannot take focus, so this is the keyboard path to the original text.
import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Copy } from "../../components/icons";
import { useCopyFeedback } from "../../hooks/useCopyFeedback";
import type { PromptResult } from "../contracts.ts";
import { ModeChip } from "./modes";
import { firedId } from "./overlay";

export function HistoryModeRow({ result }: { result: PromptResult }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopyFeedback(result.rawTranscript);
  const id = firedId(result);
  return (
    <div className="pe-root flex flex-wrap items-center gap-2">
      {id && <ModeChip id={id} />}
      <span className="text-[11px] text-tertiary">{t(`promptEngine.via.${result.via}`)}</span>
      {result.rawTranscript !== result.text && (
        <Button variant="ghost" size="sm" onClick={() => void copy()}>
          <Copy aria-hidden />
          {copied ? t("promptEngine.copied") : t("promptEngine.copyOriginal")}
        </Button>
      )}
    </div>
  );
}
