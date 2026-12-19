/**
 * ============================================================
 * [Figma Mapping] Settings / Movable Settings Window
 * ============================================================
 *
 * 화면 역할:
 * - Theme, interface/memo font, scrollbar, mobile tab labels, backup/reset, Supabase auth/sync를 설정한다.
 * - Dashboard 위에 portal로 열리는 movable window이며 닫기 전까지 설정 interaction을 담당한다.
 *
 * 연결:
 * - Parent/Open state: src/App.tsx
 * - Theme: src/constants/themes.ts + src/styles/themes/*.css
 * - Fonts: src/constants/fonts.ts + src/styles/foundation/fonts.css
 * - Scrollbar: src/constants/uiPreferences.ts
 * - Mobile tab labels: src/constants/uiPreferences.ts → mobile-navigation-label CSS
 * - Backup/Reset: src/utils/backup.ts
 * - Auth/Cloud: src/context/CloudSyncContext.tsx
 * - Style: src/styles/app/settings-dialog.css, app/floating-windows.css, theme overrides
 *
 * Figma 구조:
 * - Floating Window, Draggable Title Bar, Scroll Body
 * - Theme Card Grid, Font Forms, Display Preference, Backup, Reset, Sync sections
 * - Variants: Closed / Open / Dragging / Auth Signed Out / Signed In / Sync Error
 *
 * 저장 주의:
 * - Window position은 로컬 UI preference이며 사용자 Widget data와 분리된다.
 * - Theme/font/storage key와 Supabase schema는 이 UI의 visual 변경과 별도 contract다.
 * ============================================================
 */
import { STORAGE_GROUP_LABELS, formatChars } from "../common/StorageFullNotice";
import { GLASSDAY_STORAGE_LIMIT_CHARS, getStorageUsage } from "../../lib/glassdayStorage";
import {
  clearCustomWallpaper,
  getCustomWallpaper,
  isWallpaperTheme,
  setCustomWallpaper,
  type WallpaperTheme,
} from "../../lib/customWallpaper";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { createPortal } from "react-dom";
import {
  Cloud,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Palette,
  RotateCcw,
  Settings,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { cn } from "../../lib/utils";
import {
  addCustomFont,
  applyAppFont,
  FONT_CHANGE_EVENT,
  getAppFontOptions,
  getMemoFontGroups,
  getSavedAppFont,
  getSavedCustomFonts,
  getSavedDefaultMemoFont,
  loadSavedCustomFonts,
  removeCustomFont,
  saveDefaultMemoFont,
  type CustomFontSourceType,
} from "../../constants/fonts";
import {
  applyTheme,
  getCurrentTheme,
  themeOptions,
  type ThemeId,
} from "../../constants/themes";
import {
  getSavedGlassStyle,
  glassStyleOptions,
  saveGlassStyle,
  type GlassStyle,
  getSavedMobileTabLabelsVisibility,
  getSavedScrollbarVisibility,
  saveMobileTabLabelsVisibility,
  saveScrollbarVisibility,
} from "../../constants/uiPreferences";
import {
  downloadGlassdayBackup,
  importGlassdayBackupFile,
  resetGlassdayData,
  resetGlassdayLayout,
  resetGlassdaySection,
} from "../../utils/backup";
import { useCloudSync } from "../../context/CloudSyncContext";
import { GlobalSyncIndicator } from "../sync/GlobalSyncIndicator";

type SettingsModalProps = {
  /** App의 Settings button이 제어하는 open state. false면 portal을 만들지 않는다. */
  open: boolean;
  /** Close button, Escape, window 바깥 click에서 사용하는 공통 close callback. */
  onClose: () => void;
};

type SettingsTab =
  | "theme"
  | "fonts"
  | "display"
  | "backup"
  | "account"
  | "reset";

// Keep each task in its own short panel instead of stacking every control vertically.
// 설정 기능별로 짧은 패널을 분리해 한 화면에 긴 목록이 계속 이어지지 않게 한다.
const SETTINGS_TABS: {
  id: SettingsTab;
  label: string;
  icon: typeof Palette;
}[] = [
  { id: "theme", label: "Theme", icon: Palette },
  { id: "fonts", label: "Fonts", icon: Globe },
  { id: "display", label: "Display", icon: Eye },
  { id: "backup", label: "Backup", icon: Download },
  { id: "account", label: "Account & Sync", icon: Cloud },
  { id: "reset", label: "Reset", icon: RotateCcw },
];

const SETTINGS_WINDOW_POSITION_STORAGE_KEY = "glassday.settingsWindow.position.v1";

const WallpaperSetting = ({ theme }: { theme: WallpaperTheme }) => {
  const [preview, setPreview] = useState<string | null>(() => getCustomWallpaper(theme));
  const [error, setError] = useState<string | null>(null);

  /* 테마가 바뀌면 렌더 중에 미리보기를 그 테마 것으로 바꾼다 */
  const [previewTheme, setPreviewTheme] = useState(theme);
  if (previewTheme !== theme) {
    setPreviewTheme(theme);
    setPreview(getCustomWallpaper(theme));
    setError(null);
  }

  return (
    <div className="settings-toggle-row settings-wallpaper-row">
      <div>
        <strong>Background</strong>
        <span>
          {{ "glass-light": "Glass Light", "milky-frosted": "Milky Frosted", "glass-dark": "Glass Dark" }[theme]} 배경 이미지를 직접 고를 수 있어요.
          {error ? ` ${error}` : ""}
        </span>
      </div>
      <div className="settings-toggle-group" role="group">
        {preview && (
          <span
            className="settings-wallpaper-thumb"
            style={{ backgroundImage: `url("${preview}")` }}
            aria-hidden="true"
          />
        )}
        <label className="settings-toggle-button">
          Choose image
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              try {
                await setCustomWallpaper(theme, file);
                setPreview(getCustomWallpaper(theme));
                setError(null);
              } catch {
                setError("저장하지 못했어요(이미지가 너무 크거나 읽을 수 없음).");
              }
            }}
          />
        </label>
        {preview && (
          <button
            type="button"
            className="settings-toggle-button"
            onClick={() => {
              clearCustomWallpaper(theme);
              setPreview(null);
            }}
          >
            Default
          </button>
        )}
      </div>
    </div>
  );
};

/* Browser storage usage per feature, so a full storage (often Diary drawings / photos)
   is visible. / 기능별 브라우저 저장 공간 사용량 — 가득 찬 원인(대개 Diary)을 눈으로 확인한다. */
const StorageUsagePanel = () => {
  const [usage, setUsage] = useState(() => getStorageUsage());

  useEffect(() => {
    setUsage(getStorageUsage());
  }, []);

  const percent = Math.min(
    100,
    Math.round((usage.totalChars / GLASSDAY_STORAGE_LIMIT_CHARS) * 100)
  );

  return (
    <div className="settings-storage-usage">
      <div className="settings-storage-usage-head">
        <strong>Storage used</strong>
        <span>
          {formatChars(usage.totalChars)} / {formatChars(GLASSDAY_STORAGE_LIMIT_CHARS)} ({percent}%)
        </span>
      </div>
      <div className="settings-storage-usage-bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} data-level={percent >= 90 ? "full" : percent >= 70 ? "high" : "ok"} />
      </div>
      <ul className="settings-storage-usage-list">
        {usage.groups.slice(0, 5).map((item) => (
          <li key={item.group}>
            <span>{STORAGE_GROUP_LABELS[item.group] ?? item.group}</span>
            <span>{formatChars(item.chars)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const renderThemePreview = (themeId: ThemeId) => (
  <span
    className={cn("settings-theme-preview", `settings-theme-preview-${themeId}`)}
    aria-hidden="true"
  >
    <span className="settings-preview-window">
      <span className="settings-preview-titlebar">
        <span className="settings-preview-lights">
          <span />
          <span />
          <span />
        </span>
        <span className="settings-preview-title-chip" />
      </span>

      <span className="settings-preview-body">
        <span className="settings-preview-sidebar" />

        <span className="settings-preview-content">
          <span className="settings-preview-panel settings-preview-panel-wide" />
          <span className="settings-preview-panel-row">
            <span className="settings-preview-panel settings-preview-panel-small" />
            <span className="settings-preview-panel settings-preview-panel-tall" />
          </span>
        </span>
      </span>
    </span>
  </span>
);

/**
 * SettingsModal
 * 여러 설정 Source를 한 화면에서 편집하지만 각 값의 실제 저장 책임은 constants/context/helper에 둔다.
 */
export const SettingsModal = ({ open, onClose }: SettingsModalProps) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const windowRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const {
    isConfigured,
    user,
    syncStatus,
    syncMessage,
    lastSyncedAt,
    signInWithGoogle,
    signInWithMagicLink,
    signInWithPassword,
    signUpWithPassword,
    sendPasswordReset,
    signOut,
    syncNow,
  } = useCloudSync();

  const [theme, setTheme] = useState<ThemeId>(() => getCurrentTheme());
  const [activeTab, setActiveTab] = useState<SettingsTab>("theme");
  const [appFont, setAppFont] = useState(() => getSavedAppFont());
  const [defaultMemoFont, setDefaultMemoFont] = useState(() =>
    getSavedDefaultMemoFont()
  );
  const [scrollbarsVisible, setScrollbarsVisible] = useState(() =>
    getSavedScrollbarVisibility()
  );
  const [glassStyle, setGlassStyle] = useState<GlassStyle>(() => getSavedGlassStyle());
  const [mobileTabLabelsVisible, setMobileTabLabelsVisible] = useState(() =>
    getSavedMobileTabLabelsVisibility()
  );
  const [customFonts, setCustomFonts] = useState(() => getSavedCustomFonts());
  const [customFontLabel, setCustomFontLabel] = useState("");
  const [customFontFamily, setCustomFontFamily] = useState("");
  const [customFontUrl, setCustomFontUrl] = useState("");
  const [customFontType, setCustomFontType] =
    useState<CustomFontSourceType>("stylesheet");
  const [status, setStatus] = useState("");
  const [syncEmail, setSyncEmail] = useState("");
  const [syncPassword, setSyncPassword] = useState("");
  const [windowPosition, setWindowPosition] = useState(() => {
    if (typeof window === "undefined") {
      return { x: 0, y: 0 };
    }

    try {
      const raw = window.localStorage.getItem(
        SETTINGS_WINDOW_POSITION_STORAGE_KEY
      );

      if (!raw) {
        return { x: 0, y: 0 };
      }

      const parsed = JSON.parse(raw) as { x?: number; y?: number };

      return {
        x: typeof parsed.x === "number" ? parsed.x : 0,
        y: typeof parsed.y === "number" ? parsed.y : 0,
      };
    } catch {
      return { x: 0, y: 0 };
    }
  });
  const appFontOptions = getAppFontOptions();

  useEffect(() => {
    if (!open) return;

    /* Open snapshot refresh
       Settings may be changed by theme/font events while the modal is closed.
       Deferring this avoids a synchronous setState-in-effect lint violation.
       모달을 열 때 최신 저장값을 읽되 렌더 직후 연쇄 setState는 피합니다. */
    const refreshId = window.setTimeout(() => {
      setTheme(getCurrentTheme());
      setAppFont(getSavedAppFont());
      setDefaultMemoFont(getSavedDefaultMemoFont());
      setScrollbarsVisible(getSavedScrollbarVisibility());
      setMobileTabLabelsVisible(getSavedMobileTabLabelsVisibility());
      setGlassStyle(getSavedGlassStyle());
      setCustomFonts(getSavedCustomFonts());
    }, 0);

    return () => window.clearTimeout(refreshId);
  }, [open]);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [activeTab]);

  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThemeId>;

      if (customEvent.detail) {
        setTheme(customEvent.detail);
      }
    };

    window.addEventListener("glassday-theme-change", handleThemeChange);

    return () => {
      window.removeEventListener("glassday-theme-change", handleThemeChange);
    };
  }, []);

  useEffect(() => {
    const syncFonts = () => {
      setAppFont(getSavedAppFont());
      setDefaultMemoFont(getSavedDefaultMemoFont());
      setCustomFonts(getSavedCustomFonts());
    };

    window.addEventListener(FONT_CHANGE_EVENT, syncFonts);

    return () => {
      window.removeEventListener(FONT_CHANGE_EVENT, syncFonts);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    window.localStorage.setItem(
      SETTINGS_WINDOW_POSITION_STORAGE_KEY,
      JSON.stringify(windowPosition)
    );
  }, [windowPosition]);

  if (!open) return null;

  const startWindowDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;

    if (target?.closest("button")) return;

    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: windowPosition.x,
      originY: windowPosition.y,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveWindowDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const dragState = dragStateRef.current;

    if (!dragState || dragState.pointerId !== event.pointerId) return;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const modalWidth = windowRef.current?.offsetWidth ?? 820;
    const modalHeight = windowRef.current?.offsetHeight ?? 720;
    const padding = 20;

    const nextX = dragState.originX + (event.clientX - dragState.startX);
    const nextY = dragState.originY + (event.clientY - dragState.startY);

    const minX = padding - (viewportWidth - modalWidth) / 2;
    const maxX = (viewportWidth - modalWidth) / 2 - padding;
    const minY = padding - (viewportHeight - modalHeight) / 2;
    const maxY = (viewportHeight - modalHeight) / 2 - padding;

    setWindowPosition({
      x: Math.min(Math.max(nextX, minX), maxX),
      y: Math.min(Math.max(nextY, minY), maxY),
    });
  };

  const finishWindowDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId !== event.pointerId) return;

    dragStateRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleThemeChange = (nextTheme: ThemeId) => {
    setTheme(nextTheme);
    applyTheme(nextTheme);
    setAppFont(getSavedAppFont());

    const label =
      themeOptions.find((item) => item.id === nextTheme)?.label ?? nextTheme;

    setStatus(`Theme changed to ${label}.`);
  };

  const handleAppFontChange = (nextFont: string) => {
    if (theme === "pixel-desk") {
      setAppFont(getSavedAppFont());
      setStatus("Pixel Desk uses Mona12. Memo fonts can still be changed separately.");
      return;
    }

    setAppFont(nextFont);
    applyAppFont(nextFont);
    setStatus("Interface font updated.");
  };

  const handleDefaultMemoFontChange = (nextFont: string) => {
    setDefaultMemoFont(nextFont);
    saveDefaultMemoFont(nextFont);
    setStatus("Default memo font updated.");
  };

  const handleScrollbarVisibilityChange = (visible: boolean) => {
    setScrollbarsVisible(visible);
    saveScrollbarVisibility(visible);
    setStatus(visible ? "Scrollbars are visible." : "Scrollbars are hidden.");
  };

  const handleMobileTabLabelsVisibilityChange = (visible: boolean) => {
    setMobileTabLabelsVisible(visible);
    saveMobileTabLabelsVisibility(visible);
    setStatus(visible ? "Workspace names are visible." : "Workspace names are hidden.");
  };

  const handleAddCustomFont = async () => {
    const trimmedLabel = customFontLabel.trim();
    const trimmedFamily = customFontFamily.trim();
    const trimmedUrl = customFontUrl.trim();

    if (!trimmedLabel || !trimmedFamily || !trimmedUrl) {
      setStatus("Add a label, family name, and font URL first.");
      return;
    }

    const entry = await addCustomFont({
      label: trimmedLabel,
      family: trimmedFamily,
      sourceUrl: trimmedUrl,
      sourceType: customFontType,
    });

    if (!entry) {
      setStatus("That font could not be loaded. Check the URL or type.");
      return;
    }

    await loadSavedCustomFonts();
    setCustomFonts(getSavedCustomFonts());
    setCustomFontLabel("");
    setCustomFontFamily("");
    setCustomFontUrl("");
    setStatus(`${trimmedLabel} added to the font library.`);
  };

  const handleRemoveCustomFont = (id: string, label: string) => {
    removeCustomFont(id);
    setCustomFonts(getSavedCustomFonts());
    setStatus(`${label} removed from the font library.`);
  };

  const handleExport = () => {
    downloadGlassdayBackup();
    setStatus("Backup file exported.");
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    try {
      await importGlassdayBackupFile(file);
      setStatus("Backup imported. Reloading...");

      window.setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch (error) {
      console.error(error);
      setStatus("Import failed. Please check the backup file.");
    } finally {
      event.target.value = "";
    }
  };

  const handleResetLayout = () => {
    const ok = window.confirm(
      "Reset the widget layout and tabs? Memos, study and journal entries are kept."
    );

    if (!ok) return;

    resetGlassdayLayout();
    localStorage.removeItem("glassday.dashboard.tabs.v1");
    localStorage.removeItem("glassday.dashboard.activeTab.v1");

    setStatus("Layout reset. Reloading...");

    window.setTimeout(() => {
      window.location.reload();
    }, 450);
  };

  const handleResetSection = (section: string, label: string) => {
    const ok = window.confirm(`Reset saved ${label} data?`);

    if (!ok) return;

    resetGlassdaySection(section);

    setStatus(`${label} reset. Reloading...`);

    window.setTimeout(() => {
      window.location.reload();
    }, 450);
  };

  const handleResetAll = () => {
    const ok = window.confirm(
      "Reset all Glassday data? Memos, events, journal and study records will all be deleted."
    );

    if (!ok) return;

    resetGlassdayData();

    setStatus("All data reset. Reloading...");

    window.setTimeout(() => {
      window.location.reload();
    }, 450);
  };

  const handleMagicLinkLogin = async () => {
    const email = syncEmail.trim();

    if (!email) {
      setStatus("Enter your email first.");
      return;
    }

    await signInWithMagicLink(email);
  };

  const handlePasswordLogin = async () => {
    const email = syncEmail.trim();

    if (!email || !syncPassword) {
      setStatus("Enter both your email and password first.");
      return;
    }

    await signInWithPassword(email, syncPassword);
  };

  const handlePasswordSignup = async () => {
    const email = syncEmail.trim();

    if (!email || !syncPassword) {
      setStatus("Enter both your email and password first.");
      return;
    }

    await signUpWithPassword(email, syncPassword);
  };

  const handlePasswordReset = async () => {
    const email = syncEmail.trim();

    if (!email) {
      setStatus("Enter your email first.");
      return;
    }

    await sendPasswordReset(email);
  };

  /* Figma Component: Settings Floating Window / document.body portal layer. */
  return createPortal(
    <div className="settings-modal-backdrop" onMouseDown={onClose}>
      <section
        ref={windowRef}
        className="settings-modal-window settings-window settings-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Glassday Settings"
        style={{
          transform: `translate(${windowPosition.x}px, ${windowPosition.y}px)`,
        }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {/* Floating Window Title Bar: drag handle + title + close action */}
        <header
          className="settings-modal-header settings-header settings-titlebar"
          onPointerDown={startWindowDrag}
          onPointerMove={moveWindowDrag}
          onPointerUp={finishWindowDrag}
          onPointerCancel={finishWindowDrag}
        >
          <div className="settings-modal-title-wrap">
            <div className="settings-modal-icon settings-icon">
              <Settings className="w-4 h-4" />
            </div>

            <div className="settings-modal-title-text">
              <h2>Settings</h2>
              <p>Theme, backup, sync, reset center</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="glass-button settings-close-button"
            title="Close"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <nav className="settings-section-tabs" role="tablist" aria-label="Settings sections">
          {SETTINGS_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={activeTab === id}
              aria-controls="settings-tab-panel"
              className={cn("settings-section-tab", activeTab === id && "is-active")}
              onClick={() => setActiveTab(id)}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Scroll Container: 설정 section만 스크롤되고 Title Bar는 고정된다. */}
        <div
          ref={contentRef}
          className="settings-modal-body settings-body settings-content"
          id="settings-tab-panel"
          role="tabpanel"
          aria-labelledby={`settings-tab-${activeTab}`}
          tabIndex={0}
        >
          {/* Figma Frame: Theme Selection / Theme Card Component Grid */}
          {activeTab === "theme" && (
          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              <Palette className="w-4 h-4" />
              <span>Theme</span>
            </div>

            <div className="settings-theme-grid">
              {themeOptions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleThemeChange(item.id)}
                  className={cn(
                    "settings-theme-card",
                    theme === item.id && "is-active"
                  )}
                  aria-pressed={theme === item.id}
                >
                  {renderThemePreview(item.id)}

                  <strong className="settings-theme-name">{item.label}</strong>
                  <small className="settings-theme-description">
                    {item.description}
                  </small>
                </button>
              ))}
            </div>
          </section>
          )}

          {activeTab === "fonts" && (
          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              <Globe className="w-4 h-4" />
              <span>Fonts</span>
            </div>

            <div className="settings-font-stack">
              <label className="settings-field">
                <span>Interface Font</span>
                <select
                  value={appFont}
                  onChange={(event) => handleAppFontChange(event.target.value)}
                  className="settings-input"
                  disabled={theme === "pixel-desk"}
                >
                  {appFontOptions.map((option) => (
                    <option
                      key={`${option.label}-${option.value}`}
                      value={option.value}
                    >
                      {option.label}
                    </option>
                  ))}
                </select>
                {theme === "pixel-desk" && (
                  <small>Pixel Desk uses Mona12. Memo fonts are set separately.</small>
                )}
              </label>

              <label className="settings-field">
                <span>Default Memo Font</span>
                <select
                  value={defaultMemoFont}
                  onChange={(event) =>
                    handleDefaultMemoFontChange(event.target.value)
                  }
                  className="settings-input"
                >
                  {getMemoFontGroups().map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.fonts.map((font) => (
                        <option key={`${group.label}-${font.label}`} value={font.value}>
                          {font.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>

            <div className="settings-font-helper">
              Local fonts in `public/fonts` and the memo font list are grouped here,
              and you can add a web font URL too.
            </div>

            <div className="settings-webfont-grid">
              <label className="settings-field">
                <span>Label</span>
                <input
                  value={customFontLabel}
                  onChange={(event) => setCustomFontLabel(event.target.value)}
                  className="settings-input"
                  placeholder="e.g. My Study Font"
                />
              </label>

              <label className="settings-field">
                <span>Font Family</span>
                <input
                  value={customFontFamily}
                  onChange={(event) => setCustomFontFamily(event.target.value)}
                  className="settings-input"
                  placeholder="e.g. OngleipStudyWell"
                />
              </label>

              <label className="settings-field">
                <span>Source Type</span>
                <select
                  value={customFontType}
                  onChange={(event) =>
                    setCustomFontType(event.target.value as CustomFontSourceType)
                  }
                  className="settings-input"
                >
                  <option value="stylesheet">Stylesheet URL</option>
                  <option value="woff2">WOFF2 File</option>
                  <option value="woff">WOFF File</option>
                  <option value="ttf">TTF File</option>
                  <option value="otf">OTF File</option>
                </select>
              </label>

              <label className="settings-field settings-field-wide">
                <span>Source URL</span>
                <input
                  value={customFontUrl}
                  onChange={(event) => setCustomFontUrl(event.target.value)}
                  className="settings-input"
                  placeholder="https://... or /fonts/..."
                />
              </label>
            </div>

            <div className="settings-font-actions">
              <button
                type="button"
                onClick={() => void handleAddCustomFont()}
                className="settings-action-card settings-font-add-button"
              >
                <Globe className="w-4 h-4" />
                <div>
                  <strong>Add Web Font</strong>
                  <span>Load it for settings and memo font selectors</span>
                </div>
              </button>
            </div>

            {customFonts.length > 0 && (
              <div className="settings-custom-font-list">
                {customFonts.map((font) => (
                  <div key={font.id} className="settings-custom-font-item">
                    <div>
                      <strong>{font.label}</strong>
                      <span>{font.family}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveCustomFont(font.id, font.label)}
                      className="settings-reset-button"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {activeTab === "display" && (
          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              {scrollbarsVisible ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
              <span>Display</span>
            </div>

            {isWallpaperTheme(theme) && <WallpaperSetting theme={theme} />}

            <div className="settings-toggle-row">
              <div>
                <strong>Scrollbars</strong>
                <span>
                  Keep scroll behavior, but choose whether the scrollbar rails
                  are visible.
                </span>
              </div>

              <div className="settings-toggle-group" role="group">
                <button
                  type="button"
                  onClick={() => handleScrollbarVisibilityChange(true)}
                  className={cn(
                    "settings-toggle-button",
                    scrollbarsVisible && "is-active"
                  )}
                  aria-pressed={scrollbarsVisible}
                >
                  Show
                </button>

                <button
                  type="button"
                  onClick={() => handleScrollbarVisibilityChange(false)}
                  className={cn(
                    "settings-toggle-button",
                    !scrollbarsVisible && "is-active"
                  )}
                  aria-pressed={!scrollbarsVisible}
                >
                  Hide
                </button>
              </div>
            </div>

            {/* Glass 재질 선택: Glass-light / Glass-dark 테마에서만 보인다.
                값 저장·적용: constants/uiPreferences.ts (saveGlassStyle → <html data-glass-style>).
                재질 값: styles/themes/glass-materials-frosted-clear-blur.css. 버튼 모양은 위 Scrollbars·아래 Mobile tab labels 와 같은 토글 묶음. */}
            {(theme === "glass-light" || theme === "glass-dark") && (
              <div className="settings-toggle-row">
                <div>
                  <strong>Glass style</strong>
                  <span>
                    {glassStyleOptions.find((option) => option.id === glassStyle)?.hint}
                  </span>
                </div>

                <div className="settings-toggle-group" role="group" aria-label="Glass style">
                  {glassStyleOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        setGlassStyle(option.id);
                        saveGlassStyle(option.id);
                      }}
                      className={cn(
                        "settings-toggle-button",
                        glassStyle === option.id && "is-active"
                      )}
                      aria-pressed={glassStyle === option.id}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="settings-toggle-row">
              <div>
                <strong>Mobile tab labels</strong>
                <span>
                  Show workspace names below the icons in the mobile bottom bar.
                </span>
              </div>

              <div className="settings-toggle-group" role="group" aria-label="Mobile tab labels">
                <button
                  type="button"
                  onClick={() => handleMobileTabLabelsVisibilityChange(true)}
                  className={cn(
                    "settings-toggle-button",
                    mobileTabLabelsVisible && "is-active"
                  )}
                  aria-pressed={mobileTabLabelsVisible}
                >
                  Show
                </button>

                <button
                  type="button"
                  onClick={() => handleMobileTabLabelsVisibilityChange(false)}
                  className={cn(
                    "settings-toggle-button",
                    !mobileTabLabelsVisible && "is-active"
                  )}
                  aria-pressed={!mobileTabLabelsVisible}
                >
                  Hide
                </button>
              </div>
            </div>
          </section>
          )}

          {activeTab === "backup" && (
          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              <Download className="w-4 h-4" />
              <span>Backup</span>
            </div>

            <StorageUsagePanel />

            <div className="settings-action-grid settings-backup-grid">
              <button
                type="button"
                onClick={handleExport}
                className="settings-action-card settings-backup-button"
              >
                <Download className="w-4 h-4" />

                <div>
                  <strong>Export Backup</strong>
                  <span>Save current Glassday data as a JSON file</span>
                </div>
              </button>

              <button
                type="button"
                onClick={handleImportClick}
                className="settings-action-card settings-backup-button"
              >
                <Upload className="w-4 h-4" />

                <div>
                  <strong>Import Backup</strong>
                  <span>Load a saved backup file</span>
                </div>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>
          </section>
          )}

          {activeTab === "reset" && (
          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              <RotateCcw className="w-4 h-4" />
              <span>Reset Center</span>
            </div>

            <div className="settings-reset-grid">
              <button
                type="button"
                onClick={handleResetLayout}
                className="settings-reset-button"
              >
                <RotateCcw className="w-4 h-4" />

                <div>
                  <strong>Reset Layout</strong>
                  <span>Reset widget layout / tabs</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleResetSection("memo", "Memo")}
                className="settings-reset-button"
              >
                <Trash2 className="w-4 h-4" />

                <div>
                  <strong>Reset Memo</strong>
                  <span>Reset memo data</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleResetSection("study", "Study")}
                className="settings-reset-button"
              >
                <Trash2 className="w-4 h-4" />

                <div>
                  <strong>Reset Study</strong>
                  <span>Reset study records</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleResetSection("journal", "Journal")}
                className="settings-reset-button"
              >
                <Trash2 className="w-4 h-4" />

                <div>
                  <strong>Reset Journal</strong>
                  <span>Reset journal entries</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleResetSection("calendar", "Calendar")}
                className="settings-reset-button"
              >
                <Trash2 className="w-4 h-4" />

                <div>
                  <strong>Reset Calendar</strong>
                  <span>Reset calendar data</span>
                </div>
              </button>

              <button
                type="button"
                onClick={handleResetAll}
                className="settings-reset-button is-danger"
              >
                <Trash2 className="w-4 h-4" />

                <div>
                  <strong>Reset All</strong>
                  <span>Delete all data</span>
                </div>
              </button>
            </div>
          </section>
          )}

          {activeTab === "account" && (
          <>
          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              <Cloud className="w-4 h-4" />
              <span>Sync</span>
            </div>

            {/* 지금 저장 상태 칩 (Local / Syncing / Sync failed / Saved).
                예전엔 화면 오른쪽 아래에 떠 있던 표시를 여기로 옮겼다 (GlobalSyncIndicator.tsx 머리 주석). */}
            <GlobalSyncIndicator />

            <div className="settings-sync-box hidden">
              <strong>Google Sync coming later</strong>
              <p>
                Calendar, Gmail and Drive sync will connect once OAuth is added.
                For now, data is stored locally in this browser (localStorage).
              </p>
            </div>
          </section>

          <section className="settings-section settings-card">
            <div className="settings-section-title settings-card-title">
              <Cloud className="w-4 h-4" />
              <span>Supabase Sync</span>
            </div>

            <div className="settings-sync-box">
              <strong>Supabase Cloud Save</strong>
              <p>
                Sign in and keep your Glassday dashboard saved across devices
                with one cloud snapshot per user.
              </p>

              <div className="settings-font-helper">
                {isConfigured
                  ? user?.email
                    ? `Signed in as ${user.email}.`
                    : syncMessage
                  : "Add Supabase env values first."}
                {lastSyncedAt
                  ? ` Last sync: ${new Date(lastSyncedAt).toLocaleString()}.`
                  : ""}
                {` Status: ${syncStatus}.`}
                {syncMessage ? ` ${syncMessage}` : ""}
              </div>

              {isConfigured ? (
                user ? (
                  <div className="settings-action-grid settings-backup-grid">
                    <button
                      type="button"
                      onClick={() => void syncNow()}
                      className="settings-action-card settings-backup-button"
                    >
                      <Cloud className="w-4 h-4" />

                      <div>
                        <strong>Sync Now</strong>
                        <span>Compare this device with the latest cloud save</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="settings-action-card settings-backup-button"
                    >
                      <LogOut className="w-4 h-4" />

                      <div>
                        <strong>Sign Out</strong>
                        <span>Disconnect this browser session</span>
                      </div>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="settings-auth-stack">
                      <label className="settings-field">
                        <span>Email</span>
                        <input
                          value={syncEmail}
                          onChange={(event) => setSyncEmail(event.target.value)}
                          className="settings-input"
                          placeholder="you@example.com"
                          autoComplete="email"
                        />
                      </label>

                      <label className="settings-field">
                        <span>Password</span>
                        <input
                          type="password"
                          value={syncPassword}
                          onChange={(event) =>
                            setSyncPassword(event.target.value)
                          }
                          className="settings-input"
                          placeholder="At least 6 characters"
                          autoComplete="current-password"
                        />
                      </label>
                    </div>

                    <div className="settings-action-grid settings-backup-grid settings-auth-actions">
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle()}
                        className="settings-action-card settings-backup-button"
                      >
                        <LogIn className="w-4 h-4" />

                        <div>
                          <strong>Continue with Google</strong>
                          <span>Use your Google account across devices</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePasswordLogin()}
                        className="settings-action-card settings-backup-button"
                      >
                        <KeyRound className="w-4 h-4" />

                        <div>
                          <strong>Sign In with Password</strong>
                          <span>Use your email and password directly</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePasswordSignup()}
                        className="settings-action-card settings-backup-button"
                      >
                        <Mail className="w-4 h-4" />

                        <div>
                          <strong>Create Account</strong>
                          <span>Register this email for cloud save</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleMagicLinkLogin()}
                        className="settings-action-card settings-backup-button"
                      >
                        <Mail className="w-4 h-4" />

                        <div>
                          <strong>Send Magic Link</strong>
                          <span>Sign in by email without a password</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePasswordReset()}
                        className="settings-action-card settings-backup-button"
                      >
                        <RotateCcw className="w-4 h-4" />

                        <div>
                          <strong>Reset Password</strong>
                          <span>Send a reset email to this address</span>
                        </div>
                      </button>
                    </div>
                  </>
                )
              ) : (
                <div className="settings-font-helper">
                  Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your
                  Vercel project, then create the `user_storage_snapshots`
                  table in Supabase.
                </div>
              )}
            </div>
          </section>
          </>
          )}

          {status && <div className="settings-status">{status}</div>}
        </div>
      </section>
    </div>,
    document.body
  );
};
