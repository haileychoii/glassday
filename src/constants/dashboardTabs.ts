/**
 * ============================================================
 * [Figma Mapping] Dashboard / Default Workspace Tabs
 * ============================================================
 *
 * 역할:
 * - Home, Career, Study, Memo, Life Workspace의 기본 Widget 구성을 정의한다.
 * - 각 Tab은 같은 widgetId라도 Wide/Laptop layout 복사본을 따로 가진다.
 *
 * 연결 관계:
 * - State/Persistence: `src/hooks/useDashboardTabs.ts`
 * - Navigation: `src/components/layout/WorkspaceTabsNav.tsx`
 * - Renderer: `src/components/grid/DashboardGrid.tsx`
 * - Coordinate source: `src/components/grid/gridDefaults.ts`
 *
 * Figma 구조:
 * - 각 기본 Tab은 Figma Page 또는 Section으로 대응할 수 있다.
 * - Widget Component 자체는 공유하고 Tab별로 instance 배치만 다르게 둔다.
 * ============================================================
 */
import type {
  DashboardModeLayouts,
  DashboardLayoutMode,
  DashboardTab,
  GridLayoutItem,
  Layouts,
  WidgetId,
} from "../types/workspace";
import { defaultLayoutsByMode } from "../components/grid/gridDefaults";

const cloneLayoutItem = (item: GridLayoutItem): GridLayoutItem => ({
  ...item,
});

const pickLayouts = (
  layoutMode: DashboardLayoutMode,
  widgetIds: WidgetId[]
): Layouts => {
  const pickedLayouts = Object.entries(defaultLayoutsByMode[layoutMode]).map(
    ([breakpoint, layouts]) => {
      const pickedItems = layouts
        .filter((item: GridLayoutItem) => widgetIds.includes(item.i))
        .map(cloneLayoutItem);

      return [breakpoint, pickedItems];
    }
  );

  return Object.fromEntries(pickedLayouts) as Layouts;
};

const cloneLayouts = (layouts: Layouts): Layouts => {
  return Object.fromEntries(
    Object.entries(layouts).map(([breakpoint, items]) => [
      breakpoint,
      items.map(cloneLayoutItem),
    ])
  ) as Layouts;
};

/* 각 Workspace가 필요한 widgetId만 기본 Grid에서 골라 독립 layout 사본을 만든다. */
const buildModeLayouts = (widgetIds: WidgetId[]): DashboardModeLayouts => {
  const wideLayouts = pickLayouts("wide", widgetIds);
  const laptopLayouts = pickLayouts("laptop", widgetIds);

  return {
    wide: wideLayouts,
    laptop: cloneLayouts(laptopLayouts),
  };
};

const homeWidgetIds: WidgetId[] = [
  "today",
  "calendar",
];

const careerWidgetIds: WidgetId[] = [
  "career",
];

const studyWidgetIds: WidgetId[] = [
  "study",
];

const memoWidgetIds: WidgetId[] = [
  "memo",
];

/* Diary is its own workspace surface, not a stack of dashboard widgets. */
const diaryWidgetIds: WidgetId[] = [];

/** 처음 열었을 때 각 Workspace에 표시할 기본 구성. */
export const defaultDashboardTabs: DashboardTab[] = [
  {
    id: "home",
    label: "Home",
    icon: "🏠",
    widgetIds: homeWidgetIds,
    layouts: buildModeLayouts(homeWidgetIds),
    locked: true,
  },
  {
    id: "career",
    label: "Career",
    icon: "💼",
    widgetIds: careerWidgetIds,
    layouts: buildModeLayouts(careerWidgetIds),
    locked: true,
  },
  {
    id: "study",
    label: "Study",
    icon: "📚",
    widgetIds: studyWidgetIds,
    layouts: buildModeLayouts(studyWidgetIds),
    locked: true,
  },
  {
    id: "memo",
    label: "Memo",
    icon: "🌿",
    widgetIds: memoWidgetIds,
    layouts: buildModeLayouts(memoWidgetIds),
    locked: true,
  },
  {
    id: "life",
    label: "Diary",
    icon: "📔",
    widgetIds: diaryWidgetIds,
    layouts: buildModeLayouts(diaryWidgetIds),
    locked: false,
  },
];

/** 기본 Diary 탭인지: 고유 id("life", 예전 저장본은 "diary")로만 판단한다.
    탭 이름은 사용자가 바꿀 수 있어서 판단 기준으로 쓰지 않는다.
    사용처: src/components/grid/DashboardGrid.tsx, src/components/mobile/MobileDashboard.tsx */
export const isDiaryTabId = (tabId: string) => tabId === "life" || tabId === "diary";
