/**
 * ============================================================
 * [Figma Mapping] Dashboard / Alert Center Widget
 * ============================================================
 *
 * 화면 역할: Career, Journal, Study 저장 상태를 읽어 마감/미작성/학습 알림을 요약한다.
 * Renderer: DashboardGrid (WidgetId: alerts)
 * Data: studyUtils + legacy-compatible Career/Journal localStorage reader
 * Style: src/styles/widgets/alert-center.css 및 theme overrides
 *
 * Figma 구조: Header Refresh Action + Scrollable Alert Row list
 * Alert Variants: danger / warning / info / success
 * 이 Widget은 읽기 전용 summary이며 원본 record를 직접 수정하지 않는다.
 * ============================================================
 */
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileText,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import { GlassCard } from "../glass/GlassCard";
import {
  getStudyPlannerTotalMinutes,
  readStudyPlannerStorage,
} from "./study/studyUtils";

type AlertTone = "danger" | "warning" | "info" | "success";

type AlertItem = {
  id: string;
  title: string;
  description: string;
  meta: string;
  tone: AlertTone;
  icon: ReactNode;
};

type StoredCareerItem = {
  id?: string;
  company?: string;
  role?: string;
  status?: string;
  deadline?: string;
  applicationEndDate?: string;
  coverLetterItems?: Array<{
    status?: string;
  }>;
};

type StoredJournalEntry = {
  date?: string;
  reflection?: string;
  workLog?: string;
  learned?: string;
  careerMaterial?: string;
};

const CAREER_STORAGE_KEY = "glassday.career.items.v1";
const JOURNAL_STORAGE_KEY = "glassday.journal.entries.v1";

const pad2 = (value: number) => String(value).padStart(2, "0");

const toDateString = (date: Date) => {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate()
  )}`;
};

const todayString = () => toDateString(new Date());

const parseJsonArray = <T,>(key: string): T[] => {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];

    const parsed = JSON.parse(raw) as unknown;

    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
};

const getDday = (dateString?: string) => {
  if (!dateString) return null;

  const target = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;

  const today = new Date();

  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);

  return Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
};

const getDdayText = (dateString?: string) => {
  const dday = getDday(dateString);

  if (dday === null) return "No date";
  if (dday < 0) return "Closed";
  if (dday === 0) return "D-Day";
  return `D-${dday}`;
};

const getCareerAlerts = (): AlertItem[] => {
  const careerItems = parseJsonArray<StoredCareerItem>(CAREER_STORAGE_KEY);

  return careerItems
    .flatMap((item): AlertItem[] => {
      const deadline = item.deadline || item.applicationEndDate;
      const dday = getDday(deadline);
      const company = item.company || "Company";
      const role = item.role || "Application";

      const alerts: AlertItem[] = [];

      if (dday !== null && dday >= 0 && dday <= 7) {
        alerts.push({
          id: `career-deadline-${item.id ?? company}`,
          title: `${company} deadline soon`,
          description:
            dday === 0
              ? `The ${role} application closes today.`
              : `${dday} days left to apply for ${role}.`,
          meta: getDdayText(deadline),
          tone: dday <= 1 ? "danger" : "warning",
          icon: <BriefcaseBusiness className="w-4 h-4" />,
        });
      }

      const coverLetterItems = Array.isArray(item.coverLetterItems)
        ? item.coverLetterItems
        : [];

      const unfinishedCoverLetters = coverLetterItems.filter(
        (question) => question.status !== "done"
      ).length;

      if (
        unfinishedCoverLetters > 0 &&
        dday !== null &&
        dday >= 0 &&
        dday <= 7
      ) {
        alerts.push({
          id: `career-cl-${item.id ?? company}`,
          title: `${company} cover letter unfinished`,
          description: `${unfinishedCoverLetters} questions are not done yet.`,
          meta: getDdayText(deadline),
          tone: dday <= 2 ? "danger" : "warning",
          icon: <FileText className="w-4 h-4" />,
        });
      }

      if (item.status === "Interview") {
        alerts.push({
          id: `career-interview-${item.id ?? company}`,
          title: `${company} interview prep`,
          description: `${role} is at the interview stage. Organize your question and answer notes.`,
          meta: "Interview",
          tone: "info",
          icon: <CalendarClock className="w-4 h-4" />,
        });
      }

      return alerts;
    })
    .slice(0, 6);
};

const getStudyAlerts = (): AlertItem[] => {
  const planner = readStudyPlannerStorage();
  const today = todayString();
  const day = planner.days[today];

  if (!day) {
    return [
      {
        id: "study-empty",
        title: "Study Planner ready",
        description: "Start a task or a 10-minute study block and it shows here.",
        meta: "Study",
        tone: "info",
        icon: <BookOpen className="w-4 h-4" />,
      },
    ];
  }

  const alerts: AlertItem[] = [];
  const minutes = getStudyPlannerTotalMinutes(day);
  const progress = Math.min(
    100,
    Math.round((minutes / Math.max(day.goalMinutes, 1)) * 100)
  );
  const unfinishedTasks = day.tasks.filter((task) => !task.done).length;

  if (minutes === 0) {
    alerts.push({
      id: "study-no-record-today",
      title: "No study logged today",
      description: "Pick a subject and log your first 10-minute block.",
      meta: "Today",
      tone: "warning",
      icon: <Clock3 className="w-4 h-4" />,
    });
  } else if (progress < 50) {
    alerts.push({
      id: "study-low-progress-today",
      title: "Today's study goal in progress",
      description: `${progress}% of today's goal done.`,
      meta: `${minutes}/${day.goalMinutes}m`,
      tone: "warning",
      icon: <BookOpen className="w-4 h-4" />,
    });
  }

  if (unfinishedTasks > 0) {
    alerts.push({
      id: "study-tasks-today",
      title: "Study checklist remaining",
      description: `${unfinishedTasks} tasks left.`,
      meta: "Checklist",
      tone: "info",
      icon: <CheckCircle2 className="w-4 h-4" />,
    });
  }

  return alerts.slice(0, 5);
};

const getJournalAlerts = (): AlertItem[] => {
  const entries = parseJsonArray<StoredJournalEntry>(JOURNAL_STORAGE_KEY);
  const today = todayString();
  const todayEntry = entries.find((entry) => entry.date === today);

  if (!todayEntry) {
    return [
      {
        id: "journal-empty-today",
        title: "No reflection today",
        description: "Add today's work, study or reflection to the Daily Journal.",
        meta: "Journal",
        tone: "info",
        icon: <Sparkles className="w-4 h-4" />,
      },
    ];
  }

  const filled =
    Boolean(todayEntry.reflection?.trim()) ||
    Boolean(todayEntry.workLog?.trim()) ||
    Boolean(todayEntry.learned?.trim()) ||
    Boolean(todayEntry.careerMaterial?.trim());

  if (!filled) {
    return [
      {
        id: "journal-not-filled",
        title: "Journal is light",
        description: "Today's entry is still empty. Even one line helps.",
        meta: "Today",
        tone: "info",
        icon: <Sparkles className="w-4 h-4" />,
      },
    ];
  }

  return [
    {
      id: "journal-complete",
      title: "Journal done",
      description: "Today's entry is saved. Use hashtags to collect cover letter material.",
      meta: "Done",
      tone: "success",
      icon: <CheckCircle2 className="w-4 h-4" />,
    },
  ];
};

const buildAlerts = (): AlertItem[] => {
  const careerAlerts = getCareerAlerts();
  const studyAlerts = getStudyAlerts();
  const journalAlerts = getJournalAlerts();

  const alerts = [...careerAlerts, ...studyAlerts, ...journalAlerts];

  if (alerts.length === 0) {
    return [
      {
        id: "all-clear",
        title: "All clear",
        description: "Nothing urgent. Just follow the plan.",
        meta: "Good",
        tone: "success",
        icon: <CheckCircle2 className="w-4 h-4" />,
      },
    ];
  }

  return alerts;
};

/** 저장 데이터를 읽기 전용 AlertItem 목록으로 변환해 보여주는 Dashboard summary. */
export const AlertCenterWidget = () => {
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const refresh = () => setRefreshKey((prev) => prev + 1);

    window.addEventListener("storage", refresh);
    window.addEventListener("glassday:career-updated", refresh);
    window.addEventListener("glassday:study-updated", refresh);
    window.addEventListener("glassday:journal-updated", refresh);
    window.addEventListener("glassday:journal-cleared", refresh);

    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("glassday:career-updated", refresh);
      window.removeEventListener("glassday:study-updated", refresh);
      window.removeEventListener("glassday:journal-updated", refresh);
      window.removeEventListener("glassday:journal-cleared", refresh);
    };
  }, []);

  const alerts = useMemo(() => {
    /* The counter intentionally invalidates the localStorage-derived snapshot. */
    void refreshKey;
    return buildAlerts();
  }, [refreshKey]);

  const urgentCount = alerts.filter((alert) => alert.tone === "danger").length;
  const warningCount = alerts.filter((alert) => alert.tone === "warning").length;

  return (
    <GlassCard
      className="alert-center-widget"
      title="Alert Center"
      subtitle={
        urgentCount > 0
          ? `${urgentCount} urgent alert${urgentCount > 1 ? "s" : ""}`
          : warningCount > 0
            ? `${warningCount} warning${warningCount > 1 ? "s" : ""}`
            : "No critical alerts"
      }
      icon={<Bell className="w-4 h-4" />}
      actions={
        <button
          type="button"
          onClick={() => setRefreshKey((prev) => prev + 1)}
          className="glass-button h-8 w-8 px-0"
          aria-label="Refresh alerts"
          title="Refresh alerts"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      }
    >
      {/* Scroll Container: Alert Row list / tone class가 Figma Variant를 결정한다. */}
      <div className="alert-center-list">
        {alerts.map((alert) => (
          <article
            key={alert.id}
            className={`alert-center-item tone-${alert.tone}`}
          >
            <div className="alert-center-icon">{alert.icon}</div>

            <div className="alert-center-content">
              <div className="alert-center-title-row">
                <strong>{alert.title}</strong>
                <span>{alert.meta}</span>
              </div>

              <p>{alert.description}</p>
            </div>

            {alert.tone === "danger" && (
              <AlertTriangle className="alert-center-danger-icon w-4 h-4" />
            )}
          </article>
        ))}
      </div>
    </GlassCard>
  );
};
