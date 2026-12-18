/**
 * [Figma Mapping] Mobile Web / Header + Scroll Area + Bottom Navigation
 * App owns actions/providers; this shell only arranges their entry points.
 * Styles: styles/responsive/mobile-app-shell.css. / 모바일 웹 전용이며 Tauri에는 렌더링하지 않습니다.
 */
import { Check, Inbox, Pencil, Search, Settings, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { DashboardTab, WorkspaceTabIconChange } from "../../types/workspace";
import { MobileNavigation } from "./MobileNavigation";

export const MobileLayout = ({
  tabs,
  activeTabId,
  onSelectTab,
  onOpenSearch,
  onOpenQuickCapture,
  onOpenSettings,
  onAddTab,
  onRenameTab,
  onChangeTabIcons,
  onRemoveTab,
  editMode,
  onToggleEditMode,
  children,
}: {
  tabs: DashboardTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onOpenSearch: () => void;
  onOpenQuickCapture: () => void;
  onOpenSettings: () => void;
  onAddTab: (icon: string) => void;
  onRenameTab: (tabId: string, label: string) => void;
  onChangeTabIcons: (changes: WorkspaceTabIconChange[]) => void;
  onRemoveTab: (tabId: string) => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  children: ReactNode;
}) => {
  const scroller = useRef<HTMLDivElement>(null);
  const workspaceScrollPositions = useRef(new Map<string, number>());
  const cancelLabelCommit = useRef(false);
  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const label = activeTab?.label ?? "Glassday";
  const [draftLabel, setDraftLabel] = useState(label);
  /* 탭이나 이름이 바뀌면 편집 초안을 렌더 중에 바로 맞춘다 (effect 로 다시 그리지 않음) */
  const labelKey = `${activeTabId}\u0000${label}`;
  const [draftLabelKey, setDraftLabelKey] = useState(labelKey);
  if (draftLabelKey !== labelKey) {
    setDraftLabelKey(labelKey);
    setDraftLabel(label);
  }

  useLayoutEffect(() => {
    const active = document.activeElement;
    /* Keep the focused editor visible after a layout change. Otherwise return
       to the last position in this workspace before drawing the next frame.
       편집 중인 입력을 우선하고, 다시 연 작업공간은 보던 위치를 복원합니다. */
    if (active instanceof HTMLElement && scroller.current?.contains(active)) {
      active.scrollIntoView({ block: "nearest" });
    } else {
      scroller.current?.scrollTo({ top: workspaceScrollPositions.current.get(activeTabId) ?? 0 });
    }
  }, [activeTabId]);

  const saveTabLabel = () => {
    if (cancelLabelCommit.current) {
      cancelLabelCommit.current = false;
      return;
    }
    /* 기본 탭(locked: Home·Career·Study·Memo)도 이름은 바꿀 수 있다. locked 는 "삭제 불가"만 뜻한다.
       데스크톱 사이드바(WorkspaceTabsNav.tsx)와 같은 규칙 — 예전엔 여기서 막혀서 모바일 Home 이름이 안 바뀌었다. */
    if (!activeTab) return;
    onRenameTab(activeTab.id, draftLabel.trim() || "New Tab");
  };

  return (
    <div className="mobile-layout" data-runtime="web" data-display-layout="mobile">
      {/* Use the same theme-owned wallpaper layer as the desktop/laptop shell.
          It is absolutely positioned so it does not become a grid row. */}
      <div className="mobile-background bg-glass-gradient" aria-hidden="true" />
      <header className="mobile-header">
        <div className="mobile-heading">
          <span>Glassday</span>
          {editMode && activeTab ? (
            <div className="mobile-heading-edit-row">
              {/* 모바일 상단 제목 편집 모드(연필 버튼 → editMode).
                  화면 읽기 프로그램/툴팁 문구는 앱 언어(영어)로 통일한다. */}
              <input
                className="mobile-heading-name-input"
                value={draftLabel}
                aria-label="Rename workspace"
                onChange={(event) => setDraftLabel(event.target.value)}
                onBlur={saveTabLabel}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  } else if (event.key === "Escape") {
                    cancelLabelCommit.current = true;
                    setDraftLabel(label);
                    event.currentTarget.blur();
                  }
                }}
              />
              {/* 휴지통은 기본 탭(locked)에서는 숨긴다 — 기본 탭은 지울 수 없다. */}
              {!activeTab.locked && <button
                type="button"
                className="mobile-heading-delete"
                title="Delete tab"
                aria-label={`Delete ${label} tab`}
                onClick={() => onRemoveTab(activeTab.id)}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>}
            </div>
          ) : (
            <h1>{label}</h1>
          )}
        </div>
        <div className="mobile-header-actions">
          <button type="button" aria-label="Search Glassday" title="Search" onClick={onOpenSearch}><Search size={19} /></button>
          <button type="button" aria-label="Quick Capture" title="Quick Capture" onClick={onOpenQuickCapture}><Inbox size={19} /></button>
          <button
            type="button"
            aria-label={editMode ? "Finish workspace editing" : "Edit workspace"}
            title={editMode ? "Done" : "Edit workspace"}
            aria-pressed={editMode}
            onClick={onToggleEditMode}
          >
            {editMode ? <Check size={19} /> : <Pencil size={18} />}
          </button>
          <button type="button" aria-label="Open settings" title="Settings" onClick={onOpenSettings}><Settings size={19} /></button>
        </div>
      </header>
      <div
        ref={scroller}
        className="mobile-main"
        role="main"
        aria-label={`${label} workspace`}
        onScroll={(event) => workspaceScrollPositions.current.set(activeTabId, event.currentTarget.scrollTop)}
      >
        {children}
      </div>
      <MobileNavigation
        tabs={tabs}
        activeTabId={activeTabId}
        onSelectTab={onSelectTab}
        onAddTab={onAddTab}
        onChangeTabIcons={onChangeTabIcons}
        editMode={editMode}
      />
    </div>
  );
};
