/**
 * ============================================================
 * [Status UI] Global Sync Indicator
 * ============================================================
 *
 * Role:
 * - Gives one quiet app-level signal for local/cloud save state.
 *
 * Connections:
 * - Host: src/components/settings/SettingsModal.tsx (Account & Sync 탭의 "Sync" 카드)
 * - Data: src/context/CloudSyncContext.tsx
 * - Style: src/styles/app/command-palette.css (.global-sync-indicator)
 *
 * UX:
 * - 예전엔 App.tsx 에서 화면 오른쪽 아래에 position: fixed 로 떠 있었다.
 *   자동 숨김을 넣어도 "Syncing" 동안은 계속 보여서, 휴대폰 다이어리 붓 설정창처럼
 *   아래쪽 버튼을 가렸다 ("Synced 어쩌고 그냥 Settings 로 옮겨" 피드백).
 * - 이제 Settings → Account & Sync 탭 안에 일반 칩으로만 보인다. 떠 있지 않으니
 *   자동 숨김(타이머)도 없앴다. 상태 문구·아이콘(Local/Syncing/Sync failed/Saved/Ready)은 그대로다.
 * ============================================================
 */

import { Cloud, CloudOff, Loader2, WifiOff } from "lucide-react";

import { useCloudSync } from "../../context/CloudSyncContext";
import { cn } from "../../lib/utils";

const toIndicatorCopy = ({
  isConfigured,
  hasUser,
  status,
}: {
  isConfigured: boolean;
  hasUser: boolean;
  status: string;
}) => {
  if (!isConfigured || !hasUser) {
    return {
      label: "Local",
      title: "Local mode. Your data is saved on this device.",
      tone: "local",
      icon: CloudOff,
    };
  }

  if (status === "syncing" || status === "authenticating") {
    return {
      label: "Syncing",
      title: "Syncing your Glassday data.",
      tone: "syncing",
      icon: Loader2,
    };
  }

  if (status === "error") {
    return {
      label: "Sync failed",
      title: "Cloud sync failed. Local data is still kept on this device.",
      tone: "error",
      icon: WifiOff,
    };
  }

  return {
    label: status === "synced" ? "Saved" : "Ready",
    title: "Cloud sync is ready. Local edits save immediately.",
    tone: "synced",
    icon: Cloud,
  };
};

export const GlobalSyncIndicator = () => {
  const { isConfigured, user, syncStatus, syncMessage, lastSyncedAt } =
    useCloudSync();
  const copy = toIndicatorCopy({
    isConfigured,
    hasUser: Boolean(user),
    status: syncStatus,
  });
  const Icon = copy.icon;
  const title = [
    copy.title,
    syncMessage,
    lastSyncedAt
      ? `Last sync: ${new Date(lastSyncedAt).toLocaleString()}`
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={cn(
        "global-sync-indicator",
        `is-${copy.tone}`
      )}
      title={title}
      aria-live="polite"
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{copy.label}</span>
    </div>
  );
};
