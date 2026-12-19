/**
 * ============================================================
 * [Figma Mapping] App / Storage Full Notice (banner)
 * ============================================================
 *
 * EN: Shown when the browser refuses to save because storage is full. Saving then
 *     fails for EVERY feature (calendar, memo, settings …), which looks like random
 *     errors. The banner says what happened, which feature takes the most space
 *     (usually Diary drawings / photos) and where to free or back up data.
 * KO: 브라우저 저장 공간이 가득 차서 저장이 거부될 때 뜨는 안내 띠.
 *     이 상태에서는 캘린더·메모·설정 등 모든 기능의 저장이 실패해 "이유 모를 에러"처럼 보인다.
 *     무슨 일인지, 어떤 기능이 공간을 가장 많이 쓰는지(대개 Diary 그림·사진), 어디서 비우거나
 *     백업하는지를 알려 준다.
 *
 * Event / 신호: glassday-storage-full (useLocalStorage 가 저장 실패 때 보낸다)
 * Mounted by / 위치: src/App.tsx (설정 창 옆)
 * Style / 스타일: src/styles/app/settings-dialog.css 의 "Storage full notice" 섹션
 * Figma 구조: Banner > Message + Top Usage Rows + Actions (Open Backup / Close)
 * Variants: Hidden / Visible
 * ============================================================
 */
import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

import {
  GLASSDAY_STORAGE_FULL_EVENT,
  GLASSDAY_STORAGE_LIMIT_CHARS,
  getStorageUsage,
  type StorageUsage,
} from "../../lib/glassdayStorage";

/** 폴더 이름 → 사람이 읽는 이름 */
export const STORAGE_GROUP_LABELS: Record<string, string> = {
  diary: "Diary (drawings, photos)",
  memo: "Memo",
  career: "Career",
  calendar: "Calendar",
  money: "Money",
  journal: "Journal",
  study: "Study",
  habits: "Habits",
  workspace: "Workspaces",
  dashboard: "Dashboard layout",
  other: "Other",
};

export const formatChars = (chars: number) =>
  chars >= 1_000_000
    ? `${(chars / 1_000_000).toFixed(1)} M`
    : `${Math.max(1, Math.round(chars / 1000))} K`;

type StorageFullNoticeProps = {
  /** "Open Backup" 버튼 — 설정 창을 연다. */
  onOpenSettings: () => void;
};

export const StorageFullNotice = ({ onOpenSettings }: StorageFullNoticeProps) => {
  const [usage, setUsage] = useState<StorageUsage | null>(null);

  useEffect(() => {
    const handleFull = () => setUsage(getStorageUsage());
    window.addEventListener(GLASSDAY_STORAGE_FULL_EVENT, handleFull);
    return () => window.removeEventListener(GLASSDAY_STORAGE_FULL_EVENT, handleFull);
  }, []);

  if (!usage) return null;

  const top = usage.groups.slice(0, 3);

  return (
    <div className="storage-full-notice" role="alert">
      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
      <div className="storage-full-notice-body">
        <strong>Storage is full — recent changes may not be saved.</strong>
        <span>
          {formatChars(usage.totalChars)} of about {formatChars(GLASSDAY_STORAGE_LIMIT_CHARS)} used.{" "}
          {top.map((item) => `${STORAGE_GROUP_LABELS[item.group] ?? item.group} ${formatChars(item.chars)}`).join(" · ")}
        </span>
        <span>Export a backup, then delete old Diary pages or large photos.</span>
      </div>
      <button
        type="button"
        className="storage-full-notice-action"
        onClick={() => {
          onOpenSettings();
          setUsage(null);
        }}
      >
        Open Backup
      </button>
      <button
        type="button"
        className="storage-full-notice-close"
        aria-label="Close notice"
        onClick={() => setUsage(null)}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
