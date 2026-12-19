/**
 * ============================================================
 * [Persistence Contract] Glassday Snapshot + Storage Events
 * ============================================================
 *
 * 역할:
 * - glassday.* localStorage key를 찾고 versioned snapshot을 생성/복원한다.
 * - 같은 탭에서도 storage 변경을 구독할 수 있도록 Storage API를 patch하고
 *   GLASSDAY_STORAGE_EVENT를 발생시킨다.
 *
 * 연결:
 * - Local state Hook: src/hooks/useLocalStorage.ts
 * - Cloud provider: src/context/CloudSyncContext.tsx
 * - Manual backup/reset: src/utils/backup.ts
 * - Dashboard schema: src/constants/dashboardStorage.ts
 *
 * 중요한 경계:
 * - durable user content와 local UI shell을 분리한다.
 * - 허용 prefix, snapshot version 또는 schema 판단을 바꾸면 로그인 복원,
 *   backup import, 모든 저장형 Widget에 동시에 영향을 준다.
 * ============================================================
 */
import {
  DASHBOARD_TABS_STORAGE_KEY,
  DASHBOARD_STORAGE_SCHEMA_KEY,
  DASHBOARD_STORAGE_SCHEMA_VERSION,
  SHARED_WORKSPACE_TABS_KEY,
} from "../constants/dashboardStorage";

export const GLASSDAY_STORAGE_PREFIX = "glassday.";
export const GLASSDAY_STORAGE_EVENT = "glassday-storage-change";
/** Fired when a write is rejected because browser storage is full. / 저장 공간이 가득 차 저장이 거부될 때. */
export const GLASSDAY_STORAGE_FULL_EVENT = "glassday-storage-full";
/** Browsers give about 5 million characters per site. / 브라우저는 사이트당 대략 500만 글자를 준다. */
export const GLASSDAY_STORAGE_LIMIT_CHARS = 5_000_000;
export const GLASSDAY_STORAGE_SNAPSHOT_VERSION = 3;
export const GLASSDAY_LOCAL_SYNC_UPDATED_AT_KEY =
  "glassday.sync.localUpdatedAt.v1";

/** local backup과 Supabase payload가 공유하는 versioned envelope. */
export type GlassdayStorageSnapshot = {
  app: "Glassday";
  version: number;
  exportedAt: string;
  data: Record<string, string>;
};

export type GlassdayStorageChangeDetail = {
  key?: string;
  type: "set" | "remove" | "bulk";
};

const isBrowser = () => typeof window !== "undefined";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Build an empty per-device layout for a workspace first received from cloud. */
const emptyWorkspaceLayouts = () => ({
  wide: { lg: [], md: [], sm: [] },
  laptop: { lg: [], md: [], sm: [] },
});

/**
 * Cloud stores only tab identity and appearance. Merge that shared metadata
 * onto each device's full tab records so layout coordinates and mobile sizing
 * remain device-local while tab names, widgets, and per-theme icons travel
 * with the user account.
 */
const mergeSharedWorkspaceTabs = (sharedTabsValue: string) => {
  const rawLocalTabs = window.localStorage.getItem(DASHBOARD_TABS_STORAGE_KEY);
  let sharedTabs: unknown;
  let localTabs: unknown;

  try {
    sharedTabs = JSON.parse(sharedTabsValue);
    localTabs = rawLocalTabs ? JSON.parse(rawLocalTabs) : [];
  } catch {
    return;
  }

  if (!Array.isArray(sharedTabs) || !Array.isArray(localTabs)) return;

  const sharedById = new Map(
    sharedTabs
      .filter((tab): tab is Record<string, unknown> =>
        isRecord(tab) && typeof tab.id === "string" && typeof tab.label === "string"
      )
      .map((tab) => [tab.id as string, tab])
  );
  const merged = localTabs.map((tab) => {
    if (!isRecord(tab) || typeof tab.id !== "string") return tab;
    const shared = sharedById.get(tab.id);
    if (!shared) return tab;

    const mergedTab: Record<string, unknown> = {
      ...tab,
      label: shared.label,
      icon: typeof shared.icon === "string" ? shared.icon : "✨",
      widgetIds: Array.isArray(shared.widgetIds)
        ? shared.widgetIds.filter((id): id is string => typeof id === "string")
        : [],
    };

    if (typeof shared.background === "string") mergedTab.background = shared.background;
    if (typeof shared.iconSource === "string") mergedTab.iconSource = shared.iconSource;
    if (isRecord(shared.iconByTheme)) {
      mergedTab.iconByTheme = Object.fromEntries(
        Object.entries(shared.iconByTheme).filter(
          ([theme, icon]) =>
            ["pastel", "glass-light", "milky-frosted", "glass-dark", "aurora", "mac-core", "pixel-desk", "retro"].includes(theme) &&
            typeof icon === "string"
        )
      );
    }

    sharedById.delete(tab.id);
    return mergedTab;
  });

  sharedById.forEach((shared) => {
    merged.push({
      id: shared.id,
      label: shared.label,
      icon: typeof shared.icon === "string" ? shared.icon : "✨",
      background: typeof shared.background === "string" ? shared.background : "",
      iconSource: typeof shared.iconSource === "string" ? shared.iconSource : "",
      iconByTheme: isRecord(shared.iconByTheme) ? shared.iconByTheme : {},
      widgetIds: Array.isArray(shared.widgetIds)
        ? shared.widgetIds.filter((id): id is string => typeof id === "string")
        : [],
      layouts: emptyWorkspaceLayouts(),
      locked: false,
    });
  });

  window.localStorage.setItem(DASHBOARD_TABS_STORAGE_KEY, JSON.stringify(merged));
};

/* Cloud Sync Scope: durable user content.
   Wide/Laptop mode, active tab, Grid layout, theme은 이 브라우저의 view shell이므로
   오래된 cloud snapshot이 로그인 직후 화면을 되돌리지 않도록 제외한다. */
const CLOUD_SYNC_ALLOWED_PREFIXES = [
  "glassday.calendar.",
  "glassday.career.",
  "glassday.custom.web-fonts.",
  "glassday.health",
  "glassday.habits.",
  "glassday.journal.",
  "glassday.diary.pages.",
  "glassday.diary.habits.",
  "glassday.diary.stickers.",
  "glassday.diary.brush.",
  "glassday.memo.default-font.",
  "glassday.memo.notes.",
  "glassday.money",
  "glassday.mood",
  "glassday.quickCapture.",
  "glassday.study.",
  "glassday.today.",
  "glassday.todayFocus.",
  "glassday.ui.font.",
  "glassday.workspace.sharedTabs.",
] as const;

const CLOUD_SYNC_DASHBOARD_STATE_PREFIXES = [
  "glassday.dashboard.activeTab.",
  "glassday.dashboard.layoutMode.",
  "glassday.dashboard.pendingAuthLayoutMode.",
  "glassday.dashboard.storageSchema.",
  "glassday.dashboard.tabs.",
] as const;

const isCloudSyncAllowedKey = (key: string) =>
  CLOUD_SYNC_ALLOWED_PREFIXES.some((prefix) => key.startsWith(prefix));

const isCloudSyncDashboardStateKey = (key: string) =>
  CLOUD_SYNC_DASHBOARD_STATE_PREFIXES.some((prefix) => key.startsWith(prefix));

const toTimestamp = (value: string | null | undefined) => {
  if (!value) return 0;

  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const isCompatibleGlassdayStorageSnapshot = (
  snapshot: unknown
): snapshot is GlassdayStorageSnapshot => {
  if (!snapshot || typeof snapshot !== "object") return false;

  const candidate = snapshot as Partial<GlassdayStorageSnapshot>;

  return (
    candidate.app === "Glassday" &&
    candidate.version === GLASSDAY_STORAGE_SNAPSHOT_VERSION &&
    typeof candidate.exportedAt === "string" &&
    Boolean(candidate.data && typeof candidate.data === "object")
  );
};

export const getGlassdayLocalStorageKeys = () => {
  if (!isBrowser()) return [];

  return Object.keys(window.localStorage).filter((key) =>
    key.startsWith(GLASSDAY_STORAGE_PREFIX)
  );
};

export const getGlassdayLocalUpdatedAt = () => {
  if (!isBrowser()) return null;

  return window.localStorage.getItem(GLASSDAY_LOCAL_SYNC_UPDATED_AT_KEY);
};

/**
 * Cloud Sync Marker
 *
 * Supabase row의 `updated_at`을 이 브라우저의 마지막 동기화 시각으로 기록한다.
 * Widget data와 별도인 비교용 metadata이며 cloud snapshot에는 포함되지 않는다.
 * 이 값이 정확해야 focus/visibility refresh에서 이미 적용한 remote snapshot을
 * 반복해서 다시 적용하지 않는다.
 */
export const markGlassdayLocalSyncedAt = (syncedAt: string) => {
  if (!isBrowser()) return;

  window.localStorage.setItem(GLASSDAY_LOCAL_SYNC_UPDATED_AT_KEY, syncedAt);
};

export const getGlassdaySnapshotTimestamp = (
  snapshot: GlassdayStorageSnapshot
) => {
  return toTimestamp(snapshot.exportedAt);
};

export const emitGlassdayStorageChange = (
  detail: GlassdayStorageChangeDetail
) => {
  if (!isBrowser()) return;

  window.dispatchEvent(
    new CustomEvent<GlassdayStorageChangeDetail>(GLASSDAY_STORAGE_EVENT, {
      detail,
    })
  );
};

export const createGlassdayStorageSnapshot = (): GlassdayStorageSnapshot => {
  const data: Record<string, string> = {};

  getGlassdayLocalStorageKeys().forEach((key) => {
    if (!isCloudSyncAllowedKey(key)) return;

    const value = window.localStorage.getItem(key);

    if (value !== null) {
      data[key] = value;
    }
  });

  /* Share workspace identity and appearance without device-specific layouts. */
  try {
    const rawTabs = window.localStorage.getItem("glassday.dashboard.tabs.v1");
    const tabs = rawTabs ? JSON.parse(rawTabs) as unknown : null;

    if (Array.isArray(tabs)) {
      const sharedTabs = tabs
        .filter((tab): tab is Record<string, unknown> =>
          Boolean(tab && typeof tab === "object" && !Array.isArray(tab))
        )
        .filter((tab) => typeof tab.id === "string" && typeof tab.label === "string")
        .map((tab) => ({
          id: tab.id,
          label: tab.label,
          icon: typeof tab.icon === "string" ? tab.icon : "✨",
          background: typeof tab.background === "string" ? tab.background : "",
          iconSource: typeof tab.iconSource === "string" ? tab.iconSource : "",
          iconByTheme: tab.iconByTheme && typeof tab.iconByTheme === "object"
            ? Object.fromEntries(
                Object.entries(tab.iconByTheme as Record<string, unknown>).filter(
                  ([theme, icon]) =>
                    ["pastel", "glass-light", "milky-frosted", "glass-dark", "aurora", "mac-core", "pixel-desk", "retro"].includes(theme) &&
                    typeof icon === "string"
                )
              )
            : {},
          widgetIds: Array.isArray(tab.widgetIds)
            ? tab.widgetIds.filter((id): id is string => typeof id === "string")
            : [],
        }));

      data[SHARED_WORKSPACE_TABS_KEY] = JSON.stringify(sharedTabs);
    }
  } catch {
    /* A damaged local workspace record must not block durable data sync. */
  }

  data[DASHBOARD_STORAGE_SCHEMA_KEY] = String(DASHBOARD_STORAGE_SCHEMA_VERSION);

  return {
    app: "Glassday",
    version: GLASSDAY_STORAGE_SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
};

export const applyGlassdayStorageSnapshot = (
  snapshot: GlassdayStorageSnapshot,
  syncedAt = snapshot.exportedAt
) => {
  const result = {
    skippedIncompatibleDashboardState: false,
  };

  if (!isBrowser()) return result;

  const dashboardSchemaVersion = Number(
    snapshot.data[DASHBOARD_STORAGE_SCHEMA_KEY] ?? 0
  );
  const canApplyDashboardState =
    dashboardSchemaVersion >= DASHBOARD_STORAGE_SCHEMA_VERSION;

  Object.entries(snapshot.data).forEach(([key, value]) => {
    if (isCloudSyncDashboardStateKey(key) && !canApplyDashboardState) {
      result.skippedIncompatibleDashboardState = true;
      return;
    }

    if (
      key.startsWith(GLASSDAY_STORAGE_PREFIX) &&
      isCloudSyncAllowedKey(key)
    ) {
      window.localStorage.setItem(key, value);
    }
  });

  const sharedWorkspaceTabs = snapshot.data[SHARED_WORKSPACE_TABS_KEY];
  if (canApplyDashboardState && typeof sharedWorkspaceTabs === "string") {
    mergeSharedWorkspaceTabs(sharedWorkspaceTabs);
  }

  markGlassdayLocalSyncedAt(syncedAt);

  emitGlassdayStorageChange({
    type: "bulk",
  });

  return result;
};

let storageEventsPatched = false;

/*
 * Event Bridge:
 * native storage event는 값을 쓴 현재 document에는 전달되지 않는다.
 * Storage.prototype을 한 번만 감싸 동일 탭 useLocalStorage와 CloudSync upload가
 * 같은 변경 신호를 받을 수 있게 한다.
 */
export const patchLocalStorageEvents = () => {
  if (!isBrowser() || storageEventsPatched) return;

  const storageProto = Storage.prototype;
  const originalSetItem = storageProto.setItem;
  const originalRemoveItem = storageProto.removeItem;
  const originalClear = storageProto.clear;

  storageProto.setItem = function patchedSetItem(
    key: string,
    value: string
  ) {
    originalSetItem.call(this, key, value);

    /* dashboard.tabs is omitted as a whole because layouts stay device-local,
       but its shared identity/icon subset still needs to win sync conflicts.
       EN: The timestamp is a secondary write. When storage is nearly full it can fail
           AFTER the real value was saved, so it must never throw (that used to abort
           the caller and skip the change event).
       KO: 시각 기록은 부가 저장이다. 저장 공간이 거의 찼을 때 진짜 값은 저장된 뒤에 이것만
           실패할 수 있는데, 예외가 밖으로 나가면 호출한 쪽이 중단되고 변경 알림도 빠진다. */
    if (isCloudSyncAllowedKey(key) || key === DASHBOARD_TABS_STORAGE_KEY) {
      try {
        originalSetItem.call(
          this,
          GLASSDAY_LOCAL_SYNC_UPDATED_AT_KEY,
          new Date().toISOString()
        );
      } catch {
        /* storage full: skip the timestamp, keep the saved value */
      }
    }

    if (key.startsWith(GLASSDAY_STORAGE_PREFIX)) {
      emitGlassdayStorageChange({
        key,
        type: "set",
      });
    }
  };

  storageProto.removeItem = function patchedRemoveItem(key: string) {
    originalRemoveItem.call(this, key);

    if (isCloudSyncAllowedKey(key) || key === DASHBOARD_TABS_STORAGE_KEY) {
      try {
        originalSetItem.call(
          this,
          GLASSDAY_LOCAL_SYNC_UPDATED_AT_KEY,
          new Date().toISOString()
        );
      } catch {
        /* storage full: skip the timestamp */
      }
    }

    if (key.startsWith(GLASSDAY_STORAGE_PREFIX)) {
      emitGlassdayStorageChange({
        key,
        type: "remove",
      });
    }
  };

  storageProto.clear = function patchedClear() {
    originalClear.call(this);
    emitGlassdayStorageChange({
      type: "bulk",
    });
  };

  storageEventsPatched = true;
};


/* ------------------------------------------------------------
   Storage usage / 저장 공간 사용량
   EN: Sums key + value length of every Glassday key, grouped by feature
       (glassday.<group>.…), biggest first. Used by Settings > Backup and by the
       "storage is full" notice.
   KO: glassday.<기능>.… 키를 기능별로 묶어 글자 수를 합산해 큰 순서로 돌려준다.
       설정 > Backup 의 사용량 표와 "저장 공간이 가득 참" 안내가 쓴다.
   ------------------------------------------------------------ */
export type StorageUsageGroup = { group: string; chars: number };
export type StorageUsage = { totalChars: number; groups: StorageUsageGroup[] };

export const getStorageUsage = (): StorageUsage => {
  const byGroup = new Map<string, number>();
  let totalChars = 0;

  if (typeof window === "undefined") return { totalChars, groups: [] };

  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) continue;
      const chars = key.length + (storage.getItem(key)?.length ?? 0);
      totalChars += chars;
      const group = key.startsWith(GLASSDAY_STORAGE_PREFIX)
        ? key.split(".")[1] || "other"
        : "other";
      byGroup.set(group, (byGroup.get(group) ?? 0) + chars);
    }
  } catch {
    /* storage unavailable */
  }

  return {
    totalChars,
    groups: [...byGroup.entries()]
      .map(([group, chars]) => ({ group, chars }))
      .sort((a, b) => b.chars - a.chars),
  };
};

export const emitGlassdayStorageFull = (key: string) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(GLASSDAY_STORAGE_FULL_EVENT, { detail: { key } })
  );
};
