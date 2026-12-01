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
import {
  addDays,
  addMonths,
  eventTouchesDate,
  eventTouchesRange,
  formatEventTime,
  getMonthDates,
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

type DashboardDataWithCareerDetail = ReturnType<typeof useDashboardData> & {
  openCareerDetail?: (id: string) => void;
};

/* Calendar widget keeps one shared data model for:
   - manual calendar events
   - career application windows mirrored into calendar view
   The wide/laptop modes only change presentation, not this data flow. */
/** Calendar view state와 선택된 event detail state를 함께 관리한다. */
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
  const calendarFrameRef = useRef<HTMLDivElement>(null);
  const hasChosenViewRef = useRef(false);
  const [selectedDate, setSelectedDate] = useState(toLocalDateInput());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [weekEditMode, setWeekEditMode] = useState(false);
  const [isFullView, setIsFullView] = useState(false);

  useEffect(() => {
    if (!isFullView) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsFullView(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isFullView]);

  useEffect(() => {
    const frame = calendarFrameRef.current;
    if (!frame) return;

    /* Start compact calendars in Day view and expanded calendars in Week view.
       ResizeObserver watches the widget itself, not the browser viewport, so
       dragging the calendar wider updates this widget without affecting the
       rest of the dashboard. A manual Day/Week/Month choice always wins. */
    const observer = new ResizeObserver(([entry]) => {
      if (hasChosenViewRef.current || !entry) return;
      setView(
        entry.contentRect.width >= CALENDAR_WEEK_VIEW_MIN_WIDTH ? "week" : "day",
      );
    });

    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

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
          <div className="calendar-widget-actions">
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
              className="glass-button calendar-add-button widget-header-add-action"
              title="Add event"
              aria-label="Add calendar event"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      >
        <div ref={calendarFrameRef} className="calendar-widget-frame">
          {/* Figma Frame: Date Toolbar / View Segmented Control */}
          <div className="calendar-widget-toolbar">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrev}
                className="calendar-nav-button"
                aria-label={`Previous ${view}`}
                title={`Previous ${view}`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {view === "week" ? (
                <span className="calendar-week-navigation-label" aria-live="polite">
                  {formatHeaderLabel(selectedDate, "week")}
                </span>
              ) : (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                  className="calendar-date-input"
                />
              )}

              <button
                type="button"
                onClick={goNext}
                className="calendar-nav-button"
                aria-label={`Next ${view}`}
                title={`Next ${view}`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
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

          <div className={cn("calendar-current-label", view === "week" && "is-week-view") }>
            {formatHeaderLabel(selectedDate, view)}
          </div>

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
              />
            ) : view === "week" ? (
              <><div className="calendar-week-compact">
                {getWeekDates(selectedDate).map((date) => {
                  const dateEvents = visibleEvents.filter((event) => eventTouchesDate(event, date));
                  return <section key={date} className={cn("calendar-week-compact-day", date === selectedDate && "is-selected")}>
                    <button type="button" className="calendar-week-compact-date" onClick={() => setSelectedDate(date)}>
                      {new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(`${date}T00:00:00`))}
                      <span>{dateEvents.length}</span>
                    </button>
                    {dateEvents.length === 0 ? <p className="calendar-week-compact-empty">No events</p> : dateEvents.map((event) => (
                      <button key={event.id} type="button" className="calendar-week-compact-event" onClick={() => openEvent(event)} style={{ "--event-color": getEventColor(event) } as CSSProperties}>
                        <strong>{event.title}</strong>
                        <small>{formatEventTime(event)}</small>
                      </button>
                    ))}
                  </section>;
                })}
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

          {/* Figma Frame: Sync Footer / Fixed support action */}
          <div className="calendar-sync-preview">
            <div>
              <div className="text-xs font-semibold">Google Calendar Sync</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                UI ready · OAuth connection later
              </div>
            </div>

            <button type="button" className="calendar-sync-button">
              Connect later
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
