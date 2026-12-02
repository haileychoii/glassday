/* eslint-disable react-refresh/only-export-components */
/**
 * ============================================================
 * [Figma Mapping] Shared Dashboard Data / Calendar + Career
 * ============================================================
 *
 * 화면 역할:
 * - CalendarWidget과 CareerWidget이 같은 일정/지원 정보를 읽고 수정하도록
 *   Dashboard 전역의 Calendar/Career Source of Truth를 제공한다.
 * - Calendar에서 Career 일정을 선택하면 Career detail을 여는 연결 상태도 관리한다.
 *
 * 렌더링 위치:
 * - Provider Parent: src/App.tsx
 * - Consumers: src/components/widgets/CalendarWidget.tsx,
 *   src/components/widgets/CareerWidget.tsx,
 *   src/components/widgets/TodayFocusWidget.tsx
 *
 * 데이터 연결:
 * - Hook: src/hooks/useLocalStorage.ts
 * - Types: src/types/dashboard.ts
 * - Storage: glassday.calendar.events.v1,
 *   glassday.career.applications.v2
 * - Cloud: src/context/CloudSyncContext.tsx가 위 key를 snapshot으로 동기화한다.
 *
 * Figma 구조:
 * - Calendar Event Card와 Career Application Card는 같은 Career record를
 *   서로 다른 화면 표현으로 보여준다.
 * - activeCareerDetailId는 Floating Detail Window의 Open/Closed Variant에 해당한다.
 *
 * 수정 영향:
 * - Career 날짜를 수정하면 연결된 Calendar event가 함께 갱신된다.
 * - Type 또는 저장 key를 변경할 때 CalendarWidget, CareerWidget,
 *   src/types/dashboard.ts, src/lib/glassdayStorage.ts를 함께 확인한다.
 * ============================================================
 */
import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useLocalStorage } from "../hooks/useLocalStorage";
import {
  getPastelColorById,
  getRandomPastelEventColor,
} from "../constants/colors";
import type {
  CalendarEvent,
  CareerAttachmentLink,
  CareerInterviewReview,
  CareerItem,
  CareerDocumentAttachment,
  CareerImageAttachment,
  CareerPriority,
  CareerStage,
  CareerStatus,
  CoverLetterItem,
} from "../types/dashboard";

const toLocalDateInput = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const createId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const createDefaultStages = (): CareerStage[] => [
  {
    id: createId(),
    label: "서류 제출",
    status: "todo",
    kind: "document-submit",
    calendarSync: false,
  },
  {
    id: createId(),
    label: "서류 발표",
    status: "todo",
    kind: "document-result",
    calendarSync: false,
  },
  {
    id: createId(),
    label: "필기 전형",
    status: "todo",
    kind: "written-exam",
    calendarSync: false,
  },
  { id: createId(), label: "1차 면접", status: "todo", kind: "interview-1", calendarSync: false },
  { id: createId(), label: "2차 면접", status: "todo", kind: "interview-2", calendarSync: false },
  { id: createId(), label: "최종 결과", status: "todo", kind: "final-result", calendarSync: false },
];

const normalizeCareerStageDateMode = (
  item: Partial<CareerStage>
): CareerStage["dateMode"] => {
  if (item.dateMode === "range") return "range";
  if (item.dateMode === "single") return "single";

  return item.endDate && item.date && item.endDate !== item.date
    ? "range"
    : "single";
};

const normalizeStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return value.filter((item): item is string => typeof item === "string");
};

const normalizeStages = (value: unknown): CareerStage[] => {
  if (!Array.isArray(value) || value.length === 0) return [];

  return value.map((item) => ({
    id: typeof item?.id === "string" ? item.id : createId(),
    label: typeof item?.label === "string" ? item.label : "Stage",
    status:
      item?.status === "doing" ||
      item?.status === "done" ||
      item?.status === "skipped"
        ? item.status
        : "todo",
    kind:
      item?.kind === "document-submit" ||
      item?.kind === "document-result" ||
      item?.kind === "assessment" ||
      item?.kind === "language-test" ||
      item?.kind === "written-exam" ||
      item?.kind === "written-exam-2" ||
      item?.kind === "written-result" ||
      item?.kind === "interview-1" ||
      item?.kind === "interview-2" ||
      item?.kind === "interview-3" ||
      item?.kind === "interview-result-1" ||
      item?.kind === "interview-result-2" ||
      item?.kind === "final-result" ||
      item?.kind === "other"
        ? item.kind
        : "other",
    dateMode: normalizeCareerStageDateMode(item),
    date: typeof item?.date === "string" ? item.date : "",
    time: typeof item?.time === "string" ? item.time : "",
    endDate: typeof item?.endDate === "string" ? item.endDate : "",
    endTime: typeof item?.endTime === "string" ? item.endTime : "",
    notes: typeof item?.notes === "string" ? item.notes : "",
    calendarSync:
      typeof item?.calendarSync === "boolean" ? item.calendarSync : false,
  }));
};

const normalizeCoverLetterItems = (
  value: unknown,
  fallbackQuestions: string[]
): CoverLetterItem[] => {
  if (Array.isArray(value) && value.length > 0) {
    return value.map((item) => ({
      id: typeof item?.id === "string" ? item.id : createId(),
      question:
        typeof item?.question === "string" ? item.question : "자소서 문항",
      status:
        item?.status === "drafting" || item?.status === "done"
          ? item.status
          : "todo",
      answer: typeof item?.answer === "string" ? item.answer : "",
      strategy:
        typeof item?.strategy === "string"
          ? item.strategy
          : typeof item?.memo === "string"
            ? item.memo
            : "",
      memo:
        typeof item?.memo === "string"
          ? item.memo
          : typeof item?.strategy === "string"
            ? item.strategy
            : "",
      answerLimit:
        typeof item?.answerLimit === "number" &&
        Number.isFinite(item.answerLimit)
          ? item.answerLimit
          : undefined,
    }));
  }

  return fallbackQuestions.map((question) => ({
    id: createId(),
    question,
    status: "todo",
    answer: "",
    strategy: "",
    memo: "",
    answerLimit: undefined,
  }));
};

const normalizeAttachmentLinks = (value: unknown): CareerAttachmentLink[] => {
  if (!Array.isArray(value)) return [];

  return value.map((item) => ({
    id: typeof item?.id === "string" ? item.id : createId(),
    label: typeof item?.label === "string" ? item.label : "Attachment",
    url: typeof item?.url === "string" ? item.url : "",
  }));
};

const normalizeInterviewReviews = (value: unknown): CareerInterviewReview[] => {
  if (!Array.isArray(value)) return [];

  return value.map((item) => ({
    id: typeof item?.id === "string" ? item.id : createId(),
    title: typeof item?.title === "string" ? item.title : "Interview Review",
    date: typeof item?.date === "string" ? item.date : "",
    notes: typeof item?.notes === "string" ? item.notes : "",
  }));
};

const normalizePriority = (value: unknown): CareerPriority => {
  if (value === "high" || value === "low") return value;
  return "medium";
};

const normalizeStatus = (value: unknown): CareerStatus => {
  const allowed: CareerStatus[] = [
    "Saved",
    "Preparing",
    "Applied",
    "Interview",
    "Offer",
    "Rejected",
    "Completed",
  ];

  return allowed.includes(value as CareerStatus)
    ? (value as CareerStatus)
    : "Preparing";
};

const defaultCalendarEvents: CalendarEvent[] = [
  {
    id: "daily-work",
    title: "Work Start",
    startDate: toLocalDateInput(),
    startTime: "08:40",
    endDate: toLocalDateInput(),
    endTime: "09:00",
    location: "",
    notes: "",
    source: "manual",
    color: getPastelColorById("daily-work"),
    googleSyncStatus: "not_synced",
  },
  {
    id: "daily-study",
    title: "NCS Study",
    startDate: toLocalDateInput(),
    startTime: "19:30",
    endDate: toLocalDateInput(),
    endTime: "21:00",
    location: "",
    notes: "",
    source: "manual",
    color: getPastelColorById("daily-study"),
    googleSyncStatus: "not_synced",
  },
];

const defaultApplications: CareerItem[] = [
  {
    id: "korean-re",
    company: "Korean Re",
    role: "Reinsurance Underwriter",
    status: "Preparing",
    priority: "high",
    starred: true,
    location: "Seoul",
    workType: "Full-time",
    deadline: "",
    applicationStartDate: "",
    applicationStartTime: "09:00",
    applicationEndDate: "",
    applicationEndTime: "23:59",
    postingUrl: "",
    jobDescription: "",
    coverLetterQuestions: ["지원 동기", "직무 관련 경험"],
    coverLetterItems: [
      {
        id: createId(),
        question: "지원 동기",
        status: "todo",
        answer: "",
        strategy: "",
        memo: "",
        answerLimit: undefined,
      },
      {
        id: createId(),
        question: "직무 관련 경험",
        status: "todo",
        answer: "",
        strategy: "",
        memo: "",
        answerLimit: undefined,
      },
    ],
    stages: createDefaultStages(),
    attachmentLinks: [],
    interviewReviews: [],
    notes: "",
    result: "",
    calendarColor: getPastelColorById("korean-re"),
  },
  {
    id: "rga",
    company: "RGA",
    role: "Actuarial Analyst",
    status: "Completed",
    priority: "medium",
    starred: false,
    location: "Seoul",
    workType: "Intern / Full-time",
    deadline: "",
    applicationStartDate: "",
    applicationStartTime: "09:00",
    applicationEndDate: "",
    applicationEndTime: "23:59",
    postingUrl: "",
    jobDescription:
      "IFRS17 Valuation, Treaty, Confirmation Letter, LCF, ER Grouping 관련 경험 정리",
    coverLetterQuestions: ["영어 문서 활용 경험", "IFRS17 Valuation 경험"],
    coverLetterItems: [
      {
        id: createId(),
        question: "영어 문서 활용 경험",
        status: "todo",
        answer: "",
        strategy: "",
        memo: "",
        answerLimit: undefined,
      },
      {
        id: createId(),
        question: "IFRS17 Valuation 경험",
        status: "todo",
        answer: "",
        strategy: "",
        memo: "",
        answerLimit: undefined,
      },
    ],
    stages: createDefaultStages(),
    attachmentLinks: [],
    interviewReviews: [],
    notes: "",
    result: "",
    calendarColor: getPastelColorById("rga"),
  },
];

const normalizeCareerItem = (item: Partial<CareerItem>): CareerItem => {
  const coverLetterQuestions = normalizeStringArray(item.coverLetterQuestions);

  return {
    id: item.id ?? createId(),
    company: item.company ?? "New Company",
    role: item.role ?? "New Position",
    status: normalizeStatus(item.status),
    priority: normalizePriority(item.priority),
    starred: Boolean(item.starred),

    location: item.location ?? "",
    workType: item.workType ?? "",
    deadline: item.deadline ?? "",

    applicationStartDate: item.applicationStartDate ?? "",
    applicationStartTime: item.applicationStartTime ?? "09:00",
    applicationEndDate: item.applicationEndDate ?? item.deadline ?? "",
    applicationEndTime: item.applicationEndTime ?? "23:59",

    postingUrl: item.postingUrl ?? "",
    jobDescription: item.jobDescription ?? "",

    applicationFiles: normalizeCareerDocuments(item.applicationFiles),

    jobImages: normalizeCareerImages(item.jobImages),
    noteImages: normalizeCareerImages(item.noteImages),

    coverLetterQuestions,
    coverLetterItems: normalizeCoverLetterItems(
      item.coverLetterItems,
      coverLetterQuestions
    ),

    stages: normalizeStages(item.stages),
    attachmentLinks: normalizeAttachmentLinks(item.attachmentLinks),
    interviewReviews: normalizeInterviewReviews(item.interviewReviews),

    result: item.result ?? "",
    notes: item.notes ?? "",
    calendarColor: item.calendarColor ?? getPastelColorById(item.id ?? "career"),

    createdAt: item.createdAt ?? new Date().toISOString(),
    updatedAt: item.updatedAt ?? new Date().toISOString(),
  };
};

const addOneHour = (time: string) => {
  const [hour = "09", minute = "00"] = time.split(":");
  const totalMinutes =
    Number.parseInt(hour, 10) * 60 + Number.parseInt(minute, 10) + 60;
  const nextHour = Math.floor((totalMinutes % (24 * 60)) / 60);
  const nextMinute = totalMinutes % 60;

  return `${String(nextHour).padStart(2, "0")}:${String(nextMinute).padStart(
    2,
    "0"
  )}`;
};

const createCareerStageCalendarEvent = (
  career: CareerItem,
  stage: CareerStage
): CalendarEvent | null => {
  if (!stage.date || stage.calendarSync === false) return null;

  const startTime = stage.time || "09:00";
  const isSingleDay = stage.dateMode !== "range";
  const endDate = isSingleDay ? stage.date : stage.endDate || stage.date;
  const endTime = stage.endTime || addOneHour(startTime);

  return {
    id: `career-${career.id}-stage-${stage.id}`,
    title: `${career.company || "Company"} · ${stage.label || "Career Step"}`,
    startDate: stage.date,
    startTime,
    endDate,
    endTime,
    location: career.location,
    notes: [
      career.role,
      stage.status === "skipped" ? "Status: skipped" : "",
      stage.notes,
      career.postingUrl ? `Posting: ${career.postingUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    source: "career",
    sourceId: career.id,
    careerApplicationId: career.id,
    careerStageId: stage.id,
    color: career.calendarColor ?? getPastelColorById(career.id),
    googleSyncStatus: "not_synced",
  };
};

const createCareerApplicationCalendarEvent = (
  career: CareerItem
): CalendarEvent | null => {
  const startDate = career.applicationStartDate || career.applicationEndDate;
  const endDate = career.applicationEndDate || career.applicationStartDate;

  if (!startDate && !endDate) return null;

  return {
    id: `career-${career.id}`,
    title: `${career.company || "Company"} · 서류 접수`,
    startDate: startDate || endDate,
    startTime: career.applicationStartTime || "09:00",
    endDate: endDate || startDate,
    endTime: career.applicationEndTime || "23:59",
    location: career.location,
    notes: [
      career.role,
      career.postingUrl ? `Posting: ${career.postingUrl}` : "",
      career.jobDescription,
      career.notes,
    ]
      .filter(Boolean)
      .join("\n"),
    source: "career",
    sourceId: career.id,
    careerApplicationId: career.id,
    color: career.calendarColor ?? getPastelColorById(career.id),
    googleSyncStatus: "not_synced",
  };
};

const createCareerCalendarEvents = (career: CareerItem): CalendarEvent[] => {
  /* Keep both the application window and its dated selection stages linked
     to the Career record. Calendar edits write back to their owning fields. */
  return [
    createCareerApplicationCalendarEvent(career),
    ...(career.stages ?? []).map((stage) =>
      createCareerStageCalendarEvent(career, stage)
    ),
  ].filter((event): event is CalendarEvent => Boolean(event));
};

const getCareerDedupeKey = (career: CareerItem) =>
  [
    career.company.trim().toLowerCase(),
    career.role.trim().toLowerCase(),
    career.postingUrl.trim().toLowerCase(),
  ].join("|");

const dedupeCareerApplications = (items: CareerItem[]) => {
  /* Local-first duplicate guard
     Some old snapshots contain the same company/role more than once. Keep the
     latest edited record per company+role+posting URL so the dashboard shows
     one company card while preserving genuinely different roles.
     같은 회사/직무/공고 URL이면 가장 최근 수정본 하나만 남긴다. */
  const byKey = new Map<string, CareerItem>();

  items.map(normalizeCareerItem).forEach((career) => {
    const key = getCareerDedupeKey(career) || career.id;
    const current = byKey.get(key);

    if (!current) {
      byKey.set(key, career);
      return;
    }

    const currentTime = Date.parse(current.updatedAt ?? current.createdAt ?? "");
    const nextTime = Date.parse(career.updatedAt ?? career.createdAt ?? "");

    if (
      (Number.isFinite(nextTime) ? nextTime : 0) >=
      (Number.isFinite(currentTime) ? currentTime : 0)
    ) {
      byKey.set(key, career);
    }
  });

  return Array.from(byKey.values());
};

const syncCareerEventIntoCalendar = (
  career: CareerItem,
  events: CalendarEvent[]
): CalendarEvent[] => {
  const careerEvents = createCareerCalendarEvents(career);
  const existingCareerEvents = events.filter(
    (event) =>
      event.source === "career" &&
      (event.sourceId === career.id ||
        event.careerApplicationId === career.id)
  );
  const existingById = new Map(
    existingCareerEvents.map((event) => [event.id, event])
  );

  const manualEvents = events.filter(
    (event) =>
      !(
        event.source === "career" &&
        (event.sourceId === career.id ||
          event.careerApplicationId === career.id)
      )
  );

  return manualEvents.concat(
    careerEvents.map((careerEvent) => {
      const existingEvent = existingById.get(careerEvent.id);

      if (!existingEvent) return careerEvent;

      return {
        ...existingEvent,
        ...careerEvent,
        googleEventId: existingEvent.googleEventId,
        googleSyncStatus:
          existingEvent.googleEventId &&
          existingEvent.googleSyncStatus === "synced"
            ? "pending"
            : existingEvent.googleSyncStatus ?? "not_synced",
      };
    })
  );
};

type DashboardDataContextValue = {
  /** CalendarWidget이 표시하는 수동 일정과 Career 연동 일정을 합친 목록. */
  calendarEvents: CalendarEvent[];
  /** CareerWidget의 List/Board와 Career detail이 공유하는 지원 목록. */
  careerApplications: CareerItem[];

  /** 현재 열린 Career detail의 record id. null이면 detail window가 닫힌 상태다. */
  activeCareerDetailId: string | null;
  openCareerDetail: (id: string) => void;
  closeCareerDetail: () => void;

  addCalendarEvent: (patch?: Partial<CalendarEvent>) => CalendarEvent;
  updateCalendarEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  removeCalendarEvent: (id: string) => void;

  addCareerApplication: (patch?: Partial<CareerItem>) => CareerItem;
  updateCareerApplication: (id: string, patch: Partial<CareerItem>) => void;
  removeCareerApplication: (id: string) => void;
};

const DashboardDataContext = createContext<DashboardDataContextValue | null>(
  null
);

/**
 * DashboardDataProvider
 *
 * App 아래의 모든 Dashboard tab이 Calendar/Career 데이터를 공유하도록 감싼다.
 * Wide와 Laptop은 Grid layout만 따로 저장하며, 이 Provider의 사용자 데이터는
 * 공통으로 사용한다. activeCareerDetailId만 일시적인 React state이고 나머지는
 * useLocalStorage를 통해 새로고침 후에도 유지된다.
 */
export const DashboardDataProvider = ({ children }: { children: ReactNode }) => {
  const [activeCareerDetailId, setActiveCareerDetailId] = useState<
    string | null
  >(null);

  const { value: rawCalendarEvents, setValue: setCalendarEvents } =
    useLocalStorage<CalendarEvent[]>(
      "glassday.calendar.events.v1",
      defaultCalendarEvents
    );

  const { value: rawCareerApplications, setValue: setCareerApplications } =
    useLocalStorage<CareerItem[]>(
      "glassday.career.applications.v2",
      defaultApplications
    );

  /*
   * Storage migration boundary:
   * 이전 snapshot에 빠진 색상/배열 필드는 렌더링 전에 보정한다.
   * 저장 데이터 호환을 유지하는 영역이므로 UI 기본값 변경과 분리해서 다룬다.
   */
  const calendarEvents = rawCalendarEvents.map((event) => ({
    ...event,
    color: event.color ?? getPastelColorById(event.id),
  }));

  const careerApplications = dedupeCareerApplications(rawCareerApplications);

  useEffect(() => {
    const deduped = dedupeCareerApplications(rawCareerApplications);

    if (deduped.length !== rawCareerApplications.length) {
      setCareerApplications(deduped);
    }
  }, [rawCareerApplications, setCareerApplications]);

  useEffect(() => {
    /* Earlier versions defaulted every selection stage to Calendar sync ON.
       These were defaults, not explicit user choices. Start with the requested
       application-window-only calendar and let users opt individual stages in. */
    const migrationKey = "glassday.career-stage-calendar-opt-in.v1";
    try {
      if (window.localStorage.getItem(migrationKey)) return;

      setCareerApplications((items) =>
        items.map((item) => ({
          ...item,
          stages: (item.stages ?? []).map((stage) => ({
            ...stage,
            calendarSync: false,
          })),
        }))
      );
      window.localStorage.setItem(migrationKey, "done");
    } catch {
      /* If local storage is unavailable, defaults and per-stage toggles still work. */
    }
  }, [setCareerApplications]);

  useEffect(() => {
    /* Career의 지원 기간을 Calendar event로 투영한다.
       Figma에서는 서로 다른 Component지만 데이터 record는 연결되어 있다. */
    setCalendarEvents((prev) =>
      dedupeCareerApplications(rawCareerApplications)
        .reduce<CalendarEvent[]>(
          (events, career) => syncCareerEventIntoCalendar(career, events),
          prev.map((event) => ({
            ...event,
            color: event.color ?? getPastelColorById(event.id),
          }))
        )
    );
  }, [rawCareerApplications, setCalendarEvents]);

  const openCareerDetail = (id: string) => {
    setActiveCareerDetailId(id);
  };

  const closeCareerDetail = () => {
    setActiveCareerDetailId(null);
  };

  const addCalendarEvent = (patch: Partial<CalendarEvent> = {}) => {
    const today = toLocalDateInput();
    const eventId = patch.id ?? createId();

    const newEvent: CalendarEvent = {
      id: eventId,
      title: patch.title ?? "New Event",
      startDate: patch.startDate ?? today,
      startTime: patch.startTime ?? "09:00",
      endDate: patch.endDate ?? patch.startDate ?? today,
      endTime: patch.endTime ?? "10:00",
      location: patch.location ?? "",
      notes: patch.notes ?? "",
      source: patch.source ?? "manual",
      sourceId: patch.sourceId,
      careerApplicationId: patch.careerApplicationId,
      careerStageId: patch.careerStageId,
      color: patch.color ?? getRandomPastelEventColor(),
      googleEventId: patch.googleEventId,
      googleSyncStatus: patch.googleSyncStatus ?? "not_synced",
    };

    setCalendarEvents((prev) => [newEvent, ...prev]);
    return newEvent;
  };

  const updateCalendarEvent = (id: string, patch: Partial<CalendarEvent>) => {
    const target = calendarEvents.find((event) => event.id === id);
    if (!target) return;

    const updatedEvent: CalendarEvent = {
      ...target,
      ...patch,
      color: patch.color ?? target.color ?? getPastelColorById(target.id),
      googleSyncStatus:
        target.googleEventId && target.googleSyncStatus === "synced"
          ? "pending"
          : target.googleSyncStatus ?? "not_synced",
    };

    setCalendarEvents((prev) =>
      prev.map((event) => (event.id === id ? updatedEvent : event))
    );

    if (updatedEvent.source === "career") {
      const careerId =
        updatedEvent.sourceId ?? updatedEvent.careerApplicationId;

      if (!careerId) return;

      setCareerApplications((prev) =>
        prev.map((item) => {
          const career = normalizeCareerItem(item);

          if (career.id !== careerId) return career;

          if (updatedEvent.careerStageId) {
            return normalizeCareerItem({
              ...career,
              stages: (career.stages ?? []).map((stage) =>
                stage.id === updatedEvent.careerStageId
                  ? {
                      ...stage,
                      dateMode:
                        updatedEvent.endDate &&
                        updatedEvent.endDate !== updatedEvent.startDate
                          ? "range"
                          : "single",
                      date: updatedEvent.startDate,
                      time: updatedEvent.startTime,
                      endDate: updatedEvent.endDate,
                      endTime: updatedEvent.endTime,
                      notes: updatedEvent.notes,
                    }
                  : stage
              ),
              location: updatedEvent.location,
              calendarColor: updatedEvent.color ?? career.calendarColor,
              updatedAt: new Date().toISOString(),
            });
          }

          return normalizeCareerItem({
            ...career,
            applicationStartDate: updatedEvent.startDate,
            applicationStartTime: updatedEvent.startTime,
            applicationEndDate: updatedEvent.endDate,
            applicationEndTime: updatedEvent.endTime,
            deadline: updatedEvent.endDate,
            location: updatedEvent.location,
            calendarColor: updatedEvent.color ?? career.calendarColor,
            updatedAt: new Date().toISOString(),
          });
        })
      );
    }
  };

  const removeCalendarEvent = (id: string) => {
    const target = calendarEvents.find((event) => event.id === id);

    setCalendarEvents((prev) => prev.filter((event) => event.id !== id));

    if (target?.source === "career") {
      const careerId = target.sourceId ?? target.careerApplicationId;

      if (!careerId) return;

      setCareerApplications((prev) =>
        prev.map((item) => {
          const career = normalizeCareerItem(item);

          if (career.id !== careerId) return career;

          if (target.careerStageId) {
            return normalizeCareerItem({
              ...career,
              stages: (career.stages ?? []).map((stage) =>
                stage.id === target.careerStageId
                  ? {
                      ...stage,
                      calendarSync: false,
                    }
                  : stage
              ),
              updatedAt: new Date().toISOString(),
            });
          }

          return normalizeCareerItem({
            ...career,
            applicationStartDate: "",
            applicationStartTime: "09:00",
            applicationEndDate: "",
            applicationEndTime: "23:59",
            deadline: "",
            updatedAt: new Date().toISOString(),
          });
        })
      );
    }
  };

  const addCareerApplication = (patch: Partial<CareerItem> = {}) => {
    const id = patch.id ?? createId();

    const newItem = normalizeCareerItem({
      id,
      company: "New Company",
      role: "New Position",
      status: "Preparing",
      priority: "medium",
      starred: false,
      calendarColor: patch.calendarColor ?? getRandomPastelEventColor(),
      ...patch,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    setCareerApplications((prev) => [
      newItem,
      ...prev.map(normalizeCareerItem),
    ]);

    setCalendarEvents((prev) => syncCareerEventIntoCalendar(newItem, prev));
    setActiveCareerDetailId(newItem.id);

    return newItem;
  };

  const updateCareerApplication = (
    id: string,
    patch: Partial<CareerItem>
  ) => {
    const current = careerApplications.find((item) => item.id === id);
    if (!current) return;

    const updatedCareer = normalizeCareerItem({
      ...current,
      ...patch,
      deadline: patch.applicationEndDate ?? patch.deadline ?? current.deadline,
      calendarColor:
        patch.calendarColor ??
        current.calendarColor ??
        getPastelColorById(current.id),
      updatedAt: new Date().toISOString(),
    });

    setCareerApplications((prev) =>
      prev.map((item) => {
        const career = normalizeCareerItem(item);
        return career.id === id ? updatedCareer : career;
      })
    );

    setCalendarEvents((prev) =>
      syncCareerEventIntoCalendar(updatedCareer, prev)
    );
  };

  const removeCareerApplication = (id: string) => {
    setCareerApplications((prev) =>
      prev.filter((item) => normalizeCareerItem(item).id !== id)
    );

    setCalendarEvents((prev) =>
      prev.filter(
        (event) =>
          !(
            event.source === "career" &&
            (event.sourceId === id || event.careerApplicationId === id)
          )
      )
    );

    if (activeCareerDetailId === id) {
      setActiveCareerDetailId(null);
    }
  };

  return (
    /* Data Layer: App Shell 및 Floating Window가 동일한 Provider value를 사용한다. */
    <DashboardDataContext.Provider
      value={{
        calendarEvents,
        careerApplications,

        activeCareerDetailId,
        openCareerDetail,
        closeCareerDetail,

        addCalendarEvent,
        updateCalendarEvent,
        removeCalendarEvent,

        addCareerApplication,
        updateCareerApplication,
        removeCareerApplication,
      }}
    >
      {children}
    </DashboardDataContext.Provider>
  );
};

/** Provider 밖에서 잘못 호출되는 것을 즉시 알리기 위한 전용 접근 Hook. */
export const useDashboardData = () => {
  const context = useContext(DashboardDataContext);

  if (!context) {
    throw new Error("useDashboardData must be used inside DashboardDataProvider");
  }

  return context;
};

/* Career image migration
   Older saved careers have no image arrays. Both job and Notes attachments use
   this guard so malformed data cannot block an old local/cloud snapshot.
   이전 저장 데이터에 사진 필드가 없어도 두 갤러리 모두 빈 배열로 안전하게 복구됩니다. */
const normalizeCareerImages = (value: unknown): CareerImageAttachment[] => {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (
      typeof item?.id !== "string" ||
      typeof item?.dataUrl !== "string" ||
      !item.dataUrl.startsWith("data:image/")
    ) {
      return [];
    }

    return [
      {
        id: item.id,
        name: typeof item?.name === "string" ? item.name : "Job image",
        dataUrl: item.dataUrl,
        createdAt:
          typeof item?.createdAt === "string"
            ? item.createdAt
            : new Date().toISOString(),
      },
    ];
  });
};

/* Career document migration
   기존 지원 데이터에는 applicationFiles가 없으므로 빈 목록으로 복구합니다.
   URL, 백업, 클라우드 snapshot에서 잘못된 항목이 들어와도 UI가 깨지지 않게 검사합니다.
*/
const normalizeCareerDocuments = (value: unknown): CareerDocumentAttachment[] => {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (
      typeof item?.id !== "string" ||
      typeof item?.name !== "string" ||
      typeof item?.dataUrl !== "string" ||
      !item.dataUrl.startsWith("data:")
    ) {
      return [];
    }

    return [{
      id: item.id,
      name: item.name,
      dataUrl: item.dataUrl,
      mimeType: typeof item.mimeType === "string" ? item.mimeType : "application/octet-stream",
      size: Number.isFinite(item.size) ? Math.max(0, item.size) : 0,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString(),
    }];
  });
};
