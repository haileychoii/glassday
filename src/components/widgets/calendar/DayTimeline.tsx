/**
 * ============================================================
 * [Figma Mapping] Calendar / Day Timeline (wide)
 * ============================================================
 *
 * EN: One-day schedule for wide widgets: an hour grid with positioned event
 *     blocks on the left and the day's event list on the right. Click an empty
 *     spot on the grid to quick-add an event at that time.
 * KO: 넓은 위젯용 하루 일정 화면. 왼쪽은 시간표(시간 줄 + 일정 블록),
 *     오른쪽은 그날 일정 목록이다. 시간표의 빈 자리를 누르면 그 시각으로 바로 추가한다.
 *
 * Parent / 부모: src/components/widgets/CalendarWidget.tsx (Day 보기, 넓을 때만)
 * Data / 데이터: CalendarEvent (calendarUtils.eventTouchesDate 로 걸러 받는다)
 * Style / 스타일: src/styles/widgets/calendar.css 의 "Day timeline" 섹션
 *                 (색: themes/widgets/calendar.css, 일정 색은 --event-color 하나로 전달)
 * Figma 구조: Day Board > Time Grid (Hour Rail + Hour Rows + Event Blocks + Now Line)
 *             + All-day Strip + Side Panel (Event List + Add Button)
 * Variants: Today (현재 시각 선 표시) / Other day, Empty / With events, Overlapping events
 *
 * Layout rule / 크기 규칙: 이 파일은 일정 블록의 시간 → 위치 계산만 한다.
 *   위젯 자체의 크기·여백은 widget-frame/ 이 담당한다.
 * ============================================================
 */
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { Plus } from "lucide-react";

import type { CalendarEvent } from "../../../types/dashboard";
import { getEventColor } from "../../../constants/colors";
import { formatEventTimeForDate } from "./calendarUtils";
import type { QuickAddRequest } from "./QuickAddPopover";

type DayTimelineProps = {
  /** 선택한 날짜 (yyyy-mm-dd). */
  date: string;
  /** 이 날짜에 걸친 일정들 (이미 걸러서 받는다). */
  events: CalendarEvent[];
  onEventClick: (event: CalendarEvent) => void;
  onQuickAdd: (request: QuickAddRequest) => void;
};

/* 시간표 범위와 한 시간 높이(px). 높이는 일정 블록 위치 계산에도 쓰인다. */
const START_HOUR = 6;
const END_HOUR = 24;
const HOUR_HEIGHT = 56;
const SLOT_MINUTES = 30;

const pad2 = (value: number) => String(value).padStart(2, "0");

const toMinutes = (time: string) => {
  const [h, m] = (time || "00:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

const toTimeString = (minutes: number) =>
  `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;

/** 이 날짜 안에서의 시작·끝 분(여러 날 일정은 하루로 잘라서 본다). */
const getDayRange = (event: CalendarEvent, date: string) => {
  const start = event.startDate === date ? toMinutes(event.startTime) : 0;
  const end = event.endDate === date ? toMinutes(event.endTime) : 24 * 60 - 1;
  return { start, end: Math.max(end, start + SLOT_MINUTES) };
};

/** 하루 종일(또는 여러 날에 걸친) 일정인지. 시간표 대신 위 띠에 보인다. */
const isAllDayOnDate = (event: CalendarEvent, date: string) => {
  const { start, end } = getDayRange(event, date);
  return start <= 0 && end >= 24 * 60 - 1;
};

type Positioned = {
  event: CalendarEvent;
  start: number;
  end: number;
  column: number;
  columns: number;
};

/** 겹치는 일정을 나란히 놓을 열 번호를 정한다(왼쪽부터 빈 열에 채움). */
const layoutOverlaps = (items: { event: CalendarEvent; start: number; end: number }[]) => {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result: Positioned[] = [];
  let cluster: Positioned[] = [];
  let clusterEnd = -1;
  let columnEnds: number[] = [];

  const flush = () => {
    const columns = Math.max(1, columnEnds.length);
    cluster.forEach((item) => {
      item.columns = columns;
    });
    result.push(...cluster);
    cluster = [];
    columnEnds = [];
    clusterEnd = -1;
  };

  sorted.forEach((item) => {
    if (cluster.length && item.start >= clusterEnd) flush();
    let column = columnEnds.findIndex((end) => end <= item.start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(item.end);
    } else {
      columnEnds[column] = item.end;
    }
    clusterEnd = Math.max(clusterEnd, item.end);
    cluster.push({ ...item, column, columns: 1 });
  });
  flush();
  return result;
};

const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

export const DayTimeline = ({
  date,
  events,
  onEventClick,
  onQuickAdd,
}: DayTimelineProps) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const { allDay, timed } = useMemo(() => {
    const allDayEvents = events.filter((event) => isAllDayOnDate(event, date));
    const timedEvents = events
      .filter((event) => !isAllDayOnDate(event, date))
      .map((event) => ({ event, ...getDayRange(event, date) }));
    return { allDay: allDayEvents, timed: layoutOverlaps(timedEvents) };
  }, [events, date]);

  const todayString = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNow =
    date === todayString &&
    nowMinutes >= START_HOUR * 60 &&
    nowMinutes <= END_HOUR * 60;

  const handleGridClick = (clickEvent: ReactMouseEvent<HTMLDivElement>) => {
    const rect = clickEvent.currentTarget.getBoundingClientRect();
    const offset = clickEvent.clientY - rect.top;
    const slot = Math.max(
      0,
      Math.floor(((offset / HOUR_HEIGHT) * 60) / SLOT_MINUTES)
    );
    const minutes = Math.min(START_HOUR * 60 + slot * SLOT_MINUTES, 23 * 60 + 30);
    onQuickAdd({
      date,
      startTime: toTimeString(minutes),
      x: clickEvent.clientX,
      y: clickEvent.clientY,
    });
  };

  const renderChip = (event: CalendarEvent) => (
    <button
      key={event.id}
      type="button"
      className="calendar-day-side-item"
      style={{ "--event-color": getEventColor(event) } as CSSProperties}
      onClick={() => onEventClick(event)}
    >
      <span className="calendar-day-side-dot" aria-hidden="true" />
      <span className="calendar-day-side-text">
        <strong>{event.title}</strong>
        <small>{formatEventTimeForDate(event, date)}</small>
      </span>
    </button>
  );

  return (
    <div className="calendar-day-board">
      <div className="calendar-day-main">
        {allDay.length > 0 && (
          <div className="calendar-day-allday" aria-label="All-day events">
            {allDay.map((event) => (
              <button
                key={event.id}
                type="button"
                className="calendar-day-allday-chip"
                style={{ "--event-color": getEventColor(event) } as CSSProperties}
                onClick={() => onEventClick(event)}
                title={event.title}
              >
                {event.title}
              </button>
            ))}
          </div>
        )}

        <div className="calendar-day-scroll">
          <div
            className="calendar-day-grid"
            style={{ "--day-hour-height": `${HOUR_HEIGHT}px`, "--day-hours": HOURS.length } as CSSProperties}
          >
            <div className="calendar-day-rail" aria-hidden="true">
              {HOURS.map((hour) => (
                <span key={hour} className="calendar-day-hour-label">
                  {pad2(hour)}:00
                </span>
              ))}
            </div>

            <div
              className="calendar-day-lane"
              role="button"
              tabIndex={0}
              aria-label="Click an empty spot to add an event"
              onClick={handleGridClick}
              onKeyDown={(keyEvent) => {
                if (keyEvent.key === "Enter") {
                  const rect = keyEvent.currentTarget.getBoundingClientRect();
                  onQuickAdd({ date, startTime: "09:00", x: rect.left + 40, y: rect.top + 40 });
                }
              }}
            >
              {HOURS.map((hour) => (
                <div key={hour} className="calendar-day-hour-row" />
              ))}

              {timed.map(({ event, start, end, column, columns }) => {
                const top = ((Math.max(start, START_HOUR * 60) - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                const bottom = ((Math.min(end, END_HOUR * 60) - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                return (
                  <button
                    key={event.id}
                    type="button"
                    className="calendar-day-block"
                    style={
                      {
                        top,
                        height: Math.max(26, bottom - top),
                        left: `calc(${(column / columns) * 100}% + 3px)`,
                        width: `calc(${100 / columns}% - 6px)`,
                        "--event-color": getEventColor(event),
                      } as CSSProperties
                    }
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      onEventClick(event);
                    }}
                    title={`${event.title} · ${formatEventTimeForDate(event, date)}`}
                  >
                    <strong>{event.title}</strong>
                    <small>{formatEventTimeForDate(event, date)}</small>
                  </button>
                );
              })}

              {showNow && (
                <div
                  className="calendar-day-now"
                  style={{ top: ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT }}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <section className="calendar-day-side" aria-label="Events of the day">
        <div className="calendar-day-side-head">
          <strong>이날 일정</strong>
          <span>{events.length}</span>
        </div>

        <div className="calendar-day-side-list">
          {events.length === 0 ? (
            <p className="calendar-day-side-empty">
              시간표의 빈 자리를 누르거나 아래 버튼으로 일정을 추가해 보세요.
            </p>
          ) : (
            events.map(renderChip)
          )}
        </div>

        <button
          type="button"
          className="calendar-day-side-add"
          onClick={(clickEvent) => {
            const rect = clickEvent.currentTarget.getBoundingClientRect();
            onQuickAdd({
              date,
              x: rect.left - 340,
              y: rect.top - 120,
            });
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>일정 추가</span>
        </button>
      </section>
    </div>
  );
};
