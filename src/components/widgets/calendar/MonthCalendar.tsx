/**
 * ============================================================
 * [Figma Mapping] Calendar / Month Grid
 * ============================================================
 * Parent: src/components/widgets/CalendarWidget.tsx의 Month Variant
 * Data/Types: CalendarEvent, calendarUtils
 * Style: src/styles/widgets/calendar.css의 calendar-month-* selector
 * Figma 구조: Weekday Header + Week Rows + Day Cell + Event Chip list
 * Variants: Outside Month / Today / Selected / Has Events
 * Responsive: container의 width/height에 맞춰 cell을 재분배하고 event는 cell 안에 유지한다.
 *
 * 좁은 화면(모바일, 좁은 위젯) 모드 — calendar.css "Month narrow mode" 블록과 짝:
 * - 칸 안의 일정 칩/기간 막대/+N 버튼은 숨기고, 일정 색 점(.calendar-month-dots)만 보여 준다.
 *   (예전에는 칩이 칸 아래에서 잘리고, 기간 막대는 제목 없는 선이라 무엇인지 알 수 없었다.)
 * - 날짜를 탭하면 그리드 아래 "선택한 날 일정 목록"(.calendar-month-agenda)에
 *   그날 일정이 제목/시간과 함께 나온다. hover 미리보기는 마우스가 있는 기기에서만
 *   의미가 있어서, 터치 기기에서도 내용을 볼 수 있도록 이 목록을 둔다.
 * - 넓은 화면에서는 기존 칩/막대 그리드를 그대로 쓰고 agenda는 CSS로 숨긴다.
 * ============================================================
 */
import { useMemo, useState } from "react";
import type { CalendarEvent } from "../../../types/dashboard";
import { getEventColor } from "../../../constants/colors";
/* calendarUtils.ts에서 가져오는 것:
   - 시간 라벨 공통 함수: Day/Week 목록, Today Focus와 같은 문구를 쓴다.
   - 날짜 계산 helper: 예전엔 이 파일과 WeekTimeline.tsx에 똑같이 복사돼 있었다.
     호출부를 건드리지 않도록 기존 이름(toDateString 등)으로 alias해서 쓴다. */
import {
  toLocalDateInput as toDateString,
  parseDateParts as parseDate,
  shiftDateParts as addDays,
  isMultiDayEvent as isRangeEvent,
  eventTouchesRange as doesEventOverlapRange,
  formatEventTime,
  formatEventTimeForDate,
} from "./calendarUtils";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
} from "react";
type MonthCalendarProps = {
  events: CalendarEvent[];
  selectedDate?: string;
  currentDate?: string;
  onSelectDate?: (date: string) => void;
  onDateSelect?: (date: string) => void;
  onSelectEvent?: (event: CalendarEvent) => void;
  onEventClick?: (event: CalendarEvent) => void;
  /** Wide widgets only: clicking an empty part of a day cell asks for a quick add there.
      넓은 위젯 전용: 날짜 칸의 빈 곳을 누르면 그 자리에서 바로 일정을 추가하도록 요청한다. */
  onQuickAdd?: (date: string, point: { x: number; y: number }) => void;
};

type MonthDay = {
  date: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
};

type WeekRow = MonthDay[];

type RangeSegment = CalendarEvent & {
  weekIndex: number;
  startColumn: number;
  endColumn: number;
  laneIndex: number;
  isStart: boolean;
  isEnd: boolean;
};

type HoverPreview = {
  title: string;
  lines: string[];
  events?: CalendarEvent[];
  badge?: string;
  notes?: string;
  x: number;
  y: number;
};

/* 요일 머리줄. 앱 전체 언어를 영어로 통일하므로 영어 약어를 쓴다(월요일 시작). */
const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/* 넓은 화면 한 칸의 "일정 줄" 예산 (iOS 캘린더 월 보기 Details 방식).
   한 칸 = 날짜 숫자 + 일정 줄 최대 MAX_EVENT_LINES개. 줄 하나의 높이/간격은
   src/styles/widgets/calendar.css "6-A. 월 보기 배치" 블록의
   --gd-calendar-month-line / --gd-calendar-month-line-gap 이 정한다.
   - 기간 막대(여러 날 일정)는 주 전체가 같은 줄(lane)을 쓰므로 위쪽 줄부터 차지한다.
     최대 MAX_RANGE_LANES 줄까지만 그린다.
   - 남은 줄에 그날 하루 일정 칩을 넣는다.
   - 못 그린 일정이 있으면 마지막 줄을 "+N" 버튼에 양보한다.
   이렇게 줄 수를 숫자로 제한해서, 예전처럼 칩이 칸 아래에서 반쯤 잘려 보이지 않는다. */
const MAX_EVENT_LINES = 3;
const MAX_RANGE_LANES = 2;
/* 좁은 화면 모드에서 한 칸에 보여 줄 색 점 최대 개수. 나머지는 agenda 목록에서 본다. */
const MAX_DAY_DOTS = 3;

const pad2 = (value: number) => String(value).padStart(2, "0");

const getMonthStart = (dateString: string) => {
  const date = parseDate(dateString);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-01`;
};

const getCalendarStart = (monthStart: string) => {
  const date = parseDate(monthStart);
  const day = date.getDay();
  const mondayBasedDay = day === 0 ? 6 : day - 1;
  date.setDate(date.getDate() - mondayBasedDay);
  return toDateString(date);
};

const getCalendarWeeks = (baseDate: string): WeekRow[] => {
  const monthStart = getMonthStart(baseDate);
  const calendarStart = getCalendarStart(monthStart);
  const currentMonth = parseDate(monthStart).getMonth();
  const today = toDateString(new Date());

  const weeks = Array.from({ length: 6 }, (_, weekIndex) => {
    return Array.from({ length: 7 }, (_, dayIndex) => {
      const date = addDays(calendarStart, weekIndex * 7 + dayIndex);
      const parsed = parseDate(date);

      return {
        date,
        dayNumber: parsed.getDate(),
        isCurrentMonth: parsed.getMonth() === currentMonth,
        isToday: date === today,
        isSelected: date === baseDate,
      };
    });
  });

  /* 이번 달 날짜가 하나도 없는 주(예: 12월 보기의 1/4~1/10 줄)는 버린다.
     항상 6주를 그리면 다음 달 한 주가 통째로 붙어서 공간만 차지했다.
     달에 따라 4~6주가 되며, 줄 높이는 calendar.css grid가 남은 공간에 맞춰 나눈다. */
  return weeks.filter((week) => week.some((day) => day.isCurrentMonth));
};

const doesSegmentTouchColumn = (segment: RangeSegment, column: number) => {
  return column >= segment.startColumn && column < segment.endColumn;
};

const getPreviewPosition = (preview: HoverPreview) => {
  if (typeof window === "undefined") {
    return {
      left: preview.x + 14,
      top: preview.y + 14,
    };
  }

  return {
    left: Math.min(preview.x + 14, window.innerWidth - 320),
    top: Math.min(preview.y + 14, window.innerHeight - 180),
  };
};

/** CalendarEvent를 날짜별 Day Cell에 배치하는 controlled Month view. */
export const MonthCalendar = ({
  events,
  selectedDate,
  currentDate,
  onSelectDate,
  onDateSelect,
  onSelectEvent,
  onEventClick,
  onQuickAdd,
}: MonthCalendarProps) => {
  const [hoverPreview, setHoverPreview] = useState<HoverPreview | null>(null);

  const baseDate = selectedDate ?? currentDate ?? toDateString(new Date());

  const weeks = useMemo(() => getCalendarWeeks(baseDate), [baseDate]);

  const rangeSegments = useMemo<RangeSegment[]>(() => {
    const segments: RangeSegment[] = [];

    weeks.forEach((week, weekIndex) => {
      const weekStart = week[0].date;
      const weekEnd = week[6].date;

      const overlappingEvents = events
        .filter(isRangeEvent)
        .filter((event) => doesEventOverlapRange(event, weekStart, weekEnd))
        .sort((a, b) => {
          if (a.startDate !== b.startDate) {
            return a.startDate.localeCompare(b.startDate);
          }

          return b.endDate.localeCompare(a.endDate);
        });

      const laneEnds: number[] = [];

      overlappingEvents.forEach((event) => {
        const startIndex = week.findIndex(
          (day) => day.date === event.startDate
        );
        const endIndex = week.findIndex((day) => day.date === event.endDate);

        const safeStartIndex =
          startIndex === -1
            ? event.startDate < weekStart
              ? 0
              : 6
            : startIndex;

        const safeEndIndex =
          endIndex === -1 ? (event.endDate > weekEnd ? 6 : 0) : endIndex;

        const startColumn = safeStartIndex + 1;
        const endColumn = safeEndIndex + 2;

        let laneIndex = laneEnds.findIndex(
          (laneEndColumn) => laneEndColumn <= startColumn
        );

        if (laneIndex === -1) {
          laneIndex = laneEnds.length;
          laneEnds.push(endColumn);
        } else {
          laneEnds[laneIndex] = endColumn;
        }

        segments.push({
          ...event,
          weekIndex,
          startColumn,
          endColumn,
          laneIndex,
          isStart: event.startDate >= weekStart && event.startDate <= weekEnd,
          isEnd: event.endDate >= weekStart && event.endDate <= weekEnd,
        });
      });
    });

    return segments;
  }, [events, weeks]);

  const singleDayEvents = useMemo(() => {
    return events.filter((event) => !isRangeEvent(event));
  }, [events]);

  /* 특정 날짜에 걸쳐 있는 모든 일정(하루 일정 + 기간 일정), 시작 시각 순.
     좁은 화면의 색 점과 아래 agenda 목록이 같은 결과를 쓴다. */
  const getEventsOnDate = (date: string) =>
    events
      .filter((event) => event.startDate <= date && event.endDate >= date)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const selectedDayEvents = getEventsOnDate(baseDate);

  const handleDateSelect = (date: string) => {
    onSelectDate?.(date);
    onDateSelect?.(date);
  };

  const handleEventClick = (event: CalendarEvent) => {
    /* Prefer the current callback name and fall back to the legacy alias.
       Calling both opened the same Career detail twice when both were passed. */
    (onEventClick ?? onSelectEvent)?.(event);
  };

  const showPreview = (
    event: CalendarEvent,
    mouseEvent: ReactMouseEvent<HTMLElement>
  ) => {
    setHoverPreview({
      title: event.title,
      lines: [formatEventTime(event), event.location].filter(Boolean),
      badge: event.source === "career" ? "Career Application" : undefined,
      notes: event.notes,
      x: mouseEvent.clientX,
      y: mouseEvent.clientY,
    });
  };

  const movePreview = (
    event: CalendarEvent,
    mouseEvent: ReactMouseEvent<HTMLElement>
  ) => {
    setHoverPreview({
      title: event.title,
      lines: [formatEventTime(event), event.location].filter(Boolean),
      badge: event.source === "career" ? "Career Application" : undefined,
      notes: event.notes,
      x: mouseEvent.clientX,
      y: mouseEvent.clientY,
    });
  };

  const showMorePreview = (
    title: string,
    eventsToPreview: CalendarEvent[],
    mouseEvent: ReactMouseEvent<HTMLElement>
  ) => {
    setHoverPreview({
      title,
      lines: eventsToPreview.map(formatPreviewLine),
      events: eventsToPreview,
      x: mouseEvent.clientX,
      y: mouseEvent.clientY,
    });
  };

  return (
    <div className="calendar-month-board">
      <div className="calendar-month-weekdays">
        {weekdayLabels.map((label) => (
          <div key={label} className="calendar-month-weekday">
            {label}
          </div>
        ))}
      </div>

      <div className="calendar-month-weeks">
        {weeks.map((week, weekIndex) => {
          const weekRangeSegments = rangeSegments.filter(
            (segment) => segment.weekIndex === weekIndex
          );

          const rangeLaneCount =
            weekRangeSegments.length === 0
              ? 0
              : Math.max(
                  ...weekRangeSegments.map((segment) => segment.laneIndex + 1)
                );
          const visibleRangeSegments = weekRangeSegments.filter(
            (segment) => segment.laneIndex < MAX_RANGE_LANES
          );

          const weekStyle = {
            "--range-lanes": String(Math.min(rangeLaneCount, MAX_RANGE_LANES)),
          } as CSSProperties;

          return (
            <div
              key={week[0].date}
              className="calendar-month-week-row"
              style={weekStyle}
            >
              {week.map((day, dayIndex) => {
                const dayColumn = dayIndex + 1;

                const daySingleEvents = singleDayEvents.filter(
                  (event) => event.startDate === day.date
                );
                /* 이 주에서 실제로 그려지는 기간 막대 줄 수(0~MAX_RANGE_LANES).
                   막대가 없는 칸이라도 같은 주의 다른 칸에 막대가 있으면 그 줄은
                   비워 둔다 → 하루 일정 칩이 막대와 같은 높이에서 겹치지 않는다. */
                const visibleLaneCount = Math.min(
                  rangeLaneCount,
                  MAX_RANGE_LANES
                );
                const hiddenRangeCount = weekRangeSegments.filter(
                  (segment) =>
                    segment.laneIndex >= MAX_RANGE_LANES &&
                    doesSegmentTouchColumn(segment, dayColumn)
                ).length;
                const freeLines = MAX_EVENT_LINES - visibleLaneCount;
                /* 다 못 그리면 마지막 줄 하나는 "+N" 자리로 남긴다. */
                const needsMore =
                  hiddenRangeCount > 0 || daySingleEvents.length > freeLines;
                const singleLimit = needsMore ? freeLines - 1 : freeLines;
                const visibleSingleEvents = daySingleEvents.slice(
                  0,
                  Math.max(0, singleLimit)
                );

                const dayRangeCount = weekRangeSegments.filter((segment) =>
                  doesSegmentTouchColumn(segment, dayColumn)
                ).length;

                const dayEventCount = daySingleEvents.length + dayRangeCount;
                const hiddenEvents = [
                  ...daySingleEvents.slice(visibleSingleEvents.length),
                  ...weekRangeSegments.filter(
                    (segment) =>
                      segment.laneIndex >= MAX_RANGE_LANES &&
                      doesSegmentTouchColumn(segment, dayColumn)
                  ),
                ];

                return (
                  <div
                    key={day.date}
                    role="button"
                    tabIndex={0}
                    onClick={(clickEvent) => {
                      handleDateSelect(day.date);
                      onQuickAdd?.(day.date, {
                        x: clickEvent.clientX,
                        y: clickEvent.clientY,
                      });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleDateSelect(day.date);
                      }
                    }}
                    className={[
                      "calendar-month-day-cell",
                      !day.isCurrentMonth ? "is-muted" : "",
                      day.isToday ? "is-today" : "",
                      day.isSelected ? "is-selected" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <div className="calendar-month-day-top">
                      {/* 날짜 숫자. 오늘이면 calendar.css의 .is-today 규칙이
                          숫자 배경을 채워 강조한다(테마 색/모서리 규칙을 따름). */}
                      <span className="calendar-month-day-number">
                        {day.dayNumber}
                      </span>
                      {/* (삭제됨) 날짜 옆 일정 개수 배지.
                          "30 6"처럼 날짜 두 개가 나란히 있는 것처럼 읽혀서 뺐다.
                          개수는 넓은 화면에선 칩/+N, 좁은 화면에선 아래 색 점으로 전달한다. */}
                    </div>

                    {/* 좁은 화면 전용 색 점 (넓은 화면에서는 CSS로 숨김).
                        이 날에 걸친 일정(기간 일정 포함)의 색을 최대 MAX_DAY_DOTS개만 찍는다.
                        Apple 캘린더처럼 칸 안에는 "일정 있음" 신호만 두고, 개수/내용은
                        탭했을 때 아래 agenda 목록에서 보여 준다.
                        (예전 "+N" 글자는 약 45px 칸에서 옆 칸으로 넘쳐서 뺐다.)
                        정확한 개수는 aria-label로 화면 읽기 프로그램에 전달한다. */}
                    {dayEventCount > 0 && (
                      <div
                        className="calendar-month-dots"
                        aria-label={`${dayEventCount} event${dayEventCount === 1 ? "" : "s"}`}
                      >
                        {getEventsOnDate(day.date)
                          .slice(0, MAX_DAY_DOTS)
                          .map((event) => (
                            <span
                              key={event.id}
                              className="calendar-month-dot"
                              style={{ background: getEventColor(event) }}
                            />
                          ))}
                      </div>
                    )}

                    <div className="calendar-month-single-events">
                      {visibleSingleEvents.map((event) => (
                        <button
                          key={event.id}
                          type="button"
                          className={[
                            "calendar-month-single-chip",
                            event.source === "career" ? "is-career" : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          /* 색은 --event-color 하나로만 넘긴다. 실제 칠하기는
                             src/styles/themes/widgets/calendar.css 6번 섹션이 담당. */
                          style={
                            {
                              "--event-color": getEventColor(event),
                            } as CSSProperties
                          }
                          onMouseEnter={(mouseEvent) =>
                            showPreview(event, mouseEvent)
                          }
                          onMouseMove={(mouseEvent) =>
                            movePreview(event, mouseEvent)
                          }
                          onMouseLeave={() => setHoverPreview(null)}
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            handleEventClick(event);
                          }}
                          title={`${event.title} · ${event.startTime}-${event.endTime}`}
                        >
                          {/* Start time prefix (wide widgets only; hidden by CSS when narrow).
                              시작 시각 앞붙임 — 넓은 위젯에서만 보이고 좁으면 CSS 로 숨긴다. */}
                          {event.startTime &&
                            !(event.startTime === "00:00" && event.endTime === "23:59") && (
                              <span className="calendar-month-chip-time">
                                {event.startTime}
                              </span>
                            )}
                          {event.title}
                        </button>
                      ))}

                      {hiddenEvents.length > 0 && (
                        <button
                          type="button"
                          className="calendar-month-more-chip"
                          onMouseEnter={(mouseEvent) =>
                            showMorePreview(
                              `+${hiddenEvents.length} schedules`,
                              hiddenEvents,
                              mouseEvent
                            )
                          }
                          onMouseMove={(mouseEvent) =>
                            showMorePreview(
                              `+${hiddenEvents.length} schedules`,
                              hiddenEvents,
                              mouseEvent
                            )
                          }
                          onClick={(clickEvent) => {
                            clickEvent.stopPropagation();
                            handleDateSelect(day.date);
                          }}
                        >
                          +{hiddenEvents.length}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="calendar-month-range-layer">
                {visibleRangeSegments.map((event) => {

                  const hasSingleOverlap = singleDayEvents.some(
                    (singleEvent) =>
                      singleEvent.startDate >= week[event.startColumn - 1].date &&
                      singleEvent.startDate <= week[event.endColumn - 2].date
                  );

                  const shouldShowTitle =
                    event.isStart || event.startColumn === 1;

                  return (
                    <button
                      key={`${event.id}-${weekIndex}`}
                      type="button"
                      className={[
                        "calendar-range-chip",
                        "is-soft-range",
                        hasSingleOverlap ? "has-single-overlap" : "",
                        event.isStart ? "is-start" : "is-middle",
                        event.isEnd ? "is-end" : "",
                        event.isStart && event.isEnd ? "is-start-end" : "",
                        event.source === "career" ? "is-career" : "",
                      ]
                      .filter(Boolean)
                      .join(" ")}


                      style={
                        {
    gridColumn: `${event.startColumn} / ${event.endColumn}`,
    gridRow: `${event.laneIndex + 1}`,
    "--event-color": getEventColor(event),
  } as CSSProperties
}
                      onMouseEnter={(mouseEvent) =>
                        showPreview(event, mouseEvent)
                      }
                      onMouseMove={(mouseEvent) =>
                        movePreview(event, mouseEvent)
                      }
                      onMouseLeave={() => setHoverPreview(null)}
                      onClick={(clickEvent) => {
                        clickEvent.stopPropagation();
                        handleEventClick(event);
                      }}
                      title={`${event.title} · ${event.startDate} → ${event.endDate}`}
                    >
                      {shouldShowTitle ? event.title : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ------------------------------------------------------------
          Selected-day agenda (좁은 화면 전용, 넓은 화면은 CSS로 숨김)
          ------------------------------------------------------------
          날짜 칸을 탭하면 CalendarWidget의 selectedDate가 바뀌고(handleDateSelect →
          onSelectDate), 이 목록이 그날 일정으로 갱신된다. 각 항목을 누르면
          Day 목록과 같은 handleEventClick → 일정 편집 창 / Career detail이 열린다.
          시간 문구는 formatEventTimeForDate("Until Dec 13 10:00" 등). */}
      <section className="calendar-month-agenda" aria-live="polite">
        <div className="calendar-month-agenda-title">
          {new Intl.DateTimeFormat("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
          }).format(parseDate(baseDate))}
          <span>
            {selectedDayEvents.length === 0
              ? "No events"
              : `${selectedDayEvents.length} event${selectedDayEvents.length === 1 ? "" : "s"}`}
          </span>
        </div>

        {selectedDayEvents.map((event) => (
          <button
            key={event.id}
            type="button"
            className="calendar-month-agenda-item"
            style={{ "--event-color": getEventColor(event) } as CSSProperties}
            onClick={() => handleEventClick(event)}
          >
            <strong>{event.title}</strong>
            <small>{formatEventTimeForDate(event, baseDate)}</small>
          </button>
        ))}
      </section>

      {hoverPreview && (
        <div
          className="calendar-month-event-preview"
          style={getPreviewPosition(hoverPreview)}
          onMouseLeave={() => setHoverPreview(null)}
        >
          <div className="calendar-month-event-preview-title">
            {hoverPreview.title}
          </div>

          {hoverPreview.events ? (
            <div className="calendar-overflow-preview-list">
              {hoverPreview.events.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  className="calendar-overflow-preview-item"
                  onMouseDown={(mouseEvent) => mouseEvent.preventDefault()}
                  onClick={(clickEvent) => {
                    clickEvent.stopPropagation();
                    setHoverPreview(null);
                    handleEventClick(event);
                  }}
                >
                  <strong>{event.title}</strong>
                  <span>{formatPreviewLine(event)}</span>
                </button>
              ))}
            </div>
          ) : (
            hoverPreview.lines.map((line) => (
              <div key={line} className="calendar-month-event-preview-time">
                {line}
              </div>
            ))
          )}

          {hoverPreview.badge && (
            <div className="calendar-month-event-preview-badge">
              {hoverPreview.badge}
            </div>
          )}

          {hoverPreview.notes && (
            <div className="calendar-month-event-preview-notes">
              {hoverPreview.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* "+N" 미리보기 목록의 한 줄. 날짜/시간 표기는 calendarUtils.formatEventTime으로 통일. */
const formatPreviewLine = (event: CalendarEvent) => {
  return event.startTime ? formatEventTime(event) : "All day";
};
