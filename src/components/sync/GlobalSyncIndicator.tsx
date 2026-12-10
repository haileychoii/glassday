/**
 * ============================================================
 * [Status UI] Global Sync Indicator
 * ============================================================
 *
 * Role:
 * - Gives one quiet app-level signal for local/cloud save state.
 *
 * Connections:
 * - Host: src/App.tsx
 * - Data: src/context/CloudSyncContext.tsx
 * - Style: src/styles/app/command-palette.css
 *
 * UX:
 * - Avoids adding save labels inside every widget.
 * - Auto-hide: 화면 오른쪽 아래에 position: fixed로 떠 있어서(app/command-palette.css),
 *   항상 보이면 Today Focus의 Career D-day 배지나 Calendar 카드처럼
 *   그 자리에 있는 내용을 계속 가렸다. 그래서
 *     · "Saved" / "Ready" / "Local" 같은 정상 상태 → 상태가 바뀐 직후
 *       AUTO_HIDE_DELAY_MS 동안만 보이고 사라진다.
 *     · "Syncing" / "Sync failed" → 사용자가 알아야 하므로 계속 보인다.
 *   숨겨진 동안에도 마우스를 오른쪽 아래 구석에 올리면(데스크톱) 다시 보인다
 *   (command.css의 .global-sync-indicator.is-hidden:hover 규칙).
 * - Korean: 저장 상태는 화면 곳곳에 흩뿌리지 않고 작은 전역 표시 하나로만 보여줍니다.
 * ============================================================
 */

import { useEffect, useState } from "react";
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

/** 정상 상태 표시가 화면에 머무는 시간(ms). 이후 .is-hidden 클래스로 사라진다. */
const AUTO_HIDE_DELAY_MS = 2400;

/** 계속 보여야 하는 상태. 여기에 없는 tone(synced, local)은 자동으로 숨긴다. */
const PERSISTENT_TONES = new Set(["syncing", "error"]);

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

  /* 자동 숨김 상태 계산
     - displayKey: 지금 보여 줄 상태의 "서명". tone/label/lastSyncedAt 중 하나라도
       바뀌면 새 서명이 된다(예: Syncing → Saved, 또는 새로 저장되어 시각이 바뀜).
     - hiddenKey : 타이머가 "이 서명은 충분히 보여 줬다"고 기록한 값.
     - isHidden  : 두 값이 같고, 계속 보여야 하는 상태(PERSISTENT_TONES)가 아닐 때 true.
     상태가 바뀌면 displayKey가 달라져 자동으로 다시 보이고,
     AUTO_HIDE_DELAY_MS 뒤 타이머가 hiddenKey를 갱신해 숨긴다.
     (effect 안에서 setState를 바로 부르지 않고 타이머 콜백에서만 부른다.) */
  const displayKey = `${copy.tone}|${copy.label}|${lastSyncedAt ?? ""}`;
  const [hiddenKey, setHiddenKey] = useState<string | null>(null);
  const isHidden =
    hiddenKey === displayKey && !PERSISTENT_TONES.has(copy.tone);

  useEffect(() => {
    if (PERSISTENT_TONES.has(copy.tone)) return;

    const timer = window.setTimeout(
      () => setHiddenKey(displayKey),
      AUTO_HIDE_DELAY_MS
    );
    return () => window.clearTimeout(timer);
  }, [copy.tone, displayKey]);

  return (
    <div
      className={cn(
        "global-sync-indicator",
        `is-${copy.tone}`,
        isHidden && "is-hidden"
      )}
      title={title}
      aria-live="polite"
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{copy.label}</span>
    </div>
  );
};
