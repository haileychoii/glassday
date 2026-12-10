/**
 * ============================================================
 * [Figma Mapping] Dashboard / Today Focus Widget
 * ============================================================
 *
 * 화면 역할: 오늘의 할 일, 일정, Career deadline, pinned Memo를 한곳에 요약한다.
 * 요약 항목을 선택하면 원본 Calendar/Career/Memo Widget과 detail로 이동한다.
 *
 * 연결:
 * - Renderer: src/components/grid/DashboardGrid.tsx (WidgetId: today)
 * - Shared Context: src/context/DashboardDataContext.tsx
 * - Local tasks: useLocalStorage / glassday.todayFocus.tasks.v1
 * - Cross-widget action: src/constants/widgetNavigation.ts
 * - Style: src/styles/widgets/today-focus.css, responsive.css, theme overrides
 *
 * Figma 구조: Hero Summary, Top Tasks, Linked Mini Lists, Pinned Memo, Alert State
 * Variants: Default / Empty / Has Urgent Item / Compact
 * ============================================================
 */
import { useMemo } from "react";
import {
  AlertCircle,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Circle,
  Pin,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
} from "lucide-react";

import { GlassCard } from "../glass/GlassCard";
import { useDashboardData } from "../../context/DashboardDataContext";
import {
  openCalendarEvent,
  openMemoNote,
  openWidget,
} from "../../constants/widgetNavigation";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
/* Calendar 시간 라벨 공통 함수.
   Today Focus의 Calendar 미니 목록이 Calendar 위젯(Day/Week 목록)과
   같은 규칙으로 시간을 표시하도록 calendarUtils.ts의 함수를 재사용한다. */
import { formatEventTimeForDate } from "./calendar/calendarUtils";

type FocusTask = {
  id: string;
  text: string;
  done: boolean;
};

type MemoNotePreview = {
  id: string;
  title?: string;
  html?: string;
  pinned?: boolean;
  updatedAt?: number;
};

const createId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `focus-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const defaultFocusTasks: FocusTask[] = [
  {
    id: "focus-1",
    text: "Check today’s calendar",
    done: false,
  },
  {
    id: "focus-2",
    text: "Review career deadlines",
    done: false,
  },
  {
    id: "focus-3",
    text: "Write one useful memo",
    done: false,
  },
];

const toLocalDateInput = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getDateDiff = (targetDate: string, baseDate: string) => {
  const target = new Date(`${targetDate}T00:00:00`).getTime();
  const base = new Date(`${baseDate}T00:00:00`).getTime();

  return Math.ceil((target - base) / (1000 * 60 * 60 * 24));
};

const stripHtml = (html = "") => {
  const temp = document.createElement("div");
  temp.innerHTML = html;

  return temp.innerText.replace(/\s+/g, " ").trim();
};

const getMemoTitle = (memo: MemoNotePreview) => {
  const plain = stripHtml(memo.html);
  const firstLine = plain.split(/\r?\n/).find(Boolean);

  return memo.title || firstLine || "Pinned memo";
};

const getMemoPreview = (memo: MemoNotePreview) => {
  const plain = stripHtml(memo.html);

  return plain || "No memo content yet.";
};

/* Today Focus is a cross-widget summary surface.
   Each block here should either summarize local state or deep-link the user
   into the owning widget (calendar, career, memo). */
/** 자체 task와 다른 Widget의 공유 데이터를 함께 조합하는 Dashboard summary component. */
export const TodayFocusWidget = () => {
  const { calendarEvents, careerApplications, openCareerDetail } =
    useDashboardData();

  const today = toLocalDateInput();

  const { value: focusTasks, setValue: setFocusTasks } = useLocalStorage<
    FocusTask[]
  >("glassday.todayFocus.tasks.v1", defaultFocusTasks);
  const { value: memoNotesV2 } = useLocalStorage<MemoNotePreview[]>(
    "glassday.memo.notes.v2",
    []
  );
  const { value: memoNotesV1 } = useLocalStorage<MemoNotePreview[]>(
    "glassday.memo.notes.v1",
    []
  );

  const todayEvents = useMemo(() => {
    return calendarEvents
      .filter((event) => event.startDate <= today && event.endDate >= today)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .slice(0, 4);
  }, [calendarEvents, today]);

  const urgentCareers = useMemo(() => {
    return careerApplications
      .map((item) => {
        const deadline =
          item.applicationEndDate || item.deadline || item.applicationStartDate;
        const dDay = deadline ? getDateDiff(deadline, today) : 999;

        return {
          ...item,
          deadline,
          dDay,
        };
      })
      .filter((item) => item.deadline && item.dDay >= 0 && item.dDay <= 7)
      .sort((a, b) => a.dDay - b.dDay)
      .slice(0, 4);
  }, [careerApplications, today]);

  const pinnedMemos = useMemo(() => {
    /* Live pinned memo reader:
       useLocalStorage subscribes to the same storage event bridge used by
       MemoWidget and CloudSync. Pin/unpin changes therefore refresh Today
       Focus without a reload. / 메모 pin 변경이 즉시 Today Focus에 반영된다. */
    const source = memoNotesV2.length > 0 ? memoNotesV2 : memoNotesV1;

    return source
      .filter((memo) => memo.pinned)
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
      .slice(0, 2);
  }, [memoNotesV1, memoNotesV2]);

  /* ------------------------------------------------------------
     Hero "N things need attention" count (deduplicated)
     ------------------------------------------------------------
     무엇을 세는가:
     - todayEvents   : 오늘 날짜에 걸쳐 있는 Calendar 일정 (위 useMemo)
     - urgentCareers : 마감이 0~7일 남은 Career 지원 건 (위 useMemo)

     왜 단순 합계가 아닌가:
     Career 위젯(src/components/widgets/CareerWidget.tsx)은 지원 기간을
     Calendar 일정으로도 "투영(projection)"해서 calendarEvents에 넣는다.
     이때 생성된 CalendarEvent는 source === "career" 이고
     careerApplicationId(또는 구버전 데이터는 sourceId)에 원본 Career id를 담는다.
     (타입 정의: src/types/dashboard.ts 의 CalendarEvent)
     그래서 "하나손해보험 · 서류 접수" 같은 항목은 Calendar 목록과 Career 목록에
     둘 다 나타나고, 예전처럼 length를 더하면 같은 일이 두 번 세어졌다.

     해결:
     - 각 항목을 "career:<id>" 또는 "event:<id>" 키로 바꿔 Set에 넣는다.
     - Career 투영 일정은 원본 Career id 키를 쓰므로 Career 항목과 같은 키가 되어
       자동으로 한 번만 세어진다.
     - 투영 연결 id가 없는 오래된 데이터를 위해, 일정 제목이 "회사명 · ..." 으로
       시작하면 같은 Career로 보는 보조 규칙도 둔다. */
  const attentionCount = useMemo(() => {
    const keys = new Set<string>();

    urgentCareers.forEach((item) => keys.add(`career:${item.id}`));

    todayEvents.forEach((event) => {
      const linkedCareerId = event.careerApplicationId ?? event.sourceId;

      if (event.source === "career" && linkedCareerId) {
        keys.add(`career:${linkedCareerId}`);
        return;
      }

      const titleMatchedCareer = urgentCareers.find(
        (item) => item.company && event.title.startsWith(`${item.company} ·`)
      );

      keys.add(
        titleMatchedCareer
          ? `career:${titleMatchedCareer.id}`
          : `event:${event.id}`
      );
    });

    return keys.size;
  }, [todayEvents, urgentCareers]);

  const completedTasks = focusTasks.filter((task) => task.done).length;
  const taskProgress =
    focusTasks.length > 0
      ? Math.round((completedTasks / focusTasks.length) * 100)
      : 0;

  const addTask = () => {
    setFocusTasks((prev) => [
      ...prev,
      {
        id: createId(),
        text: "New focus task",
        done: false,
      },
    ]);
  };

  const updateTask = (id: string, patch: Partial<FocusTask>) => {
    setFocusTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? {
              ...task,
              ...patch,
            }
          : task
      )
    );
  };

  const removeTask = (id: string) => {
    setFocusTasks((prev) => prev.filter((task) => task.id !== id));
  };

  const handleOpenCalendarItem = (eventId: string) => {
    openWidget({ widgetId: "calendar" });
    openCalendarEvent({ eventId });
  };

  const handleOpenCareerItem = (careerId: string) => {
    openCareerDetail(careerId);
    openWidget({ widgetId: "career", preferredTabId: "career" });
  };

  const handleOpenMemoItem = (noteId: string) => {
    openWidget({ widgetId: "memo", preferredTabId: "memo" });
    openMemoNote({ noteId });
  };

  return (
    <GlassCard
      className="today-focus-widget"
      title="Today Focus"
      subtitle={`${today} · ${taskProgress}% clear`}
      icon={<Sparkles className="w-4 h-4" />}
      actions={
        <button
          type="button"
          onClick={addTask}
          className="glass-button h-8 w-8 flex items-center justify-center"
          title="Add focus task"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      }
    >
      <div className="today-focus">
        {/* Figma Frame: Hero Summary / Horizontal Auto Layout / Space Between */}
        <section className="today-focus-hero">
          <div>
            <div className="today-focus-kicker">Today</div>
            <div className="today-focus-main">
              {/* attentionCount: Calendar 일정 + Career 마감을 중복 없이 센 값.
                  계산 방식은 위 attentionCount useMemo 주석 참고. */}
              {attentionCount > 0
                ? `${attentionCount} ${attentionCount === 1 ? "thing needs" : "things need"} attention`
                : "A clean day"}
            </div>
          </div>

          <div className="today-focus-progress" role="progressbar" aria-label="Focus tasks completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={taskProgress}>
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <circle className="today-focus-progress-track" cx="24" cy="24" r="20" />
              {/* 진행 링의 채워진 부분.
                  stroke-linecap: round(today-focus.css의 .today-focus-progress-value)
                  때문에 dasharray가 "0 100"이어도 선 끝 캡이 그려져 0%일 때
                  링 위쪽에 점 하나가 찍혔다. 0%면 아예 그리지 않는다. */}
              {taskProgress > 0 && (
                <circle className="today-focus-progress-value" cx="24" cy="24" r="20" pathLength="100" strokeDasharray={`${taskProgress} 100`} />
              )}
            </svg>
            <span>{taskProgress}%</span>
          </div>
        </section>

        {/* Figma Frame: Editable focus task list. The list scrolls internally
            so older saved tasks remain reachable without pushing out summaries. */}
        <section className="today-focus-section">
          <div className="today-focus-section-title">
            <Check className="w-3.5 h-3.5" />
            Focus tasks
          </div>

          <div className="today-focus-task-list">
            {focusTasks.map((task) => (
              <div
                key={task.id}
                className={cn("today-focus-task", task.done && "is-done")}
              >
                <button
                  type="button"
                  onClick={() =>
                    updateTask(task.id, {
                      done: !task.done,
                    })
                  }
                  className="today-focus-check"
                  aria-label={task.done ? "Mark task as incomplete" : "Mark task as complete"}
                  title={task.done ? "Mark as incomplete" : "Mark as complete"}
                >
                  {task.done ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Circle className="w-3 h-3" />
                  )}
                </button>

                <input
                  value={task.text}
                  onChange={(e) =>
                    updateTask(task.id, {
                      text: e.target.value,
                    })
                  }
                  spellCheck={false}
                  className="today-focus-task-input"
                  title={task.text || "Focus task"}
                />

                <button
                  type="button"
                  onClick={() => removeTask(task.id)}
                  className="today-focus-delete"
                  aria-label="Delete focus task"
                  title="Delete task"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Figma Frame: Linked Summaries / Responsive Grid / Calendar + Career */}
        <div className="today-focus-grid">
          <section className="today-focus-section">
            <div className="today-focus-section-title">
              <CalendarDays className="w-3.5 h-3.5" />
              Calendar
            </div>

            <div className="today-focus-mini-list">
              {todayEvents.length === 0 ? (
                <div className="today-focus-empty">No events today.</div>
              ) : (
                todayEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => handleOpenCalendarItem(event.id)}
                    className="today-focus-mini-item is-clickable"
                  >
                    <span
                      className="today-focus-color"
                      style={{
                        backgroundColor: event.color || "#DCEBFF",
                      }}
                    />
                    <div className="min-w-0">
                      <strong>{event.title}</strong>
                      {/* 여러 날에 걸친 일정(예: 11/30~12/13 서류 접수)은
                          "09:00–23:59"처럼 시작/종료 시각만 붙이면 오늘 하루 일정으로
                          오해된다. formatEventTimeForDate가 오늘 기준으로
                          "Until Dec 13 23:59" / "Ends today 10:00" 등으로 바꿔 준다. */}
                      <span>{formatEventTimeForDate(event, today)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="today-focus-section">
            <div className="today-focus-section-title">
              <BriefcaseBusiness className="w-3.5 h-3.5" />
              Career
            </div>

            <div className="today-focus-mini-list">
              {urgentCareers.length === 0 ? (
                <div className="today-focus-empty">No urgent deadline.</div>
              ) : (
                urgentCareers.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenCareerItem(item.id)}
                    className="today-focus-career-item is-clickable"
                  >
                    <div className="min-w-0">
                      <strong>{item.company}</strong>
                      <span>{item.role}</span>
                    </div>

                    <div
                      className={cn(
                        "today-focus-dday",
                        item.dDay <= 1 && "is-danger"
                      )}
                    >
                      {item.dDay === 0 ? "D-Day" : `D-${item.dDay}`}
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        </div>

        <section className="today-focus-section">
          <div className="today-focus-section-title">
            <Pin className="w-3.5 h-3.5" />
            Pinned Memo
          </div>

          <div className="today-focus-memo-list">
            {pinnedMemos.length === 0 ? (
              <div className="today-focus-empty-memo">
                <StickyNote aria-hidden="true" />
                <div>
                  <strong>No pinned memo</strong>
                  <span>Pin a note to keep it handy here.</span>
                </div>
                <button
                  type="button"
                  className="today-focus-empty-memo-action"
                  onClick={() =>
                    openWidget({ widgetId: "memo", preferredTabId: "memo" })
                  }
                >
                  Open Memo
                </button>
              </div>
            ) : (
              pinnedMemos.map((memo) => (
                <button
                  key={memo.id}
                  type="button"
                  onClick={() => handleOpenMemoItem(memo.id)}
                  className="today-focus-memo is-clickable"
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  <div className="min-w-0">
                    <strong>{getMemoTitle(memo)}</strong>
                    <span>{getMemoPreview(memo)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {(todayEvents.length > 0 || urgentCareers.some((item) => item.dDay <= 1)) && (
          <div className="today-focus-alert">
            <AlertCircle className="w-3.5 h-3.5" />
            {urgentCareers.some((item) => item.dDay === 0)
              ? "Some applications close today."
              : "You have something scheduled today."}
          </div>
        )}
      </div>
    </GlassCard>
  );
};
