/**
 * ============================================================
 * [Figma Mapping] Dashboard / Calendar Widget
 * ============================================================
 *
 * 화면 역할: Day/Week/Month 일정 보기와 Calendar Event 편집 Floating Window를 제공한다.
 * Career 일정은 DashboardDataContext를 통해 Career detail과 양방향 연결된다.
 *
 * 연결:
 * - Renderer: DashboardGrid (WidgetId: calendar)
 * - Data/Types: DashboardDataContext, src/types/dashboard.ts
 * - Child UI: MonthCalendar, WeekTimeline, EventColorPicker
 * - Floating shell: src/components/common/FloatingWindow.tsx
 * - Style: src/styles/widgets/calendar.css + theme/responsive overrides
 *
 * Figma 구조: Header, Date Toolbar, View Segmented Control, View Body, Sync Footer,
 * Event Floating Window. Variants: Day / Week / Month / Empty / Career Managed.
 * ============================================================
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { GlassCard } from "../glass/GlassCard";
import { FloatingWindow } from "../common/FloatingWindow";
import { cn } from "../../lib/utils";
import { useDashboardData } from "../../context/DashboardDataContext";
import {
  OPEN_CALENDAR_EVENT,
  type OpenCalendarEventDetail,
} from "../../constants/widgetNavigation";
import type { CalendarEvent, CalendarView } from "../../types/dashboard";
import {
  getEventColor,
  getPastelColorById,
  getRandomPastelEventColor,
} from "../../constants/colors";
import { EventColorPicker } from "./calendar/EventColorPicker";
import { MonthCalendar } from "./calendar/MonthCalendar";
import { WeekTimeline, type WeekBlockDraft } from "./calendar/WeekTimeline";
import { DayTimeline } from "./calendar/DayTimeline";
import {
  QuickAddPopover,
  type QuickAddDraft,
  type QuickAddRequest,
} from "./calendar/QuickAddPopover";
import {
  addDays,
  addMonths,
  eventTouchesDate,
  eventTouchesRange,
  formatEventTime,
  formatEventTimeForDate,
  getMonthDates,
  isMultiDayEvent,
  getWeekDates,
  sortEvents,
  toLocalDateInput,
} from "./calendar/calendarUtils";

const formatHeaderLabel = (selectedDate: string, view: CalendarView) => {
  const parsedDate = new Date(`${selectedDate}T00:00:00`);

  if (view === "day") {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(parsedDate);
  }

  if (view === "week") {
    const weekDates = getWeekDates(selectedDate);
    const start = new Date(`${weekDates[0]}T00:00:00`);
    const end = new Date(`${weekDates[6]}T00:00:00`);
    const rangeFormatter = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
    });
    const year = new Intl.DateTimeFormat("en-US", { year: "numeric" }).format(end);
    return `${rangeFormatter.format(start)} – ${rangeFormatter.format(end)}, ${year}`;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(parsedDate);
};

const formatCalendarSubtitle = (selectedDate: string) => {
  /* Header date label:
     Keep the dashboard subtitle compact for Pixel Desk and other dense themes.
     Korean: 위젯 타이틀 아래가 비지 않도록 날짜와 3글자 영문 요일을 표시한다. */
  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
  })
    .format(new Date(`${selectedDate}T00:00:00`))
    .toUpperCase();

  return `${selectedDate} · ${weekday.slice(0, 3)}`;
};

/* A 7-day time grid becomes comfortable once the widget has this much usable
   width. Keep the cutoff local to CalendarWidget: the dashboard grid still
   decides the actual size, and no other widget's responsive rules change. */
const CALENDAR_WEEK_VIEW_MIN_WIDTH = 760;

/* Wide-only helpers (month cell click-to-add, Day time grid + side panel) switch on
   at this widget width. Narrower widgets keep the compact list / agenda layouts.
   넓은 위젯 전용 기능(칸 눌러 바로 추가, 일간 시간표 + 오른쪽 목록)이 켜지는 위젯 너비. */
const CALENDAR_WIDE_FEATURES_MIN_WIDTH = 640;

type DashboardDataWithCareerDetail = ReturnType<typeof useDashboardData> & {
  openCareerDetail?: (id: string) => void;
};

/* Calendar widget keeps one shared data model for:
   - manual calendar events
   - career application windows mirrored into calendar view
   The wide/laptop modes only change presentation, not this data flow. */
/** Calendar view state와 선택된 event detail state를 함께 관리한다. */

/* 날짜 이동 줄 가운데 글자: "2026-12-13" → "Dec 13, 2026"
   - 달 이름은 3글자 약어(Dec)라 "December" 처럼 길게 늘어지지 않는다.
   - 요일은 바로 위 위젯 제목 아래 줄("2026-12-13 · SUN")에 이미 있으므로 뺐다.
   - 날짜 문자열을 그대로 쪼개 만들어 시간대 때문에 하루가 밀리는 일이 없다. */
const TOOLBAR_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatToolbarDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return `${TOOLBAR_MONTHS[month - 1]} ${day}, ${year}`;
};

export const CalendarWidget = () => {
  const dashboardData = useDashboardData() as DashboardDataWithCareerDetail;

  const {
    calendarEvents,
    addCalendarEvent,
    updateCalendarEvent,
    removeCalendarEvent,
    openCareerDetail,
  } = dashboardData;

  const [view, setView] = useState<CalendarView>("day");
  /* The frame element changes when the card moves into / out of the full-view portal,
     so we keep it in state and let the observer re-attach to the new element.
     전체 보기로 들어가거나 나올 때 카드가 다시 그려져 요소가 바뀌므로, state 로 들고 있다가
     관찰자(ResizeObserver)를 새 요소에 다시 붙인다. */
  const [calendarFrame, setCalendarFrame] = useState<HTMLDivElement | null>(null);
  const hasChosenViewRef = useRef(false);
  const [selectedDate, setSelectedDate] = useState(toLocalDateInput());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [weekEditMode, setWeekEditMode] = useState(false);
  const [isFullView, setIsFullView] = useState(false);
  /* Quick-add popover request (null = closed) and whether the widget is wide enough
     for the wide-only features. / 빠른 추가 창 요청(null 이면 닫힘)과 넓은 화면 여부. */
  const [quickAdd, setQuickAdd] = useState<QuickAddRequest | null>(null);
  const [isWideWidget, setIsWideWidget] = useState(false);

  useEffect(() => {
    if (!isFullView) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsFullView(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isFullView]);

  useEffect(() => {
    const frame = calendarFrame;
    if (!frame) return;

    /* Start compact calendars in Day view and expanded calendars in Week view.
       ResizeObserver watches the widget itself, not the browser viewport, so
       dragging the calendar wider updates this widget without affecting the
       rest of the dashboard. A manual Day/Week/Month choice always wins. */
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setIsWideWidget(entry.contentRect.width >= CALENDAR_WIDE_FEATURES_MIN_WIDTH);
      if (hasChosenViewRef.current) return;
      setView(
        entry.contentRect.width >= CALENDAR_WEEK_VIEW_MIN_WIDTH ? "week" : "day",
      );
    });

    observer.observe(frame);
    return () => observer.disconnect();
  }, [calendarFrame]);

  const editingEvent = editingId
    ? calendarEvents.find((event) => event.id === editingId) ?? null
    : null;

  useEffect(() => {
    const handleOpenCalendarEvent = (event: Event) => {
      const customEvent = event as CustomEvent<OpenCalendarEventDetail>;
      const eventId = customEvent.detail?.eventId;

      if (!eventId) return;

      const targetEvent = calendarEvents.find((item) => item.id === eventId);
      if (!targetEvent) return;

      setSelectedDate(targetEvent.startDate);
      setEditingId(targetEvent.id);
    };

    window.addEventListener(OPEN_CALENDAR_EVENT, handleOpenCalendarEvent);

    return () => {
      window.removeEventListener(OPEN_CALENDAR_EVENT, handleOpenCalendarEvent);
    };
  }, [calendarEvents]);

  const visibleEvents = useMemo(() => {
    // Normalize first so manual and career-synced events render through
    // the same card/timeline code path.
    const normalizedEvents = calendarEvents.map((event) => ({
      ...event,
      color: event.color || getPastelColorById(event.id),
    }));

    const sorted = sortEvents(normalizedEvents);

    if (view === "day") {
      return sorted.filter((event) => eventTouchesDate(event, selectedDate));
    }

    if (view === "week") {
      const weekDates = getWeekDates(selectedDate);

      return sorted.filter((event) =>
        eventTouchesRange(event, weekDates[0], weekDates[6])
      );
    }

    const monthInfo = getMonthDates(selectedDate);

    return sorted.filter((event) =>
      eventTouchesRange(event, monthInfo.firstDate, monthInfo.lastDate)
    );
  }, [calendarEvents, selectedDate, view]);

  const dayEvents = visibleEvents.filter((event) =>
    eventTouchesDate(event, selectedDate)
  );

  const goPrev = () => {
    if (view === "day") {
      setSelectedDate((prev) => addDays(prev, -1));
      return;
    }

    if (view === "week") {
      setSelectedDate((prev) => addDays(prev, -7));
      return;
    }

    setSelectedDate((prev) => addMonths(prev, -1));
  };

  const goNext = () => {
    if (view === "day") {
      setSelectedDate((prev) => addDays(prev, 1));
      return;
    }

    if (view === "week") {
      setSelectedDate((prev) => addDays(prev, 7));
      return;
    }

    setSelectedDate((prev) => addMonths(prev, 1));
  };

  const createManualEvent = () => {
    const eventId = `manual-${Date.now()}`;

    const newEvent = addCalendarEvent({
      id: eventId,
      title: "New Event",
      startDate: selectedDate,
      startTime: "09:00",
      endDate: selectedDate,
      endTime: "10:00",
      source: "manual",
      color: getRandomPastelEventColor(),
    });

    setEditingId(newEvent.id);
  };

  /* Quick add: save straight from the popover (title / time / memo / color), or hand the
     draft to the full editor. / 빠른 추가: 팝오버에서 바로 저장하거나, 자세히 편집으로 넘긴다. */
  const saveQuickAdd = (draft: QuickAddDraft, openEditor = false) => {
    const newEvent = addCalendarEvent({
      id: `manual-${Date.now()}`,
      title: draft.title,
      startDate: draft.startDate,
      startTime: draft.startTime,
      endDate: draft.endDate,
      endTime: draft.endTime,
      notes: draft.notes,
      source: "manual",
      color: draft.color,
    });
    setQuickAdd(null);
    setSelectedDate(draft.startDate);
    if (openEditor) setEditingId(newEvent.id);
  };

  const createManualEventFromWeekBlock = (draft: WeekBlockDraft) => {
    /*
     * Week quick-draw bridge:
     * The WeekTimeline only knows about visual slot selection. CalendarWidget
     * owns the persisted event creation and opens the normal editor afterward.
     * 한국어: 주간 화면에서 드래그한 30분 블록은 여기서 실제 일정으로 저장하고,
     * 바로 상세창을 열어 제목/분 단위 시간을 자유롭게 수정하게 한다.
     */
    const eventId = `manual-${Date.now()}`;
    const newEvent = addCalendarEvent({
      id: eventId,
      title: "New Event",
      startDate: draft.startDate,
      startTime: draft.startTime,
      endDate: draft.endDate,
      endTime: draft.endTime,
      source: "manual",
      color: getRandomPastelEventColor(),
    });

    setSelectedDate(draft.startDate);
    setEditingId(newEvent.id);
  };

  const resizeEventFromWeekBlock = (
    event: CalendarEvent,
    draft: WeekBlockDraft
  ) => {
    updateCalendarEvent(event.id, {
      startDate: draft.startDate,
      startTime: draft.startTime,
      endDate: draft.endDate,
      endTime: draft.endTime,
    });
    setSelectedDate(draft.startDate);
    setEditingId(event.id);
  };

  const updateEditingEvent = (patch: Partial<CalendarEvent>) => {
    if (!editingEvent) return;

    updateCalendarEvent(editingEvent.id, patch);
  };

  const openEvent = (event: CalendarEvent) => {
    if (event.source === "career") {
      const careerId = event.careerApplicationId ?? event.sourceId;

      if (careerId && openCareerDetail) {
        openCareerDetail(careerId);
        return;
      }
    }

    setEditingId(event.id);
  };

  const openCareerFromModal = () => {
    if (!editingEvent || editingEvent.source !== "career") return;

    const careerId = editingEvent.careerApplicationId ?? editingEvent.sourceId;

    if (!careerId || !openCareerDetail) return;

    setEditingId(null);
    openCareerDetail(careerId);
  };

  const calendarCard = (
      <GlassCard
        className={cn("calendar-widget calendar-widget-card", isFullView && "is-full-view")}
        title="Calendar"
        subtitle={formatCalendarSubtitle(selectedDate)}
        icon={<CalendarDays className="w-4 h-4" />}
        actions={
          <div className="widget-frame__action-group">
            <button
              type="button"
              onClick={() => setIsFullView((current) => !current)}
              className="glass-button calendar-full-view-button"
              title={isFullView ? "Exit full view" : "Open full view"}
              aria-label={isFullView ? "Exit Calendar full view" : "Open Calendar full view"}
            >
              {isFullView ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button
              type="button"
              onClick={createManualEvent}
              className="glass-button calendar-add-button"
              title="Add event"
              aria-label="Add calendar event"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      >
        <div ref={setCalendarFrame} className="calendar-widget-frame">
          {/* Figma Frame: Date Toolbar / View Segmented Control */}
          <div className="calendar-widget-toolbar">
            {/* 날짜 이동 줄: [‹  Dec 13  ›] 한 덩어리 + Today 글자 버튼
                - 예전에는 ‹ / 날짜 input / › / Today 가 각각 따로 된 상자라 높이·모양이 제각각이었고,
                  휴대폰에서는 날짜 input 글자가 iOS 확대 방지 규칙(입력칸 16px,
                  responsive/screen-size-breakpoints.css)에 걸려 혼자 커 보였다("너무 어색" 피드백).
                - 이제 날짜는 일반 글자(span)로 보여 주고, 진짜 date input 은 그 위에 투명하게 덮어
                  눌렀을 때 기기 날짜 선택기만 열리게 한다(Career 상태칸과 같은 방식).
                - 배치: widgets/calendar.css 맨 끝 "날짜 이동 줄" 섹션, 색: themes/widgets/calendar.css.
                - 앞뒤 버튼은 gd-hit-target 으로 터치 영역 44px 을 지킨다(foundation/design-tokens.css).
                - 날짜 칸은 Day / Week / Month 모든 보기에서 같은 자리. Week 범위 글자는 아래
                  calendar-current-label 이 보여 준다. */}
            <div className="calendar-date-row">
              <div className="calendar-date-stepper">
                <button
                  type="button"
                  onClick={goPrev}
                  className="calendar-nav-button gd-hit-target"
                  aria-label={`Previous ${view}`}
                  title={`Previous ${view}`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <label className="calendar-date-picker">
                  <span className="calendar-date-picker-label" aria-hidden="true">
                    {formatToolbarDate(selectedDate)}
                  </span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(event) => {
                      if (event.target.value) setSelectedDate(event.target.value);
                    }}
                    className="calendar-date-input"
                    aria-label="Selected date"
                  />
                </label>

                <button
                  type="button"
                  onClick={goNext}
                  className="calendar-nav-button gd-hit-target"
                  aria-label={`Next ${view}`}
                  title={`Next ${view}`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(toLocalDateInput())}
                className="calendar-today-button"
                aria-label="Go to today"
              >
                Today
              </button>
            </div>

            <div className="calendar-view-tools">
              <div className="calendar-view-toggle">
                {(["day", "week", "month"] as CalendarView[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      hasChosenViewRef.current = true;
                      setView(item);
                    }}
                    className={cn(
                      "calendar-view-button",
                      view === item && "is-active"
                    )}
                    aria-pressed={view === item}
                    aria-label={`Show ${item} view`}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setWeekEditMode((current) => !current)}
                className={cn(
                  "calendar-week-edit-toggle",
                  weekEditMode && "is-active"
                )}
                aria-pressed={weekEditMode}
                aria-label="Toggle weekly block edit mode"
                title="Toggle weekly block edit mode"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
          </div>

          {/* 보기 범위 라벨
              - Day  : 숨김. 헤더 subtitle("2026-12-10 · THU")과 date input이 이미 같은
                       날짜를 보여 주므로 "Thursday, December 10, 2026"까지 쓰면 같은 날짜가
                       세 번 반복되었다.
              - Week : "Dec 7 – Dec 13, 2026". date input은 선택한 하루만 보여 주므로
                       이번 주 범위는 여기서 알려 준다.
              - Month: calendar.css / responsive/mobile-app-shell.css 규칙이 원래 숨긴다(월 그리드가 범위 자체). */}
          {view !== "day" && (
            <div className="calendar-current-label" aria-live="polite">
              {formatHeaderLabel(selectedDate, view)}
            </div>
          )}

          {/* Primary Content: Day list, Week Timeline, Month Grid 중 선택된 Variant */}
          <div
            className={cn(
              "calendar-view-body",
              view === "month" && "is-month-view"
            )}
          >
            {view === "month" ? (
              <MonthCalendar
                selectedDate={selectedDate}
                events={visibleEvents}
                onSelectDate={(date) => {
                  setSelectedDate(date);
                }}
                onDateSelect={(date) => {
                  setSelectedDate(date);
                }}
                onEventClick={openEvent}
                onQuickAdd={
                  isWideWidget
                    ? (date, point) => setQuickAdd({ date, x: point.x, y: point.y })
                    : undefined
                }
              />
            ) : view === "week" ? (
              <>
              {/* ------------------------------------------------------------
                  Week compact list (좁은 위젯/모바일 전용 Week 보기)
                  ------------------------------------------------------------
                  calendar.css의 @container calendar-widget (max-width: 680px)
                  규칙이 이 목록을 보이게 하고 아래 WeekTimeline(7열 시간표)은 숨긴다.

                  예전 문제: 여러 날 일정(서류 접수 기간 등)이 걸쳐 있는 날마다 모두
                  다시 나와서, 기간 일정 5개 × 7일 = 카드 35장이 쌓였다.

                  지금 구조:
                  1) "This week" 묶음: 이번 주에 걸쳐 있는 여러 날 일정을 한 번씩만 보여 준다.
                  2) 날짜별 묶음: 그날 하루짜리 일정 + 그날 "시작"하거나 "끝나는"
                     여러 날 일정만 넣는다(중간 날짜에는 반복하지 않음).
                     시간 라벨은 calendarUtils.ts의 formatEventTimeForDate가
                     "Starts 09:00 · until Dec 13" / "Ends today 10:00"처럼 만든다.
                  카드 모양은 renderWeekCompactEvent 하나로 통일해 색상(--event-color)과
                  Career 배지가 Day 목록과 같은 규칙으로 나온다. */}
              <div className="calendar-week-compact">
                {(() => {
                  const weekDates = getWeekDates(selectedDate);
                  const spanningEvents = visibleEvents.filter(
                    (event) =>
                      isMultiDayEvent(event) &&
                      eventTouchesRange(event, weekDates[0], weekDates[6])
                  );

                  const renderWeekCompactEvent = (
                    event: CalendarEvent,
                    timeLabel: string
                  ) => (
                    <button
                      key={event.id}
                      type="button"
                      className="calendar-week-compact-event"
                      onClick={() => openEvent(event)}
                      style={{ "--event-color": getEventColor(event) } as CSSProperties}
                    >
                      <span className="calendar-week-compact-event-title">
                        <strong>{event.title}</strong>
                        {event.source === "career" && (
                          <span className="calendar-career-badge">Career</span>
                        )}
                      </span>
                      <small>{timeLabel}</small>
                    </button>
                  );

                  return (
                    <>
                      {spanningEvents.length > 0 && (
                        <section className="calendar-week-compact-day is-spanning">
                          <div className="calendar-week-compact-date is-static">
                            This week
                            <span>{spanningEvents.length}</span>
                          </div>
                          {spanningEvents.map((event) =>
                            renderWeekCompactEvent(event, formatEventTime(event))
                          )}
                        </section>
                      )}

                      {weekDates.map((date) => {
                        const dateEvents = visibleEvents.filter((event) =>
                          isMultiDayEvent(event)
                            ? event.startDate === date || event.endDate === date
                            : eventTouchesDate(event, date)
                        );

                        return (
                          <section
                            key={date}
                            className={cn(
                              "calendar-week-compact-day",
                              date === selectedDate && "is-selected",
                              date === toLocalDateInput() && "is-today"
                            )}
                          >
                            <button
                              type="button"
                              className="calendar-week-compact-date"
                              onClick={() => setSelectedDate(date)}
                            >
                              {new Intl.DateTimeFormat("en-US", {
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                              }).format(new Date(`${date}T00:00:00`))}
                              {dateEvents.length > 0 && (
                                <span>{dateEvents.length}</span>
                              )}
                            </button>
                            {dateEvents.length === 0 ? (
                              <p className="calendar-week-compact-empty">No events</p>
                            ) : (
                              dateEvents.map((event) =>
                                renderWeekCompactEvent(
                                  event,
                                  formatEventTimeForDate(event, date)
                                )
                              )
                            )}
                          </section>
                        );
                      })}
                    </>
                  );
                })()}
              </div><WeekTimeline
                selectedDate={selectedDate}
                events={visibleEvents}
                onSelectDate={setSelectedDate}
                onEventClick={openEvent}
                editMode={weekEditMode}
                selectedEventId={editingId}
                onCreateBlock={createManualEventFromWeekBlock}
                onResizeEvent={resizeEventFromWeekBlock}
              /></>
            ) : isWideWidget ? (
              <DayTimeline
                date={selectedDate}
                events={dayEvents}
                onEventClick={openEvent}
                onQuickAdd={setQuickAdd}
              />
            ) : (
              <div className="calendar-event-list">
                {dayEvents.length === 0 && (
                  <div className="calendar-empty-state">No events today.</div>
                )}

                {dayEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => openEvent(event)}
                    className="calendar-event-item"
                    title={`${event.title} · ${formatEventTime(event)}`}
                    style={
                      {
                        /* Theme bridge:
                           Pixel Desk/Retro CSS reads --event-color for event
                           surfaces. The border remains inline for modern
                           themes. / 테마별 일정 색상 표시용 공통 변수. */
                        "--event-color": getEventColor(event),
                        borderLeft: `6px solid ${getEventColor(event)}aa`,
                      } as CSSProperties
                    }
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="calendar-event-title">
                          {event.title}
                        </span>

                        {event.source === "career" && (
                          <span className="calendar-career-badge">Career</span>
                        )}

                        {event.googleSyncStatus === "pending" && (
                          <span className="calendar-pending-badge">Pending</span>
                        )}
                      </div>

                      <div className="calendar-event-time">
                        {formatEventTime(event)}
                      </div>

                      {event.location && (
                        <div className="calendar-event-location">
                          {event.location}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Figma Frame: Sync Footer / Fixed support action
              Google Calendar OAuth 연동은 아직 구현되지 않았다.
              예전 버튼 문구 "Connect later"는 눌러야 하는 주 동작처럼 보이는데
              실제로는 아무 일도 하지 않아 혼란스러웠다.
              - 상태 문구: "Not connected" (지금 상태를 사실대로)
              - 버튼    : "Connect"를 disabled로 두고 title로 "Coming soon"을 알린다.
              실제 연동을 붙일 때는 disabled를 풀고 onClick에 OAuth 시작을 연결하면 된다.
              스타일: calendar.css의 .calendar-sync-preview / .calendar-sync-button */}
          <div className="calendar-sync-preview">
            <div>
              <div className="text-xs font-semibold">Google Calendar Sync</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Not connected
              </div>
            </div>

            <button
              type="button"
              className="calendar-sync-button"
              disabled
              title="Google Calendar sync is coming soon"
            >
              Connect
            </button>
          </div>
        </div>
      </GlassCard>
  );

  return (
    <>
      {isFullView
        ? createPortal(
            <div className="calendar-full-view-layer" role="dialog" aria-modal="true" aria-label="Calendar full view">
              {calendarCard}
            </div>,
            document.body,
          )
        : calendarCard}
      {/* Figma Component: Quick Add Popover (click a day cell / time-grid spot) */}
      {quickAdd && (
        <QuickAddPopover
          request={quickAdd}
          initialColor={getRandomPastelEventColor()}
          onSave={(draft) => saveQuickAdd(draft)}
          onOpenFull={(draft) => saveQuickAdd(draft, true)}
          onClose={() => setQuickAdd(null)}
        />
      )}
      {/* Figma Component: Event Floating Window / Manual · Career Managed Variant */}
      <FloatingWindow
        open={Boolean(editingEvent)}
        title={
          editingEvent?.source === "career"
            ? "Career Schedule"
            : "Calendar Event"
        }
        subtitle={
          editingEvent?.source === "career"
            ? "Changes here update Career Widget too."
            : "Manual dashboard event."
        }
        storageKey="glassday.calendar.eventWindow.rect.v1"
        defaultRect={{ x: 160, y: 96, w: 620, h: 600 }}
        minWidth={360}
        minHeight={420}
        className="calendar-floating-window"
        titlebarClassName="calendar-floating-titlebar"
        onClose={() => setEditingId(null)}
      >
        {editingEvent && (
          /* Scroll Container: titlebar 아래의 event form만 내부 스크롤된다. */
          <div className="calendar-modal-body">
                <label className="calendar-field">
                  <span>Title</span>
                  <input
                    value={editingEvent.title}
                    disabled={editingEvent.source === "career"}
                    onChange={(event) =>
                      updateEditingEvent({
                        title: event.target.value,
                      })
                    }
                    spellCheck={false}
                  />
                </label>

                {editingEvent.source === "career" && (
                  <button
                    type="button"
                    onClick={openCareerFromModal}
                    className="calendar-open-career-button"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Career Detail
                  </button>
                )}

                <div className="calendar-detail-grid">
                  <label className="calendar-field">
                    <span>Start Date</span>
                    <input
                      type="date"
                      value={editingEvent.startDate}
                      onChange={(event) =>
                        updateEditingEvent({
                          startDate: event.target.value,
                        })
                      }
                    />
                  </label>

                  <label className="calendar-field">
                    <span>Start Time</span>
                    <input
                      type="time"
                      value={editingEvent.startTime}
                      onChange={(event) =>
                        updateEditingEvent({
                          startTime: event.target.value,
                        })
                      }
                    />
                  </label>

                  <label className="calendar-field">
                    <span>End Date</span>
                    <input
                      type="date"
                      value={editingEvent.endDate}
                      onChange={(event) =>
                        updateEditingEvent({
                          endDate: event.target.value,
                        })
                      }
                    />
                  </label>

                  <label className="calendar-field">
                    <span>End Time</span>
                    <input
                      type="time"
                      value={editingEvent.endTime}
                      onChange={(event) =>
                        updateEditingEvent({
                          endTime: event.target.value,
                        })
                      }
                    />
                  </label>
                </div>

                <label className="calendar-field">
                  <span>Location</span>
                  <input
                    value={editingEvent.location}
                    onChange={(event) =>
                      updateEditingEvent({
                        location: event.target.value,
                      })
                    }
                    spellCheck={false}
                    placeholder="Optional"
                  />
                </label>

                <div className="calendar-field">
                  <span>Event Color</span>
                  <EventColorPicker
                    value={editingEvent.color || getEventColor(editingEvent)}
                    onChange={(color) =>
                      updateEditingEvent({
                        color,
                      })
                    }
                  />
                </div>

                <label className="calendar-field">
                  <span>Memo</span>
                  <textarea
                    value={editingEvent.notes}
                    onChange={(event) =>
                      updateEditingEvent({
                        notes: event.target.value,
                      })
                    }
                    spellCheck={false}
                    placeholder="Notes"
                  />
                </label>

                <div className="calendar-modal-actions">
                  {editingEvent.source === "manual" ? (
                    <button
                      type="button"
                      onClick={() => {
                        removeCalendarEvent(editingEvent.id);
                        setEditingId(null);
                      }}
                      className="calendar-danger-button"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete event
                    </button>
                  ) : (
                    <div className="calendar-managed-note">
                      <Lock className="w-3.5 h-3.5" />
                      Managed by Career Widget · Date/time edits sync both ways
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="calendar-done-button"
                  >
                    Done
                  </button>
                </div>
              </div>
        )}
      </FloatingWindow>
    </>
  );
};
