/**
 * [Figma Mapping] Mobile / Workspace Navigation
 * Uses the same persisted DashboardTab records as the desktop sidebar.
 * In edit mode, stage icon changes across tabs and persist them together with Apply.
 * The bottom bar shows up to four choices. Extra workspaces open in a sheet.
 * 모바일 하단에는 최대 네 선택지만 두고 나머지는 같은 화면의 목록에서 엽니다.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Ellipsis, Plus, X } from "lucide-react";

import { getCurrentTheme, type ThemeId } from "../../constants/themes";
import { cn } from "../../lib/utils";
import type { DashboardTab, WorkspaceTabIconChange } from "../../types/workspace";
import { WorkspaceTabIcon } from "./WorkspaceTabIcon";
import { WorkspaceIconPicker } from "./WorkspaceIconPicker";

type IconPickerTarget = { tabId: string } | null;
const MAX_NAVIGATION_ITEMS = 4;

export const MobileNavigation = ({
  tabs,
  activeTabId,
  onSelectTab,
  onAddTab,
  onChangeTabIcons,
  editMode,
}: {
  tabs: DashboardTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onAddTab: (icon: string) => void;
  onChangeTabIcons: (changes: WorkspaceTabIconChange[]) => void;
  editMode: boolean;
}) => {
  const [theme, setTheme] = useState<ThemeId>(() => getCurrentTheme());
  const [pickerTarget, setPickerTarget] = useState<IconPickerTarget>(null);
  const [draftIcons, setDraftIcons] = useState<Record<string, WorkspaceTabIconChange>>({});
  const navigationRef = useRef<HTMLElement>(null);
  const workspaceSheet = useRef<HTMLDialogElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  /* Keep Home within reach and retain the saved order of the remaining tabs.
     Home은 바로 닿는 위치에 두고 나머지는 저장된 순서를 사용합니다. */
  const homeTab = tabs.find((tab) => tab.id === "home");
  const navigationTabs = homeTab ? [homeTab, ...tabs.filter((tab) => tab !== homeTab)] : tabs;
  const hasOverflow = !editMode && navigationTabs.length > MAX_NAVIGATION_ITEMS;
  const visibleTabs = editMode
    ? tabs
    : navigationTabs.slice(0, hasOverflow ? MAX_NAVIGATION_ITEMS - 1 : MAX_NAVIGATION_ITEMS);
  const moreTabs = hasOverflow ? navigationTabs.slice(MAX_NAVIGATION_ITEMS - 1) : [];
  const activeMoreTab = moreTabs.find((tab) => tab.id === activeTabId);

  useEffect(() => {
    if (!hasOverflow) workspaceSheet.current?.close();
  }, [hasOverflow]);

  const cancelPicker = () => {
    setDraftIcons({});
    setPickerTarget(null);
  };

  const openPicker = (tabId: string) => setPickerTarget({ tabId });

  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const nextTheme = (event as CustomEvent<ThemeId>).detail;
      if (nextTheme) setTheme(nextTheme);
    };

    window.addEventListener("glassday-theme-change", handleThemeChange);
    return () => window.removeEventListener("glassday-theme-change", handleThemeChange);
  }, []);

  useEffect(() => {
    // Leaving edit mode without Apply discards the whole temporary edit batch.
    if (!editMode && (pickerTarget || Object.keys(draftIcons).length > 0)) {
      setDraftIcons({});
      setPickerTarget(null);
    }
  }, [editMode, pickerTarget, draftIcons]);

  useEffect(() => {
    navigationRef.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "auto",
      });
  }, [activeTabId]);

  const targetTab = pickerTarget
    ? tabs.find((tab) => tab.id === pickerTarget.tabId)
    : undefined;

  const saveIcon = (icon: string, applyToAllThemes: boolean) => {
    if (targetTab) {
      const pendingChanges = {
        ...draftIcons,
        ...(icon !== (targetTab.iconByTheme?.[theme] ?? targetTab.icon) || applyToAllThemes
          ? { [targetTab.id]: { tabId: targetTab.id, icon, applyToAllThemes, theme } }
          : {}),
      };
      onChangeTabIcons(Object.values(pendingChanges));
    }
    setDraftIcons({});
    setPickerTarget(null);
  };

  const stageIcon = (icon: string, applyToAllThemes: boolean) => {
    if (targetTab) {
      setDraftIcons((current) => {
        const next = { ...current };
        const savedIcon = targetTab.iconByTheme?.[theme] ?? targetTab.icon;
        const hasThemeOverrides = Object.keys(targetTab.iconByTheme ?? {}).length > 0;
        const isAlreadySaved = !applyToAllThemes && icon === savedIcon;
        const allThemesAlreadyMatch =
          applyToAllThemes && icon === targetTab.icon && !hasThemeOverrides;

        if (isAlreadySaved || allThemesAlreadyMatch) {
          delete next[targetTab.id];
        } else {
          next[targetTab.id] = { tabId: targetTab.id, icon, applyToAllThemes, theme };
        }
        return next;
      });
    }
  };

  return (
    <div className="mobile-navigation-shell">
      <nav ref={navigationRef} className="mobile-navigation" aria-label="Workspaces">
        {visibleTabs.map((tab) => {
          const isEditingIcon =
            pickerTarget?.tabId === tab.id;
          const pendingIcon = draftIcons[tab.id];
          const displayedIcon =
            pendingIcon && (pendingIcon.applyToAllThemes || pendingIcon.theme === theme)
              ? pendingIcon.icon
              : tab.iconByTheme?.[theme] ?? tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              className={cn(
                "mobile-navigation-item",
                activeTabId === tab.id && "is-active"
              )}
              aria-label={editMode ? `${tab.label}${isEditingIcon ? ", 아이콘 선택 중" : " 아이콘 편집"}` : tab.label}
              aria-current={activeTabId === tab.id ? "page" : undefined}
              aria-pressed={editMode ? isEditingIcon : undefined}
              onClick={(event) => {
                event.currentTarget.classList.remove("is-icon-drop-target");
                navigationRef.current?.classList.remove("is-icon-drag-active");
                if (editMode) {
                  openPicker(tab.id);
                  return;
                }

                onSelectTab(tab.id);
                cancelPicker();
              }}
              title={editMode ? `${tab.label} 아이콘 변경` : tab.label}
            >
              <WorkspaceTabIcon
                tabId={tab.id}
                icon={displayedIcon}
                theme={theme}
                mobile
              />
              <span className="mobile-navigation-label">{tab.label}</span>
            </button>
          );
        })}

        {hasOverflow && (
          <button
            type="button"
            className="mobile-navigation-item mobile-navigation-more"
            data-current={activeMoreTab ? "true" : undefined}
            aria-current={activeMoreTab ? "location" : undefined}
            aria-label={activeMoreTab ? `More workspaces, current: ${activeMoreTab.label}` : "More workspaces"}
            aria-haspopup="dialog"
            aria-controls="mobile-workspace-sheet"
            aria-expanded={sheetOpen}
            onClick={() => {
              workspaceSheet.current?.showModal();
              setSheetOpen(true);
            }}
          >
            <Ellipsis aria-hidden="true" />
            <span className="mobile-navigation-label">More</span>
          </button>
        )}
        {editMode && <button
          type="button"
          className="mobile-navigation-action"
          disabled={Boolean(pickerTarget)}
          aria-label="새 워크스페이스 추가"
          title="새 워크스페이스 추가"
          onClick={() => onAddTab("✨")}
        >
          <Plus size={22} strokeWidth={2} aria-hidden="true" />
        </button>}
      </nav>

      {/* Native dialog handles Escape, focus containment and returning focus.
          별도 페이지 없이 목록을 열고 기존 워크스페이스를 선택합니다. */}
      <dialog
        id="mobile-workspace-sheet"
        ref={workspaceSheet}
        className="mobile-workspace-sheet"
        aria-labelledby="mobile-workspace-sheet-title"
        onClose={() => setSheetOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="mobile-workspace-sheet__content">
          <header className="mobile-workspace-sheet__header">
            <h2 id="mobile-workspace-sheet-title">Workspaces</h2>
            <button type="button" aria-label="Close workspaces" onClick={() => workspaceSheet.current?.close()}>
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <ul className="mobile-workspace-sheet__list">
            {moreTabs.map((tab) => (
              <li key={tab.id}>
                <button
                  type="button"
                  aria-current={tab.id === activeTabId ? "page" : undefined}
                  onClick={() => {
                    workspaceSheet.current?.close();
                    onSelectTab(tab.id);
                  }}
                >
                  <WorkspaceTabIcon tabId={tab.id} icon={tab.iconByTheme?.[theme] ?? tab.icon} theme={theme} mobile />
                  <span className="mobile-workspace-sheet__label">{tab.label}</span>
                  {tab.id === activeTabId && <Check size={16} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>

      {pickerTarget && targetTab && (
        <WorkspaceIconPicker
          value={targetTab?.iconByTheme?.[theme] ?? targetTab?.icon ?? "✨"}
          draftValue={targetTab && (draftIcons[targetTab.id]?.applyToAllThemes || draftIcons[targetTab.id]?.theme === theme)
            ? draftIcons[targetTab.id]?.icon
            : undefined}
          initialApplyToAllThemes={targetTab ? draftIcons[targetTab.id]?.applyToAllThemes : false}
          canApply={Object.keys(draftIcons).length > 0}
          theme={theme}
          contextLabel={`${targetTab.label} 아이콘 변경`}
          showThemeScope
          saveLabel="적용"
          onSave={saveIcon}
          onPreview={stageIcon}
          onCancel={cancelPicker}
        />
      )}
    </div>
  );
};
