// Onboarding step content for camera permission (UI-05). The host passes the OS status
// (systemPreferences.getMediaAccessStatus) and does the asking; skipping is an equal choice.
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Lock, Video } from "../../components/icons";
import { useSettings } from "./useSettings";

export type CameraPermission = "not-determined" | "granted" | "denied" | "restricted" | "unknown";

export function CameraStep({
  status,
  onAllow,
  onSkip,
  onOpenSystemSettings,
}: {
  status: CameraPermission;
  onAllow: () => void;
  onSkip: () => void;
  onOpenSystemSettings: () => void;
}) {
  const { t } = useTranslation();
  const blocked = status === "denied" || status === "restricted";
  return (
    <div className="pe-root mx-auto flex max-w-sm flex-col gap-4 text-start">
      <span className="flex size-10 items-center justify-center rounded-xl bg-surface-tertiary text-primary">
        <Video className="size-5" aria-hidden />
      </span>
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-primary">{t("promptEngine.onboarding.title")}</h2>
        <p className="text-sm text-secondary">{t("promptEngine.onboarding.body")}</p>
        <p className="flex items-center gap-2 text-xs text-secondary">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          {t("promptEngine.settings.privacy")}
        </p>
      </div>
      {blocked && (
        <p className="text-sm text-secondary" role="status">
          {t("promptEngine.onboarding.blocked")}
        </p>
      )}
      <div className="flex flex-col gap-2">
        {blocked ? (
          <Button onClick={onOpenSystemSettings}>
            {t("promptEngine.onboarding.openSettings")}
          </Button>
        ) : (
          <Button onClick={onAllow}>
            {status === "granted"
              ? t("promptEngine.onboarding.continue")
              : t("promptEngine.onboarding.allow")}
          </Button>
        )}
        <Button variant="outline" onClick={onSkip}>
          {t("promptEngine.onboarding.skip")}
        </Button>
      </div>
    </div>
  );
}

/** The mounted onboarding step: asks the OS, records that it asked, or turns the camera off. */
export function CameraOnboardingStep({ onDone }: { onDone: () => void }) {
  const update = useSettings((s) => s.update);
  const [status, setStatus] = useState<CameraPermission>("unknown");
  useEffect(() => {
    let live = true;
    window.electronAPI
      ?.checkCameraAccess?.()
      .then((r) => live && setStatus((r?.status as CameraPermission) ?? "unknown"))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <CameraStep
      status={status}
      onAllow={async () => {
        const granted = await window.electronAPI?.peRequestCameraAccess?.().catch(() => false);
        update({ cameraEnabled: true, cameraAsked: true });
        if (granted === false) return setStatus("denied");
        onDone();
      }}
      onSkip={() => {
        update({ cameraEnabled: false });
        onDone();
      }}
      onOpenSystemSettings={() => void window.electronAPI?.openCameraSettings?.()}
    />
  );
}
