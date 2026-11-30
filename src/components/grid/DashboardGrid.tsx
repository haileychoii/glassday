/**
 * ============================================================
 * [Figma Mapping] Dashboard / 16-Column Widget Grid
 * ============================================================
 *
 * 화면 역할:
 * - active DashboardTab의 widgetId를 실제 Widget Component로 변환해 배치한다.
 * - Edit mode에서 선택, drag, 8방향 resize, 충돌 후 세로 reflow를 처리한다.
 *
 * 렌더링 위치:
 * - Parent: `src/App.tsx` → `AppShell.tsx`의 Main Scroll Container
 * - Registry metadata: `src/constants/widgets.ts`
 * - Component instances: ../widgets/WidgetRenderer.tsx
 * - Default layout: `src/components/grid/gridDefaults.ts`
 * - Persisted layout: `src/hooks/useDashboardTabs.ts`
 *
 * Grid 연결:
 * - Library: `react-grid-layout`
 * - Breakpoints: lg 980 / md 620 / sm 0
 * - 모든 breakpoint: 16 columns
 * - Wide와 Laptop은 rowHeight/gap 및 저장 layout이 서로 분리된다.
 *
 * 스타일 연결:
 * - `src/styles/dashboard-grid.css`
 * - `src/styles/layout-modes.css`, `responsive.css`, `overrides.css`
 *
 * Figma 구조:
 * - Dashboard Canvas / 16-column Layout Grid
 * - Widget Instance / Component instance
 * - Edit Overlay / Selected · Collision Variants
 * ============================================================
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpToLine } from "lucide-react";
import type {
  ComponentType,
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { Responsive } from "react-grid-layout/legacy";

import type {
  DashboardLayoutMode,
  DashboardTab,
  GridLayoutItem,
  Layouts,
  WidgetId,
  WidgetMeta,
} from "../../types/workspace";

import { WidgetSlot } from "../widgets/WidgetSlot";
import { DiaryWorkspace } from "../widgets/DiaryWorkspace";

import { defaultLayoutsByMode } from "./gridDefaults";
import { allWidgetIds, widgetRegistry } from "../../constants/widgets";

import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

const ResponsiveGridLayout = Responsive as unknown as ComponentType<
  Record<string, unknown>
>;

const safeWidgetRegistry = widgetRegistry as Record<string, WidgetMeta>;

/*
 * Focused workspace profiles
 * EN: Each built-in tab has a short everyday view. Edit mode still exposes
 * every saved widget, so this is a presentation filter rather than deletion.
 * KO: 기본 탭은 자주 보는 핵심 위젯만 평소에 보여준다. 편집 모드에서는
 * 저장된 위젯을 전부 다시 보여주므로 데이터나 배치를 삭제하지 않는다.
 */
const FOCUSED_WIDGETS_BY_TAB: Record<string, WidgetId[]> = {
  home: ["today", "calendar", "memo"],
  career: ["career", "calendar"],
  study: ["study", "timer", "calendar"],
  memo: ["memo", "journal"],
  life: ["habitTracker", "mood", "money", "calendar"],
};

/*
 * View-mode height presets keep the dashboard scannable without changing the
 * user's saved edit layout. Long content continues inside the widget body.
 * / 보기 모드 전용 높이이며, 편집 모드의 저장 배치에는 영향을 주지 않는다.
 */
const COMPACT_HEIGHTS_BY_TAB: Record<string, Partial<Record<WidgetId, number>>> = {
  home: { today: 4, calendar: 6, memo: 7 },
  career: { career: 8, calendar: 7 },
  study: { study: 9, timer: 6, calendar: 7 },
  life: { habitTracker: 7, mood: 6, money: 6, calendar: 7 },
};

type Breakpoint = "lg" | "md" | "sm";

type DashboardGridProps = {
  /** true이면 저장 전 draft layout에서 move/resize handle과 picker를 표시한다. */
  editMode: boolean;
  /** 동일 Tab의 Wide/Laptop layout 중 현재 사용할 좌표 집합을 선택한다. */
  layoutMode: DashboardLayoutMode;
  /** widgetIds와 mode별 layouts를 함께 가진 현재 Workspace. */
  activeTab: DashboardTab;
  /** drag/resize가 끝난 layout을 useDashboardTabs 저장 계층으로 전달한다. */
  onLayoutsChange: (mode: DashboardLayoutMode, layouts: Layouts) => void;
  onAddWidget: (widgetId: WidgetId) => void;
  onRemoveWidget: (widgetId: WidgetId) => void;
  onEditValidationChange?: (state: {
    hasCollision: boolean;
    collidingWidgetIds: WidgetId[];
  }) => void;
};

/* Grid Contract:
   CSS breakpoint와 별개인 react-grid-layout 내부 폭 기준이다. Figma에서
   Desktop/Compact grid Variant를 만들 때 이 세 폭을 기준으로 확인한다. */
const BREAKPOINTS: Record<Breakpoint, number> = {
  lg: 980,
  md: 620,
  sm: 0,
};

const GRID_COLS: Record<Breakpoint, number> = {
  lg: 16,
  md: 16,
  sm: 16,
};

const INITIAL_VISIBLE_ROWS = 16;

const RESIZE_HANDLES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const;

const WIDGET_LAYOUT_CONSTRAINTS: Partial<
  Record<WidgetId, Pick<GridLayoutItem, "minH" | "minW">>
> = {
  calendar: {
    // Calendar rows now compress further, so the widget can stay usable
    // even when the user shortens it in laptop mode.
    minH: 9,
    minW: 5,
  },
};

type ResizeHandle = (typeof RESIZE_HANDLES)[number];

type EditInteraction = {
  mode: "move" | "resize";
  inputKind: "pointer" | "mouse";
  widgetId: WidgetId;
  breakpoint: Breakpoint;
  handle?: ResizeHandle;
  startClientX: number;
  startClientY: number;
  startItem: GridLayoutItem;
  startLayouts: Layouts;
  lastLayouts: Layouts;
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const isGridLayoutItem = (value: unknown): value is GridLayoutItem => {
  if (!isRecord(value)) return false;

  return (
    typeof value.i === "string" &&
    typeof value.x === "number" &&
    typeof value.y === "number" &&
    typeof value.w === "number" &&
    typeof value.h === "number"
  );
};

const normalizeLayoutItem = (item: GridLayoutItem): GridLayoutItem => {
  const constraints = WIDGET_LAYOUT_CONSTRAINTS[item.i as WidgetId] ?? {};
  const minWidth = Math.max(2, constraints.minW ?? item.minW ?? 2);
  const minHeight = Math.max(3, constraints.minH ?? item.minH ?? 3);
  const safeWidth = Math.max(minWidth, Math.min(item.w || 4, 16));
  const safeX = Math.max(0, Math.min(item.x || 0, 16 - safeWidth));

  return {
    ...item,
    ...constraints,
    i: item.i,
    x: safeX,
    // Never let an auto-placement sentinel (Infinity) escape into saved/edit
    // coordinates. Manual pointer math needs a finite starting row.
    y: Number.isFinite(item.y) ? Math.max(0, item.y) : 0,
    w: safeWidth,
    h: Math.max(minHeight, item.h || 5),
  };
};

const toLayoutArray = (value: unknown): GridLayoutItem[] => {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item: unknown): item is GridLayoutItem => isGridLayoutItem(item))
    .map((item) => normalizeLayoutItem(item));
};

const getDefaultLayoutForWidget = (
  layoutMode: DashboardLayoutMode,
  widgetId: WidgetId,
  breakpoint: Breakpoint,
  index: number
): GridLayoutItem => {
  const layouts = defaultLayoutsByMode[layoutMode] as Partial<Layouts>;

  const defaultItem =
    layouts[breakpoint]?.find((item) => item.i === widgetId) ??
    layouts.lg?.find((item) => item.i === widgetId);

  if (defaultItem) {
    return normalizeLayoutItem(defaultItem);
  }

  return {
    i: widgetId,
    x: breakpoint === "sm" ? 0 : (index * 4) % 16,
    y: Infinity,
    w: breakpoint === "sm" ? 16 : 8,
    h: 8,
  };
};

const ensureLayoutForWidgets = (
  layout: unknown,
  widgetIds: WidgetId[],
  breakpoint: Breakpoint,
  layoutMode: DashboardLayoutMode
): GridLayoutItem[] => {
  const safeLayout = toLayoutArray(layout);
  const filteredLayout = safeLayout.filter((item) =>
    widgetIds.includes(item.i as WidgetId)
  );
  const existingIds = new Set(filteredLayout.map((item) => item.i));

  let nextFreeRow = filteredLayout.reduce((bottom, item) => {
    return Number.isFinite(item.y) ? Math.max(bottom, item.y + item.h) : bottom;
  }, 0);
  const missingLayout = widgetIds
    .filter((widgetId) => !existingIds.has(widgetId))
    .map((widgetId, index) => {
      const item = getDefaultLayoutForWidget(
        layoutMode,
        widgetId,
        breakpoint,
        index
      );
      if (Number.isFinite(item.y)) {
        nextFreeRow = Math.max(nextFreeRow, item.y + item.h);
        return item;
      }

      const placed = { ...item, y: nextFreeRow };
      nextFreeRow += Math.max(placed.h, 3);
      return placed;
    });

  return [...filteredLayout, ...missingLayout];
};

const ensureResponsiveLayouts = (
  layouts: unknown,
  widgetIds: WidgetId[],
  layoutMode: DashboardLayoutMode
): Layouts => {
  const source = layouts && typeof layouts === "object" ? layouts : {};
  const sourceLayouts = source as Partial<Layouts>;

  return {
    lg: ensureLayoutForWidgets(sourceLayouts.lg, widgetIds, "lg", layoutMode),
    md: ensureLayoutForWidgets(sourceLayouts.md, widgetIds, "md", layoutMode),
    sm: ensureLayoutForWidgets(sourceLayouts.sm, widgetIds, "sm", layoutMode),
  };
};

const isOverlapping = (a: GridLayoutItem, b: GridLayoutItem) => {
  const aLeft = a.x;
  const aRight = a.x + a.w;
  const aTop = a.y;
  const aBottom = a.y + a.h;
  const bLeft = b.x;
  const bRight = b.x + b.w;
  const bTop = b.y;
  const bBottom = b.y + b.h;

  return aLeft < bRight && aRight > bLeft && aTop < bBottom && aBottom > bTop;
};

const getCollidingWidgetIds = (layout: GridLayoutItem[]): WidgetId[] => {
  const collided = new Set<WidgetId>();

  for (let i = 0; i < layout.length; i += 1) {
    for (let j = i + 1; j < layout.length; j += 1) {
      const first = layout[i];
      const second = layout[j];

      if (!first || !second) continue;

      if (isOverlapping(first, second)) {
        collided.add(first.i as WidgetId);
        collided.add(second.i as WidgetId);
      }
    }
  }

  return [...collided];
};

const stackCollidingLayout = (layout: GridLayoutItem[]): GridLayoutItem[] => {
  const placed: GridLayoutItem[] = [];
  const orderedLayout = [...layout].sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y;
    if (a.x !== b.x) return a.x - b.x;
    return a.i.localeCompare(b.i);
  });

  orderedLayout.forEach((sourceItem) => {
    const item = { ...sourceItem };
    let moved = true;

    while (moved) {
      moved = false;

      placed.forEach((placedItem) => {
        if (isOverlapping(item, placedItem)) {
          item.y = placedItem.y + placedItem.h;
          moved = true;
        }
      });
    }

    placed.push(item);
  });

  return placed;
};

/**
 * Pack a focused view in configured widget order.
 *
 * The old layout keeps the original y coordinates, which leaves large empty
 * vertical gaps after we hide secondary widgets. This helper resets only the
 * view copy to the top and lets the existing collision logic stack same-column
 * widgets naturally.
 */
const stackLayoutInOrder = (
  layout: GridLayoutItem[],
  order: WidgetId[]
): GridLayoutItem[] => {
  const orderIndex = new Map(order.map((widgetId, index) => [widgetId, index]));
  const placed: GridLayoutItem[] = [];

  [...layout]
    .sort((a, b) => {
      const aIndex = orderIndex.get(a.i as WidgetId) ?? order.length;
      const bIndex = orderIndex.get(b.i as WidgetId) ?? order.length;
      return aIndex - bIndex || a.x - b.x;
    })
    .forEach((sourceItem) => {
      const item = { ...sourceItem, y: 0 };
      let moved = true;

      while (moved) {
        moved = false;
        placed.forEach((placedItem) => {
          if (isOverlapping(item, placedItem)) {
            item.y = placedItem.y + placedItem.h;
            moved = true;
          }
        });
      }

      placed.push(item);
    });

  return placed;
};

/** Create a compact view-only copy; persisted layouts remain untouched. */
const createCompactFocusedLayouts = (
  layouts: Layouts,
  tabId: string,
  widgetIds: WidgetId[]
): Layouts => {
  const heights = COMPACT_HEIGHTS_BY_TAB[tabId] ?? {};

  return Object.fromEntries(
    Object.entries(layouts).map(([breakpoint, items]) => {
      const compactItems = items
        .filter((item) => widgetIds.includes(item.i as WidgetId))
        .map((item) => {
          const widgetId = item.i as WidgetId;
          const compactHeight = heights[widgetId];

          return compactHeight
            ? { ...item, h: Math.max(item.minH ?? 3, compactHeight), y: 0 }
            : { ...item, y: 0 };
        });

      return [breakpoint, stackLayoutInOrder(compactItems, widgetIds)];
    })
  ) as Layouts;
};

const stackResponsiveLayouts = (layouts: Layouts): Layouts => ({
  lg: stackCollidingLayout(layouts.lg),
  md: stackCollidingLayout(layouts.md),
  sm: stackCollidingLayout(layouts.sm),
});

const stackLayoutWithPriority = (
  layout: GridLayoutItem[],
  priorityItemId: string
): GridLayoutItem[] => {
  const placed: GridLayoutItem[] = [];
  const priorityItem = layout.find((item) => item.i === priorityItemId);
  const remainingItems = layout
    .filter((item) => item.i !== priorityItemId)
    .sort((a, b) => {
      if (a.y !== b.y) return a.y - b.y;
      if (a.x !== b.x) return a.x - b.x;
      return a.i.localeCompare(b.i);
    });
  const orderedItems = priorityItem ? [priorityItem, ...remainingItems] : remainingItems;

  orderedItems.forEach((sourceItem) => {
    const item = { ...sourceItem };
    let moved = true;

    while (moved) {
      moved = false;

      placed.forEach((placedItem) => {
        if (isOverlapping(item, placedItem)) {
          item.y = placedItem.y + placedItem.h;
          moved = true;
        }
      });
    }

    placed.push(item);
  });

  return placed;
};

const clamp = (value: number, min: number, max: number) => {
  return Math.max(min, Math.min(value, max));
};

const normalizeLayoutItemForCols = (
  item: GridLayoutItem,
  cols: number
): GridLayoutItem => {
  const constraints = WIDGET_LAYOUT_CONSTRAINTS[item.i as WidgetId] ?? {};
  const minWidth = Math.max(2, constraints.minW ?? item.minW ?? 2);
  const minHeight = Math.max(3, constraints.minH ?? item.minH ?? 3);
  const safeWidth = clamp(item.w, Math.min(minWidth, cols), cols);
  const safeX = clamp(item.x, 0, cols - safeWidth);

  return {
    ...item,
    ...constraints,
    x: safeX,
    y: Math.max(0, item.y),
    w: safeWidth,
    h: Math.max(minHeight, item.h),
  };
};

const replaceLayoutItem = (
  layout: GridLayoutItem[],
  nextItem: GridLayoutItem,
  cols: number
) => {
  const normalizedItem = normalizeLayoutItemForCols(nextItem, cols);

  return layout.map((item) =>
    item.i === normalizedItem.i ? normalizedItem : item
  );
};

/**
 * DashboardGrid
 *
 * Figma Component: `Dashboard Grid`.
 * Variants: `View / Edit`, `Wide / Laptop`, `lg / md / sm`.
 * 위젯 내부 반응형은 각 Widget CSS의 container query가 담당하고, 이 파일은
 * 위젯 Frame의 위치와 크기만 결정한다.
 */
export const DashboardGrid = ({
  editMode,
  layoutMode,
  activeTab,
  onLayoutsChange,
  onAddWidget,
  onRemoveWidget,
  onEditValidationChange,
}: DashboardGridProps) => {
  const gridWidthRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<EditInteraction | null>(null);
  const [width, setWidth] = useState(1200);
  const [currentBreakpoint, setCurrentBreakpoint] =
    useState<Breakpoint>("lg");
  const [selectedWidgetId, setSelectedWidgetId] = useState<WidgetId | null>(
    null
  );
  const [draftLayouts, setDraftLayouts] = useState<Layouts | null>(null);

  useEffect(() => {
    if (!gridWidthRef.current) return;

    const updateWidth = () => {
      if (!gridWidthRef.current) return;
      const nextWidth = gridWidthRef.current.getBoundingClientRect().width;
      setWidth(Math.max(280, Math.floor(nextWidth)));
    };

    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(gridWidthRef.current);
    window.addEventListener("resize", updateWidth);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateWidth);
    };
  }, []);

  const activeWidgetIds = useMemo<WidgetId[]>(() => {
    const configuredIds = Array.isArray(activeTab.widgetIds)
      ? activeTab.widgetIds
      : [];
    const focusedIds = FOCUSED_WIDGETS_BY_TAB[activeTab.id];

    /* Custom tabs keep their full list; only built-in workspaces use profiles. */
    if (editMode || !focusedIds) {
      return configuredIds;
    }

    return configuredIds.filter((widgetId) => focusedIds.includes(widgetId));
  }, [activeTab.id, activeTab.widgetIds, editMode]);
  // Layout mode changes the dashboard canvas, not each widget's spacing scale.
  // Keep row rhythm and inter-widget gutters identical in Wide and Laptop;
  // each widget's own container query handles a narrow or portrait-shaped cell.
  const rowHeight = 52;
  const gridGap = 14;

  const responsiveLayouts = useMemo<Layouts>(() => {
    return ensureResponsiveLayouts(
      activeTab.layouts[layoutMode],
      activeWidgetIds,
      layoutMode
    );
  }, [activeTab.layouts, activeWidgetIds, layoutMode]);

  const displayedLayouts = useMemo<Layouts>(() => {
    if (editMode && draftLayouts) {
      return draftLayouts;
    }

    if (editMode) {
      return responsiveLayouts;
    }

    const focusedIds = FOCUSED_WIDGETS_BY_TAB[activeTab.id];

    /* Built-in tabs get a compact view; custom tabs keep their own layout. */
    return focusedIds
      ? createCompactFocusedLayouts(
          responsiveLayouts,
          activeTab.id,
          activeWidgetIds
        )
      : stackResponsiveLayouts(responsiveLayouts);
  }, [
    activeTab.id,
    activeWidgetIds,
    draftLayouts,
    editMode,
    responsiveLayouts,
  ]);

  const editLayout = useMemo<GridLayoutItem[]>(() => {
    return responsiveLayouts[currentBreakpoint] ?? responsiveLayouts.lg ?? [];
  }, [responsiveLayouts, currentBreakpoint]);

  const isDiaryWorkspace = !editMode && activeTab.id === "memo";

  const collidingWidgetIds = useMemo<WidgetId[]>(() => {
    return editMode ? getCollidingWidgetIds(editLayout) : [];
  }, [editMode, editLayout]);

  const collidingSet = useMemo(
    () => new Set<WidgetId>(collidingWidgetIds),
    [collidingWidgetIds]
  );

  const hiddenWidgetIds = useMemo<WidgetId[]>(() => {
    return (allWidgetIds as WidgetId[]).filter(
      (widgetId) => !activeWidgetIds.includes(widgetId)
    );
  }, [activeWidgetIds]);

  useEffect(() => {
    onEditValidationChange?.({
      hasCollision: collidingWidgetIds.length > 0,
      collidingWidgetIds,
    });
  }, [collidingWidgetIds, onEditValidationChange]);

  const getGridMetrics = useCallback(
    (breakpoint: Breakpoint) => {
      const cols = GRID_COLS[breakpoint];
      const columnWidth = (width - gridGap * (cols - 1)) / cols;

      return {
        cols,
        columnStep: columnWidth + gridGap,
        rowStep: rowHeight + gridGap,
      };
    },
    [gridGap, rowHeight, width]
  );

  const commitInteractionLayout = useCallback(
    (session: EditInteraction, clientX: number, clientY: number) => {
      const { cols, columnStep, rowStep } = getGridMetrics(session.breakpoint);
      const deltaColumns = Math.round(
        (clientX - session.startClientX) / columnStep
      );
      const deltaRows = Math.round(
        (clientY - session.startClientY) / rowStep
      );
      const startItem = session.startItem;
      let nextItem: GridLayoutItem = { ...startItem };

      if (session.mode === "move") {
        nextItem = {
          ...nextItem,
          x: clamp(startItem.x + deltaColumns, 0, cols - startItem.w),
          y: Math.max(0, startItem.y + deltaRows),
        };
      } else {
        const handle = session.handle ?? "se";
        let nextX = startItem.x;
        let nextY = startItem.y;
        let nextW = startItem.w;
        let nextH = startItem.h;
        const minWidth = startItem.minW ?? 2;
        const minHeight = startItem.minH ?? 3;

        if (handle.includes("e")) {
          nextW = clamp(
            startItem.w + deltaColumns,
            Math.min(minWidth, cols - startItem.x),
            cols - startItem.x
          );
        }

        if (handle.includes("s")) {
          nextH = Math.max(minHeight, startItem.h + deltaRows);
        }

      if (handle.includes("w")) {
        const maxLeftDelta = startItem.x;
        const maxRightDelta = startItem.w - minWidth;
        const leftDelta = clamp(deltaColumns, -maxLeftDelta, maxRightDelta);

        nextX = startItem.x + leftDelta;
        nextW = startItem.w - leftDelta;
      }

      if (handle.includes("n")) {
        const maxUpDelta = startItem.y;
        const maxDownDelta = startItem.h - minHeight;
        const topDelta = clamp(deltaRows, -maxUpDelta, maxDownDelta);

        nextY = startItem.y + topDelta;
        nextH = startItem.h - topDelta;
      }

      nextItem = {
        ...nextItem,
        x: nextX,
        y: nextY,
        w: nextW,
        h: nextH,
      };
    }

    const sourceLayout =
      session.startLayouts[session.breakpoint] ?? session.startLayouts.lg;
    const nextLayout = stackLayoutWithPriority(
      replaceLayoutItem(sourceLayout, nextItem, cols),
      session.widgetId
    );

    const nextLayouts = {
      ...session.startLayouts,
      [session.breakpoint]: nextLayout,
    };

    session.lastLayouts = nextLayouts;
      setDraftLayouts(nextLayouts);
    },
    [getGridMetrics]
  );

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const session = interactionRef.current;
      if (!session || session.inputKind !== "pointer") return;

      event.preventDefault();
      commitInteractionLayout(session, event.clientX, event.clientY);
    };

    const handleMouseMove = (event: MouseEvent) => {
      const session = interactionRef.current;
      if (!session || session.inputKind !== "mouse") return;

      event.preventDefault();
      commitInteractionLayout(session, event.clientX, event.clientY);
    };

    const finishInteraction = () => {
      const session = interactionRef.current;
      if (session) {
        onLayoutsChange(layoutMode, session.lastLayouts);
      }

      interactionRef.current = null;
      setDraftLayouts(null);
    };

    const handlePointerUp = () => {
      const session = interactionRef.current;
      if (!session || session.inputKind !== "pointer") return;
      finishInteraction();
    };

    const handleMouseUp = () => {
      const session = interactionRef.current;
      if (!session || session.inputKind !== "mouse") return;
      finishInteraction();
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [commitInteractionLayout, layoutMode, onLayoutsChange, width]);

  const continuePointerInteraction = (event: ReactPointerEvent<HTMLElement>) => {
    const session = interactionRef.current;
    if (!session || session.inputKind !== "pointer") return;

    event.preventDefault();
    commitInteractionLayout(session, event.clientX, event.clientY);
  };

  const continueMouseInteraction = (event: ReactMouseEvent<HTMLElement>) => {
    const session = interactionRef.current;
    if (!session || session.inputKind !== "mouse") return;

    event.preventDefault();
    commitInteractionLayout(session, event.clientX, event.clientY);
  };

  const startEditInteraction = (
    mode: EditInteraction["mode"],
    inputKind: EditInteraction["inputKind"],
    widgetId: WidgetId,
    clientX: number,
    clientY: number,
    handle?: ResizeHandle
  ) => {
    const layout = responsiveLayouts[currentBreakpoint] ?? responsiveLayouts.lg;
    const startItem = layout.find((item) => item.i === widgetId);
    if (!startItem) return;

    setSelectedWidgetId(widgetId);

    interactionRef.current = {
      mode,
      inputKind,
      widgetId,
      breakpoint: currentBreakpoint,
      handle,
      startClientX: clientX,
      startClientY: clientY,
      startItem: { ...startItem },
      startLayouts: responsiveLayouts,
      lastLayouts: responsiveLayouts,
    };

    setDraftLayouts(responsiveLayouts);
  };

  const beginEditInteraction = (
    mode: EditInteraction["mode"],
    widgetId: WidgetId,
    event: ReactPointerEvent<HTMLElement>,
    handle?: ResizeHandle
  ) => {
    if (!editMode) return;
    if (interactionRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    const layout = responsiveLayouts[currentBreakpoint] ?? responsiveLayouts.lg;
    const startItem = layout.find((item) => item.i === widgetId);
    if (!startItem) return;

    event.preventDefault();
    event.stopPropagation();

    startEditInteraction(
      mode,
      "pointer",
      widgetId,
      event.clientX,
      event.clientY,
      handle
    );
  };

  const beginMouseEditInteraction = (
    mode: EditInteraction["mode"],
    widgetId: WidgetId,
    event: ReactMouseEvent<HTMLElement>,
    handle?: ResizeHandle
  ) => {
    if (!editMode) return;
    if (interactionRef.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    startEditInteraction(
      mode,
      "mouse",
      widgetId,
      event.clientX,
      event.clientY,
      handle
    );
  };

  const canvasStyle = {
    "--gd-grid-row-height": `${rowHeight}px`,
    "--gd-grid-gap": `${gridGap}px`,
    "--gd-grid-min-height": `${
      INITIAL_VISIBLE_ROWS * rowHeight + (INITIAL_VISIBLE_ROWS - 1) * gridGap
    }px`,
  } as CSSProperties;

  /*
   * Diary is a focused workspace, not another long vertical dashboard.
   * This branch comes after every Hook call so changing tabs/edit mode never
   * changes the component's Hook order. Shared widget hosts keep their state.
   */
  if (isDiaryWorkspace) {
    return <DiaryWorkspace />;
  }

  return (
    <div
      className={["dashboard-tab-space", editMode ? "is-editing" : ""]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Figma Frame: Workspace Header / Edit mode에서만 시각적으로 사용 */}
      <div className="dashboard-tab-header">
        <div>
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-[0.18em]">
            Workspace
          </div>

          <h2 className="text-xl font-semibold tracking-tight">
            {activeTab.icon} {activeTab.label}
          </h2>
        </div>

        {editMode && (
          <div
            className={[
              "edit-status-pill",
              collidingWidgetIds.length > 0 ? "is-danger" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {collidingWidgetIds.length > 0
              ? "Rearranging widgets"
              : "16-column grid - move & resize"}
          </div>
        )}
      </div>

      {/* Figma Component: Widget Picker / Edit mode Variant */}
      {editMode && hiddenWidgetIds.length > 0 && (
        <div className="widget-picker-panel">
          <div className="text-xs font-bold text-muted-foreground">
            Add widgets
          </div>

          <div className="flex flex-wrap gap-2">
            {hiddenWidgetIds.map((widgetId) => {
              const widget = safeWidgetRegistry[widgetId];

              return (
                <button
                  key={widgetId}
                  type="button"
                  onClick={() => onAddWidget(widgetId)}
                  className="widget-picker-button"
                >
                  <strong>{widget?.label ?? widgetId}</strong>
                  <span>{widget?.description ?? "Add widget"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {editMode && (
        <div className="edit-grid-help">
          Drag any non-control area of a widget to move it. Drag an edge or
          corner to resize. Widgets reflow on the 16-column grid instead of
          overlapping.
        </div>
      )}

      {/* Figma Frame: 16-column Dashboard Canvas.
          Grid item의 좌표는 activeTab.layouts[layoutMode]에서 온다. */}
      <div
        ref={gridWidthRef}
        className={["dashboard-edit-canvas", editMode ? "is-editing" : ""]
          .filter(Boolean)
          .join(" ")}
        style={canvasStyle}
        onPointerMove={continuePointerInteraction}
        onMouseMove={continueMouseInteraction}
      >
        <ResponsiveGridLayout
          className="layout dashboard-rgl"
          layouts={displayedLayouts}
          breakpoints={BREAKPOINTS}
          cols={GRID_COLS}
          rowHeight={rowHeight}
          width={width}
          margin={[gridGap, gridGap]}
          containerPadding={[0, 0]}
          autoSize={true}
          isDraggable={false}
          isResizable={false}
          isBounded={false}
          compactType="vertical"
          preventCollision={false}
          allowOverlap={false}
          onBreakpointChange={(breakpoint: unknown) => {
            setCurrentBreakpoint(breakpoint as Breakpoint);
          }}
        >
          {activeWidgetIds.map((widgetId) => {
            const isSelected = editMode && selectedWidgetId === widgetId;
            const isColliding = collidingSet.has(widgetId);
            const widget = safeWidgetRegistry[widgetId];

            return (
              /* Figma Component Instance: Widget Frame / Selected-Collision Variants */
              <div
                key={widgetId}
                onPointerDownCapture={(event) => {
                  if (!editMode) return;
                  const target = event.target as HTMLElement;

                  if (
                    target.closest(".widget-remove-button") ||
                    target.closest(".react-resizable-handle")
                  ) {
                    return;
                  }

                  setSelectedWidgetId(widgetId);
                }}
                className={[
                  "dashboard-grid-item",
                  editMode ? "is-editing" : "",
                  isSelected ? "is-selected" : "",
                  isColliding ? "is-colliding" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {/* Edit Overlay: move surface, 8 resize handles, label, remove action */}
                {editMode && (
                  <>
                    <div
                      className="widget-move-surface"
                      aria-hidden="true"
                      onPointerDown={(event) =>
                        beginEditInteraction("move", widgetId, event)
                      }
                      onPointerMove={continuePointerInteraction}
                      onMouseDown={(event) =>
                        beginMouseEditInteraction("move", widgetId, event)
                      }
                      onMouseMove={continueMouseInteraction}
                    />

                    {RESIZE_HANDLES.map((handle) => (
                      <span
                        key={handle}
                        className={`react-resizable-handle react-resizable-handle-${handle}`}
                        aria-hidden="true"
                        onPointerDown={(event) =>
                          beginEditInteraction("resize", widgetId, event, handle)
                        }
                        onPointerMove={continuePointerInteraction}
                        onMouseDown={(event) =>
                          beginMouseEditInteraction(
                            "resize",
                            widgetId,
                            event,
                            handle
                          )
                        }
                        onMouseMove={continueMouseInteraction}
                      />
                    ))}

                    <div className="widget-edit-label">
                      {widget?.label ?? widgetId}
                    </div>

                    <button
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        const layout = responsiveLayouts[currentBreakpoint] ?? responsiveLayouts.lg;
                        const item = layout.find((entry) => entry.i === widgetId);
                        if (!item) return;
                        const nextItem = { ...item, x: 0, y: 0 };
                        const nextLayout = stackLayoutWithPriority(
                          replaceLayoutItem(layout, nextItem, GRID_COLS[currentBreakpoint]),
                          widgetId
                        );
                        onLayoutsChange(layoutMode, {
                          ...responsiveLayouts,
                          [currentBreakpoint]: nextLayout,
                        });
                      }}
                      className="widget-top-button"
                      aria-label={`Move ${widget?.label ?? widgetId} to top`}
                      title="맨 위로 배치"
                    >
                      <ArrowUpToLine size={15} aria-hidden="true" />
                      <span>맨 위</span>
                    </button>
                    <button
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemoveWidget(widgetId);
                      }}
                      className="widget-remove-button"
                      title="Remove widget"
                    >
                      x
                    </button>
                  </>
                )}

                {/* Shared instance remains mounted when this grid is replaced
                    by MobileDashboard. 기존 좌표와 Edit overlay는 그대로입니다. */}
                <WidgetSlot widgetId={widgetId} editMode={editMode} />
              </div>
            );
          })}
        </ResponsiveGridLayout>
      </div>

    </div>
  );
};
