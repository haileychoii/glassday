/**
 * ============================================================
 * [Figma Mapping] Widget Registry Metadata
 * ============================================================
 *
 * 역할:
 * - widgetId별 사용자 표시 이름, 설명, 분류, 추천 크기를 정의한다.
 * - DashboardGrid의 Widget Picker가 이 metadata를 읽는다.
 *
 * 실제 Component 연결:
 * - `src/components/grid/DashboardGrid.tsx#widgetMap`
 *
 * Layout 연결:
 * - `src/components/grid/gridDefaults.ts`의 각 `i`
 * - `src/constants/dashboardTabs.ts`의 각 `widgetIds`
 *
 * 수정 주의:
 * - id 변경은 localStorage에 저장된 Tab/Grid layout과의 연결을 끊는다.
 * - 새 위젯은 Registry만 추가해서 렌더링되지 않으며 Component map과 layout도 필요하다.
 * ============================================================
 */
import type { WidgetId, WidgetMeta } from "../types/workspace";

/** Figma Asset Panel의 Widget Component 목록과 대응하는 표시 metadata. */
export const widgetRegistry: Record<WidgetId, WidgetMeta> = {
  today: {
    id: "today",
    label: "Today Focus",
    description: "Today's most important things",
    category: "home",
    defaultSize: "small",
  },
  alerts: {
    id: "alerts",
    label: "Alert Center",
    description: "Deadlines, events and missing-entry alerts",
    category: "home",
    defaultSize: "small",
  },
  calendar: {
    id: "calendar",
    label: "Calendar",
    description: "Events and application periods",
    category: "home",
    defaultSize: "wide",
  },
  career: {
    id: "career",
    label: "Career",
    description: "Job applications",
    category: "career",
    defaultSize: "large",
  },
  study: {
    id: "study",
    label: "Study Planner",
    description: "Study log and goals",
    category: "study",
    defaultSize: "large",
  },
  timer: {
    id: "timer",
    label: "Timer",
    description: "Pomodoro and floating timer",
    category: "study",
    defaultSize: "small",
  },
  memo: {
    id: "memo",
    label: "Memo",
    description: "Memo library",
    category: "memo",
    defaultSize: "wide",
  },
  journal: {
    id: "journal",
    label: "Daily Journal",
    description: "Today's tasks, work log, reflection",
    category: "life",
    defaultSize: "large",
  },
  habitTracker: {
    id: "habitTracker",
    label: "Habit Tracker",
    description: "Daily habits and streaks",
    category: "life",
    defaultSize: "medium",
  },
  money: {
    id: "money",
    label: "Money",
    description: "Income and goals",
    category: "money",
    defaultSize: "small",
  },
  mood: {
    id: "mood",
    label: "Mood",
    description: "Energy / stress",
    category: "life",
    defaultSize: "small",
  },
};

export const allWidgetIds = Object.keys(widgetRegistry) as WidgetId[];
