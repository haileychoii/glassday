/**
 * ============================================================
 * [Calendar Utilities] Date Range + Event Placement
 * ============================================================
 * Consumers: CalendarWidget, MonthCalendar, WeekTimeline
 * 역할: local date 계산, week/month cell 생성, event range 판정과 정렬을 담당한다.
 * 결과가 Day Cell, Week Column, Event label 배치를 결정하므로 timezone 변경 시
 * 저장된 CalendarEvent 날짜 해석 전체를 함께 확인한다.
 * ============================================================
 */
import type { CalendarEvent } from "../../../types/dashboard";

export const toLocalDateInput = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export const parseDate = (value: string) => {
  return new Date(`${value}T00:00:00`);
};

export const addDays = (value: string, amount: number) => {
  const date = parseDate(value);
  date.setDate(date.getDate() + amount);

  return toLocalDateInput(date);
};

export const addMonths = (value: string, amount: number) => {
  const date = parseDate(value);
  date.setMonth(date.getMonth() + amount);

  return toLocalDateInput(date);
};

export const getWeekDates = (value: string) => {
  const date = parseDate(value);
  const day = date.getDay();

  // Monday first. Sunday becomes last day.
  const mondayOffset = day === 0 ? -6 : 1 - day;

  return Array.from({ length: 7 }).map((_, index) => {
    const next = new Date(date);
    next.setDate(date.getDate() + mondayOffset + index);

    return toLocalDateInput(next);
  });
};

export const getMonthDates = (value: string) => {
  const date = parseDate(value);
  const year = date.getFullYear();
  const month = date.getMonth();

  const firstDate = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0);

  const startDay = firstDate.getDay();
  const mondayFirstStartOffset = startDay === 0 ? -6 : 1 - startDay;

  const gridStart = new Date(firstDate);
  gridStart.setDate(firstDate.getDate() + mondayFirstStartOffset);

  const dates: string[] = [];

  for (let i = 0; i < 42; i += 1) {
    const next = new Date(gridStart);
    next.setDate(gridStart.getDate() + i);
    dates.push(toLocalDateInput(next));
  }

  return {
    dates,
    currentMonth: `${year}-${String(month + 1).padStart(2, "0")}`,
    firstDate: toLocalDateInput(firstDate),
    lastDate: toLocalDateInput(lastDate),
  };
};

export const chunkWeeks = (dates: string[]) => {
  const weeks: string[][] = [];

  for (let i = 0; i < dates.length; i += 7) {
    weeks.push(dates.slice(i, i + 7));
  }

  return weeks;
};

export const eventTouchesDate = (event: CalendarEvent, date: string) => {
  return event.startDate <= date && event.endDate >= date;
};

export const eventTouchesRange = (
  event: CalendarEvent,
  rangeStart: string,
  rangeEnd: string
) => {
  return event.startDate <= rangeEnd && event.endDate >= rangeStart;
};

export const sortEvents = (events: CalendarEvent[]) => {
  return [...events].sort((a, b) => {
    const aValue = `${a.startDate} ${a.startTime}`;
    const bValue = `${b.startDate} ${b.startTime}`;

    return aValue.localeCompare(bValue);
  });
};

/* ------------------------------------------------------------
   Event time / range labels (shared by every calendar surface)
   ------------------------------------------------------------
   이 블록의 함수들은 "일정 시간이 화면에 어떻게 적히는가"를 한곳에서 정한다.
   예전에는 Day 목록, Week 목록, Today Focus 위젯이 각자 문자열을 만들어서
   - Day/Week 카드: "2026-11-24 09:00 → 2026-12-13 10:00" (너무 길다)
   - Today Focus  : "09:00–23:59" (여러 날 일정이 매일 9시~자정처럼 보였다)
   처럼 서로 다르고 틀린 표시가 나왔다.

   사용처:
   - src/components/widgets/CalendarWidget.tsx      (Day / Week 목록 카드)
   - src/components/widgets/TodayFocusWidget.tsx    (홈 Calendar 미니 목록)
   - src/components/widgets/calendar/MonthCalendar.tsx (hover/tap 미리보기)
   앱 언어는 영어로 통일하므로 월 이름도 영어 약어(Dec)를 쓴다. */

const MONTH_SHORT_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** "2026-12-13" → "Dec 13". 올해가 아니면 "Dec 13, 2027"처럼 연도를 붙인다. */
export const formatShortDate = (value: string, now = new Date()) => {
  const parsed = parseDate(value);
  const label = `${MONTH_SHORT_LABELS[parsed.getMonth()]} ${parsed.getDate()}`;

  return parsed.getFullYear() === now.getFullYear()
    ? label
    : `${label}, ${parsed.getFullYear()}`;
};

/** 시작일과 종료일이 다른 "여러 날 일정"인지. Month 막대/Week 묶음 판단에도 쓴다. */
export const isMultiDayEvent = (event: CalendarEvent) =>
  event.startDate !== event.endDate;

/**
 * 일정 전체 기간 라벨.
 * - 하루 일정 : "09:00–10:00"
 * - 여러 날   : "Nov 24 09:00 → Dec 13 10:00" (ISO 날짜 대신 짧은 영어 날짜)
 * Day 목록 카드 아래 줄, Month 미리보기 등 "기간 전체"를 보여줄 곳에서 쓴다.
 */
export const formatEventTime = (event: CalendarEvent) => {
  if (!isMultiDayEvent(event)) {
    return `${event.startTime}–${event.endTime}`;
  }

  return `${formatShortDate(event.startDate)} ${event.startTime} → ${formatShortDate(
    event.endDate
  )} ${event.endTime}`;
};

/**
 * "특정 날짜(viewDate)에서 이 일정이 어떤 상태인지" 라벨.
 * 여러 날 일정을 하루 단위 목록(Today Focus, Week의 날짜별 묶음)에 넣을 때 쓴다.
 * - 하루 일정           : "09:00–10:00"
 * - 시작일              : "Starts 09:00 · until Dec 13"
 * - 종료일(마감일)      : "Ends today 10:00"
 * - 중간 날짜           : "Until Dec 13 10:00"
 */
export const formatEventTimeForDate = (event: CalendarEvent, viewDate: string) => {
  if (!isMultiDayEvent(event)) {
    return `${event.startTime}–${event.endTime}`;
  }

  if (viewDate === event.startDate) {
    return `Starts ${event.startTime} · until ${formatShortDate(event.endDate)}`;
  }

  if (viewDate === event.endDate) {
    return `Ends today ${event.endTime}`;
  }

  return `Until ${formatShortDate(event.endDate)} ${event.endTime}`;
};

/** 기준일(baseDate)에서 종료일까지 남은 날짜 수. 0이면 오늘 마감. */
export const getDaysUntil = (targetDate: string, baseDate: string) => {
  const target = parseDate(targetDate).getTime();
  const base = parseDate(baseDate).getTime();

  return Math.round((target - base) / (1000 * 60 * 60 * 24));
};

/** 앱 전체 언어를 영어로 통일하기 위해 요일 약어도 영어로 반환한다. */
export const getWeekdayLabel = (date: string) => {
  const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return labels[parseDate(date).getDay()];
};

export const getShortDateLabel = (date: string) => {
  const parsed = parseDate(date);
  return `${parsed.getMonth() + 1}/${parsed.getDate()}`;
};

export const getMinutesFromTime = (time: string) => {
  const [hour = "0", minute = "0"] = time.split(":");

  return Number(hour) * 60 + Number(minute);
};

export const clamp = (value: number, min: number, max: number) => {
  return Math.min(Math.max(value, min), max);
};
