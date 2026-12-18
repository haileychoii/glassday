/**
 * ============================================================
 * [Figma Mapping] Dashboard / Career Widget + Career Detail Window
 * ============================================================
 *
 * 터치 영역 (gd-hit-target):
 *   본문의 작은 버튼(career-delete-button, career-posting-link, career-filter-pill, career-small-button, career-floating-close-button)에는 className에 "gd-hit-target"을 붙였다.
 *   이 클래스는 src/styles/foundation/design-tokens.css 맨 아래에 정의돼 있고,
 *   손가락 기기(@media pointer: coarse)에서만 ::after로 투명한 44×44px 터치 영역을 깐다.
 *   보이는 크기·여백은 그대로라서 레이아웃은 바뀌지 않는다.
 *   위젯 헤더 버튼(추가·전체보기)은 공통 프레임 소관이라 여기서 붙이지 않았다.
 *
 * 화면 역할:
 * - 지원 현황을 Summary, List, Board로 표시하고 선택한 지원 건을 Floating Detail에서 편집한다.
 * - 지원 기간은 Calendar event와 양방향 연결되며 detail은 Calendar에서도 열 수 있다.
 *
 * 연결:
 * - Renderer/Detail host: src/components/grid/DashboardGrid.tsx (WidgetId: career)
 * - Source of Truth: src/context/DashboardDataContext.tsx
 * - Types: src/types/dashboard.ts
 * - Image pipeline: src/lib/localImage.ts
 * - Style: src/styles/widgets/career.css + theme/responsive overrides
 *
 * Floating 구조:
 * - 이 파일은 공통 FloatingWindow가 아니라 createPortal 기반의 Career 전용 movable/resizable
 *   window를 사용한다. detailOnly는 현재 tab에 Career card가 없어도 이 portal을 유지한다.
 *
 * Figma 구조:
 * - Widget: Header, Summary Grid, View/Status Filters, List 또는 Board
 * - Detail Window: Title Bar, Scroll Body, Core/Calendar/Cover Letter/Notes sections
 * - Variants: List / Board / Empty / Detail Open / detailOnly
 * ============================================================
 */
import { createPortal } from "react-dom";
import {
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  ExternalLink,
  FileText,
  GripHorizontal,
  ImagePlus,
  LayoutGrid,
  Link2,
  List,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ChangeEvent as ReactChangeEvent,
  ClipboardEvent as ReactClipboardEvent,
  FormEvent as ReactFormEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

import { useDashboardData } from "../../context/DashboardDataContext";
import { prepareLocalImageDataUrl } from "../../lib/localImage";
import { openExternalUrl } from "../../lib/openExternalUrl";
import type {
  CareerDocumentAttachment,
  CareerImageAttachment,
  CareerItem,
  CareerStage,
  CareerStageKind,
  CareerStageStatus,
  CareerStatus,
  CoverLetterItem,
} from "../../types/dashboard";

type CareerWindowState = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type DragState = {
  type: "move" | "resize";
  startX: number;
  startY: number;
  startWindow: CareerWindowState;
};

type CareerViewMode = "list" | "board";
type CareerImageField = "jobImages" | "noteImages";

type CareerWidgetProps = {
  /**
   * Calendar에서 Career detail을 열었지만 현재 workspace에 Career Widget이 없을 때
   * card UI는 숨기고 전용 portal host만 유지한다.
   */
  detailOnly?: boolean;
};

const statusOptions: CareerStatus[] = [
  "Saved",
  "Preparing",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
  "Completed",
];

const createCoverLetterId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `cl-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const createCareerStageId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `career-stage-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const careerStageOptions: {
  kind: CareerStageKind;
  label: string;
  defaultTime: string;
}[] = [
  { kind: "document-submit", label: "Application submitted", defaultTime: "23:59" },
  { kind: "document-result", label: "Document screening result", defaultTime: "10:00" },
  { kind: "assessment", label: "Aptitude / online test", defaultTime: "09:00" },
  { kind: "language-test", label: "English test", defaultTime: "09:00" },
  { kind: "written-exam", label: "Written exam 1", defaultTime: "09:00" },
  { kind: "written-exam-2", label: "Written exam 2", defaultTime: "09:00" },
  { kind: "written-result", label: "Written exam result", defaultTime: "10:00" },
  { kind: "interview-1", label: "Interview 1", defaultTime: "10:00" },
  { kind: "interview-result-1", label: "Interview 1 result", defaultTime: "10:00" },
  { kind: "interview-2", label: "Interview 2", defaultTime: "10:00" },
  { kind: "interview-result-2", label: "Interview 2 result", defaultTime: "10:00" },
  { kind: "interview-3", label: "Interview 3", defaultTime: "10:00" },
  { kind: "final-result", label: "Final result", defaultTime: "10:00" },
  { kind: "other", label: "Other", defaultTime: "10:00" },
];

const careerStageStatusOptions: {
  value: CareerStageStatus;
  label: string;
}[] = [
  { value: "todo", label: "Planned" },
  { value: "doing", label: "In progress" },
  { value: "done", label: "Done / passed" },
  { value: "skipped", label: "None / skipped" },
];

const CAREER_IMAGE_LIMIT = 8;
const CAREER_IMAGE_MAX_INPUT_BYTES = 12 * 1024 * 1024;
const CAREER_IMAGE_MAX_EDGE = 1280;
const CAREER_DOCUMENT_LIMIT = 5;
const CAREER_DOCUMENT_MAX_FILE_BYTES = 4 * 1024 * 1024;
const CAREER_DOCUMENT_MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const CAREER_DOCUMENT_EXTENSIONS = new Set(["doc", "docx", "hwp", "hwpx"]);

const createCareerDocumentId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `career-document-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const readCareerDocument = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error(`${file.name}: couldn't read the file.`));
    };
    reader.onerror = () => reject(new Error(`${file.name}: couldn't read the file.`));
    reader.readAsDataURL(file);
  });

const formatFileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const createJobImageId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `career-image-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

/* Local image preparation
   Career adds attachment metadata after the shared resizer prepares a compact
   WebP data URL. / 공통 변환 뒤 Career 항목에 필요한 이름과 ID만 붙입니다. */
const prepareCareerImage = async (
  file: File
): Promise<CareerImageAttachment> => {
  return {
    id: createJobImageId(),
    name: file.name,
    dataUrl: await prepareLocalImageDataUrl(file, {
      maxInputBytes: CAREER_IMAGE_MAX_INPUT_BYTES,
      maxEdge: CAREER_IMAGE_MAX_EDGE,
      quality: 0.8,
    }),
    createdAt: new Date().toISOString(),
  };
};

const countWithSpaces = (value = "") => {
  return value.length;
};

const parseAnswerLimit = (value: string) => {
  const trimmed = value.trim();

  if (!trimmed) return undefined;

  const parsed = Number(trimmed);

  if (!Number.isFinite(parsed) || parsed < 0) return undefined;

  return Math.floor(parsed);
};

const autoGrowTextarea = (element: HTMLTextAreaElement | null) => {
  if (!element) return;

  element.style.height = "auto";
  element.style.height = `${Math.max(element.scrollHeight, 42)}px`;
};

const handleAutoGrowTextarea = (
  event: ReactFormEvent<HTMLTextAreaElement>
) => {
  autoGrowTextarea(event.currentTarget);
};

const getInitialWindowState = (): CareerWindowState => {
  if (typeof window === "undefined") {
    return {
      x: 120,
      y: 80,
      width: 960,
      height: 780,
    };
  }

  const width = Math.min(960, window.innerWidth - 32);
  const height = Math.min(780, window.innerHeight - 32);

  return {
    x: Math.max(16, Math.round((window.innerWidth - width) / 2)),
    y: Math.max(16, Math.round((window.innerHeight - height) / 2)),
    width,
    height,
  };
};

const clampWindow = (state: CareerWindowState): CareerWindowState => {
  if (typeof window === "undefined") return state;

  const minWidth = Math.min(560, window.innerWidth - 24);
  const minHeight = Math.min(540, window.innerHeight - 24);

  const width = Math.max(
    minWidth,
    Math.min(state.width, window.innerWidth - 24)
  );
  const height = Math.max(
    minHeight,
    Math.min(state.height, window.innerHeight - 24)
  );

  return {
    width,
    height,
    x: Math.max(12, Math.min(state.x, window.innerWidth - width - 12)),
    y: Math.max(12, Math.min(state.y, window.innerHeight - height - 12)),
  };
};

const getToday = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getDday = (date: string) => {
  if (!date) return null;

  const today = new Date(`${getToday()}T00:00:00`);
  const target = new Date(`${date}T00:00:00`);

  return Math.ceil(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
};

const getDdayLabel = (date: string) => {
  const diff = getDday(date);

  if (diff === null) return "No date";
  if (diff === 0) return "D-Day";
  if (diff > 0) return `D-${diff}`;

  return `D+${Math.abs(diff)}`;
};

const getDdayTone = (date: string) => {
  const diff = getDday(date);

  if (diff === null) return "none";
  if (diff < 0) return "closed";
  if (diff <= 1) return "urgent";
  if (diff <= 5) return "soon";

  return "normal";
};

type CareerNextSchedule = {
  label: string;
  date: string;
  dday: number;
  tone: ReturnType<typeof getDdayTone>;
};

const getCareerScheduleCandidates = (item: CareerItem): CareerNextSchedule[] => {
  const stageSchedules = (item.stages ?? [])
    .filter((stage) => stage.status !== "skipped" && stage.date)
    .map((stage) => ({
      label: stage.label || "Stage",
      date: stage.date ?? "",
    }));

  const fallbackSchedules =
    item.applicationEndDate || item.deadline
      ? [
          {
            label: "Document screening",
            date: item.applicationEndDate || item.deadline,
          },
        ]
      : [];

  return [...stageSchedules, ...fallbackSchedules]
    .map((schedule) => {
      const dday = getDday(schedule.date);

      if (dday === null) return null;

      return {
        ...schedule,
        dday,
        tone: getDdayTone(schedule.date),
      };
    })
    .filter(
      (schedule): schedule is CareerNextSchedule =>
        schedule !== null && schedule.dday >= 0
    )
    .sort((a, b) => a.dday - b.dday);
};

/* 목록·보드 카드의 "Synced / No date" 칩 표시 여부 (기본: 숨김)
   - 칩 하나 때문에 카드가 한 줄 더 길어진다는 피드백으로 기본값을 숨김으로 바꿨다.
   - 다시 보고 싶으면 상세 창 "Application period · Calendar" 칸 아래 체크박스로 켠다.
   - 앱 전체 설정 하나(지원서마다 따로가 아님). 같은 화면에 Career 가 둘(위젯 + 상세 전용)
     떠 있을 수 있어서, 바꾸면 CAREER_SYNC_CHIP_EVENT 로 다른 인스턴스에도 알린다. */
const CAREER_SYNC_CHIP_STORAGE_KEY = "glassday.career.showCalendarChip.v1";
const CAREER_SYNC_CHIP_EVENT = "glassday:career-sync-chip";
const getSavedSyncChipVisible = () => {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(CAREER_SYNC_CHIP_STORAGE_KEY) === "true";
};

const getNextCareerSchedule = (item: CareerItem) =>
  getCareerScheduleCandidates(item)[0] ?? null;

const normalizeCareer = (item: CareerItem): CareerItem => ({
  ...item,
  company: item.company ?? "New Company",
  role: item.role ?? "New Position",
  status: item.status ?? "Preparing",
  location: item.location ?? "",
  workType: item.workType ?? "",
  deadline: item.deadline ?? "",
  applicationStartDate: item.applicationStartDate ?? "",
  applicationStartTime: item.applicationStartTime ?? "09:00",
  applicationEndDate: item.applicationEndDate ?? item.deadline ?? "",
  applicationEndTime: item.applicationEndTime ?? "23:59",
  postingUrl: item.postingUrl ?? "",
  jobDescription: item.jobDescription ?? "",
  applicationFiles: Array.isArray(item.applicationFiles) ? item.applicationFiles : [],
  jobImages: Array.isArray(item.jobImages) ? item.jobImages : [],
  noteImages: Array.isArray(item.noteImages) ? item.noteImages : [],
  coverLetterQuestions: item.coverLetterQuestions ?? [],
  coverLetterItems: item.coverLetterItems ?? [],
  stages: (item.stages ?? []).map((stage) => ({
    ...stage,
    status: stage.status ?? "todo",
    kind: stage.kind ?? "other",
    dateMode:
      stage.dateMode === "range" ||
      (stage.endDate && stage.date && stage.endDate !== stage.date)
        ? "range"
        : "single",
    date: stage.date ?? "",
    dateText: stage.dateText ?? "",
    time: stage.time ?? "",
    endDate: stage.endDate ?? "",
    endTime: stage.endTime ?? "",
    notes: stage.notes ?? "",
  })),
  notes: item.notes ?? "",
});

/* Career widget structure:
   1) dashboard summary keeps the main grid dense and scannable
   2) list/board mode changes only the preview surface
   3) the floating detail window owns long-form editing, notes, and cover letters
   4) windowState + dragRef are UI-only state; application data stays in
      DashboardDataContext so it can sync across layouts/devices. */
const formatApplicationWindow = (item: CareerItem) => {
  if (!item.applicationStartDate && !item.applicationEndDate) {
    return "No application period";
  }

  const startDate = item.applicationStartDate || item.applicationEndDate;
  const endDate = item.applicationEndDate || item.applicationStartDate;

  return `${startDate} ${item.applicationStartTime || "09:00"} → ${endDate} ${
    item.applicationEndTime || "23:59"
  }`;
};

/**
 * CareerWidget
 * DashboardDataContext의 CareerItem을 편집한다. List/Board는 같은 record의 presentation
 * variant이며 Floating Detail에서 저장한 변경은 Calendar projection에도 반영된다.
 */
export const CareerWidget = ({ detailOnly = false }: CareerWidgetProps) => {
  const {
    careerApplications,
    activeCareerDetailId,
    openCareerDetail,
    closeCareerDetail,
    addCareerApplication,
    updateCareerApplication,
    removeCareerApplication,
  } = useDashboardData();

  const [optimisticSelectedItem, setOptimisticSelectedItem] =
    useState<CareerItem | null>(null);
  const [viewMode, setViewMode] = useState<CareerViewMode>("list");
  const [syncChipVisible, setSyncChipVisible] = useState(getSavedSyncChipVisible);

  // 다른 Career 인스턴스(상세 전용 창 등)에서 체크박스를 바꾸면 여기도 따라 바뀐다.
  useEffect(() => {
    const sync = () => setSyncChipVisible(getSavedSyncChipVisible());
    window.addEventListener(CAREER_SYNC_CHIP_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CAREER_SYNC_CHIP_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const changeSyncChipVisible = (visible: boolean) => {
    window.localStorage.setItem(CAREER_SYNC_CHIP_STORAGE_KEY, String(visible));
    setSyncChipVisible(visible);
    window.dispatchEvent(new Event(CAREER_SYNC_CHIP_EVENT));
  };
  const [statusFilter, setStatusFilter] = useState<CareerStatus | "All">("All");
  // Keep the milestone heading available while letting phone users fold its
  // guidance and quick-add buttons out of the way. / 모바일에서 안내와 추가
  // 버튼을 접어도 전형 일정 제목은 계속 보이도록 상태를 분리합니다.
  const [stageToolsExpanded, setStageToolsExpanded] = useState(true);
  const careerWidgetRef = useRef<HTMLElement | null>(null);
  const hasChosenViewRef = useRef(false);
  // Cover letter rows can get long, so each prompt keeps its own folded state.
  // 자소서 문항별로 답변/전략 영역만 접어 리스트 스캔성을 유지한다.
  const [collapsedCoverItems, setCollapsedCoverItems] = useState<
    Record<string, boolean>
  >({});
  const [imageErrors, setImageErrors] = useState<Record<CareerImageField, string>>({
    jobImages: "",
    noteImages: "",
  });
  const [documentError, setDocumentError] = useState("");

  // Floating detail window geometry is intentionally separate from the dashboard
  // grid layout. Moving/resizing this editor should not push widgets around.
  const [windowState, setWindowState] = useState<CareerWindowState>(() =>
    getInitialWindowState()
  );

  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    const widget = careerWidgetRef.current;
    if (!widget || detailOnly) return;

    /* Wide dashboard cards start in the application pipeline board. This
       measures the Career card itself so a user can widen it without changing
       the rest of the dashboard; an explicit List/Board choice remains in
       control afterward. Mobile has its own Career card and never reaches this
       desktop widget presentation. */
    const observer = new ResizeObserver(([entry]) => {
      if (hasChosenViewRef.current || !entry) return;
      setViewMode(entry.contentRect.width >= 1060 ? "board" : "list");
    });

    observer.observe(widget);
    return () => observer.disconnect();
  }, [detailOnly]);

  const normalizedItems = useMemo(
    () => careerApplications.map(normalizeCareer),
    [careerApplications]
  );

  const selectedFromContext = useMemo(() => {
    if (!activeCareerDetailId) return null;

    return (
      normalizedItems.find((item) => item.id === activeCareerDetailId) ?? null
    );
  }, [normalizedItems, activeCareerDetailId]);

  // Prefer the canonical context item, but keep an optimistic local copy while
  // the shared context catches up after edits.
  const selectedItem =
    selectedFromContext ??
    (optimisticSelectedItem?.id === activeCareerDetailId
      ? optimisticSelectedItem
      : null);

  useEffect(() => {
    if (selectedFromContext) {
      const clearOptimisticId = window.setTimeout(() => {
        setOptimisticSelectedItem(null);
      }, 0);

      return () => window.clearTimeout(clearOptimisticId);
    }
  }, [selectedFromContext]);

  useEffect(() => {
    window.requestAnimationFrame(() => {
      document
        .querySelectorAll<HTMLTextAreaElement>(".career-auto-textarea")
        .forEach((textarea) => autoGrowTextarea(textarea));
    });
  }, [selectedItem?.id, selectedItem?.coverLetterItems]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (!dragRef.current) return;

      const { type, startX, startY, startWindow } = dragRef.current;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;

      if (type === "move") {
        setWindowState(
          clampWindow({
            ...startWindow,
            x: startWindow.x + dx,
            y: startWindow.y + dy,
          })
        );

        return;
      }

      setWindowState(
        clampWindow({
          ...startWindow,
          width: startWindow.width + dx,
          height: startWindow.height + dy,
        })
      );
    };

    const handlePointerUp = () => {
      dragRef.current = null;
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const sortedItems = useMemo(() => {
    return [...normalizedItems].sort((a, b) => {
      const aSchedule = getNextCareerSchedule(a);
      const bSchedule = getNextCareerSchedule(b);

      const toneScore = (tone: string) => {
        if (tone === "urgent") return 4;
        if (tone === "soon") return 3;
        if (tone === "normal") return 2;
        if (tone === "closed") return 1;
        return 0;
      };

      const scoreDiff =
        toneScore(bSchedule?.tone ?? "none") -
        toneScore(aSchedule?.tone ?? "none");

      if (scoreDiff !== 0) return scoreDiff;

      return (aSchedule?.dday ?? 9999) - (bSchedule?.dday ?? 9999);
    });
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    if (statusFilter === "All") return sortedItems;

    return sortedItems.filter((item) => item.status === statusFilter);
  }, [sortedItems, statusFilter]);

  const boardColumns = useMemo(() => {
    return statusOptions
      .map((status) => ({
        status,
        items: filteredItems.filter((item) => item.status === status),
      }))
      .filter((column) => statusFilter === "All" || column.status === statusFilter);
  }, [filteredItems, statusFilter]);

  const summary = useMemo(() => {
    const preparing = normalizedItems.filter(
      (item) => item.status === "Preparing"
    ).length;

    const applied = normalizedItems.filter(
      (item) => item.status === "Applied"
    ).length;

    const interviews = normalizedItems.filter(
      (item) => item.status === "Interview"
    ).length;

    const urgent = normalizedItems.filter((item) => {
      const schedule = getNextCareerSchedule(item);
      return schedule ? ["urgent", "soon"].includes(schedule.tone) : false;
    }).length;

    return {
      total: normalizedItems.length,
      preparing,
      applied,
      interviews,
      urgent,
    };
  }, [normalizedItems]);

  const openCareerWindow = (item: CareerItem) => {
    setOptimisticSelectedItem(null);
    setWindowState(clampWindow(getInitialWindowState()));
    openCareerDetail(item.id);
  };

  const addCareerItem = () => {
    const next = normalizeCareer(
      addCareerApplication({
        company: "New Company",
        role: "New Position",
        status: "Preparing",
        postingUrl: "",
        jobDescription: "",
        applicationStartTime: "09:00",
        applicationEndTime: "23:59",
        coverLetterItems: [],
        coverLetterQuestions: [],
      })
    );

    setOptimisticSelectedItem(next);
    setWindowState(clampWindow(getInitialWindowState()));
    openCareerDetail(next.id);
  };

  const updateSelectedItem = (patch: Partial<CareerItem>) => {
    if (!selectedItem) return;

    const nextItem = normalizeCareer({
      ...selectedItem,
      ...patch,
    });

    setOptimisticSelectedItem(nextItem);
    updateCareerApplication(selectedItem.id, patch);
  };

  /* Shared Career gallery actions
     The field argument decides whether the attachment belongs to Application
     Core or Notes; validation, limits, and persistence remain identical.
     field만 바꾸면 두 사진 영역이 같은 저장 규칙을 사용합니다. */
  const addCareerImageFiles = async (
    files: File[],
    field: CareerImageField
  ) => {
    if (!selectedItem || files.length === 0) return;

    const currentImages = selectedItem[field] ?? [];
    const availableSlots = CAREER_IMAGE_LIMIT - currentImages.length;

    if (availableSlots <= 0) {
      setImageErrors((current) => ({
        ...current,
        [field]: `You can save up to ${CAREER_IMAGE_LIMIT} photos.`,
      }));
      return;
    }

    const preparedImages: CareerImageAttachment[] = [];
    const errors: string[] = [];

    for (const file of files.slice(0, availableSlots)) {
      try {
        preparedImages.push(await prepareCareerImage(file));
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${file.name}: couldn't add the photo`
        );
      }
    }

    if (preparedImages.length > 0) {
      updateSelectedItem({
        [field]: [...currentImages, ...preparedImages],
      });
    }

    if (files.length > availableSlots) {
      errors.push(`Saved only the first ${CAREER_IMAGE_LIMIT} photos.`);
    }

    setImageErrors((current) => ({
      ...current,
      [field]: errors.join(" "),
    }));
  };

  const addCareerImages = (
    event: ReactChangeEvent<HTMLInputElement>,
    field: CareerImageField
  ) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    void addCareerImageFiles(files, field);
  };

  /* Job descriptions accept pasted screenshots as well as file-picker uploads.
     Both paths enter the same image pipeline and remain attached to this Career record.
     공고 설명 칸에 붙여넣은 이미지도 파일 선택과 같은 압축·검증·저장 과정을 거칩니다. */
  const handleJobDescriptionPaste = (
    event: ReactClipboardEvent<HTMLTextAreaElement>
  ) => {
    const imageFiles = Array.from(event.clipboardData.items)
      .filter((item) => item.type.startsWith("image/"))
      .map((item, index) => {
        const file = item.getAsFile();
        if (!file) return null;
        if (file.name) return file;
        const extension = file.type.split("/")[1] || "png";
        return new File([file], `job-posting-${Date.now()}-${index + 1}.${extension}`, {
          type: file.type,
        });
      })
      .filter((file): file is File => file !== null);

    if (imageFiles.length === 0) return;

    event.preventDefault();
    void addCareerImageFiles(imageFiles, "jobImages");
  };

  /* Uploaded application documents remain attached to the Career record.
     Small file/count limits keep the existing localStorage and cloud snapshot manageable.
     파일은 새 저장소를 만들지 않고 Career 데이터와 함께 보관해 기존 동기화 흐름을 따릅니다. */
  const addCareerDocuments = async (
    event: ReactChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";

    if (!selectedItem || files.length === 0) return;

    const currentFiles = selectedItem.applicationFiles ?? [];
    let totalBytes = currentFiles.reduce((sum, file) => sum + file.size, 0);
    const preparedFiles: CareerDocumentAttachment[] = [];
    const errors: string[] = [];

    for (const file of files) {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!CAREER_DOCUMENT_EXTENSIONS.has(extension)) {
        errors.push(`${file.name}: only Word or HWP documents can be attached.`);
        continue;
      }
      if (currentFiles.length + preparedFiles.length >= CAREER_DOCUMENT_LIMIT) {
        errors.push(`Up to ${CAREER_DOCUMENT_LIMIT} files per application.`);
        break;
      }
      if (file.size > CAREER_DOCUMENT_MAX_FILE_BYTES) {
        errors.push(`${file.name}: each file must be 4 MB or less.`);
        continue;
      }
      if (totalBytes + file.size > CAREER_DOCUMENT_MAX_TOTAL_BYTES) {
        errors.push("Attachments for one application can total 8 MB at most.");
        break;
      }

      try {
        const dataUrl = await readCareerDocument(file);
        preparedFiles.push({
          id: createCareerDocumentId(),
          name: file.name,
          dataUrl,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          createdAt: new Date().toISOString(),
        });
        totalBytes += file.size;
      } catch (error) {
        errors.push(error instanceof Error ? error.message : `${file.name}: couldn't attach`);
      }
    }

    if (preparedFiles.length > 0) {
      updateSelectedItem({ applicationFiles: [...currentFiles, ...preparedFiles] });
    }
    setDocumentError(errors.join(" "));
  };

  const removeCareerDocument = (documentId: string) => {
    if (!selectedItem) return;
    updateSelectedItem({
      applicationFiles: (selectedItem.applicationFiles ?? []).filter(
        (file) => file.id !== documentId
      ),
    });
    setDocumentError("");
  };

  const removeCareerImage = (field: CareerImageField, imageId: string) => {
    if (!selectedItem) return;

    updateSelectedItem({
      [field]: (selectedItem[field] ?? []).filter(
        (image) => image.id !== imageId
      ),
    });
    setImageErrors((current) => ({
      ...current,
      [field]: "",
    }));
  };

  const getCareerStages = (item: CareerItem): CareerStage[] => {
    return (item.stages ?? []).map((stage) => ({
      ...stage,
      status: stage.status ?? "todo",
      kind: stage.kind ?? "other",
      dateMode:
        stage.dateMode === "range" ||
        (stage.endDate && stage.date && stage.endDate !== stage.date)
          ? "range"
          : "single",
      date: stage.date ?? "",
      dateText: stage.dateText ?? "",
      time: stage.time ?? "",
      endDate: stage.endDate ?? "",
      endTime: stage.endTime ?? "",
      notes: stage.notes ?? "",
    }));
  };

  const addCareerStage = (kind: CareerStageKind) => {
    if (!selectedItem) return;

    const template =
      careerStageOptions.find((option) => option.kind === kind) ??
      careerStageOptions[careerStageOptions.length - 1];

    /* Selection schedule rows
       Each row is a Career-owned record first, then optionally projected into
       Calendar. / Career 원본에 먼저 저장하고 날짜가 있으면 Calendar로 동기화합니다. */
    updateSelectedItem({
      stages: [
        ...getCareerStages(selectedItem),
        {
          id: createCareerStageId(),
          kind: template.kind,
          label: template.label,
          status: "todo",
          dateMode: "single",
          date: "",
          time: template.defaultTime,
          endDate: "",
          endTime: "",
          notes: "",
        },
      ],
    });
  };

  const updateCareerStage = (
    stageId: string,
    patch: Partial<CareerStage>
  ) => {
    if (!selectedItem) return;

    updateSelectedItem({
      stages: getCareerStages(selectedItem).map((stage) =>
        stage.id === stageId ? { ...stage, ...patch } : stage
      ),
    });
  };

  const removeCareerStage = (stageId: string) => {
    if (!selectedItem) return;

    updateSelectedItem({
      stages: getCareerStages(selectedItem).filter(
        (stage) => stage.id !== stageId
      ),
    });
  };

  /* Career attachment gallery
     Application Core and Notes intentionally render through one helper so
     limits, controls, thumbnail sizing, and accessibility stay identical.
     직무/메모 사진 UI를 한곳에서 관리해 이후 크기 수정도 동시에 반영됩니다. */
  const renderCareerImageGallery = (
    field: CareerImageField,
    title: string,
    emptyMessage: string
  ) => {
    if (!selectedItem) return null;

    const images = selectedItem[field] ?? [];

    return (
      <div
        className={`career-job-images ${
          field === "noteImages" ? "career-note-images" : ""
        }`}
      >
        <div className="career-job-images-header">
          <div>
            <strong>{title}</strong>
            <span>
              {images.length} / {CAREER_IMAGE_LIMIT} photos · click to enlarge
            </span>
          </div>

          <label className="career-job-image-add">
            <ImagePlus className="w-3.5 h-3.5" />
            Add Photos
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={(event) => void addCareerImages(event, field)}
            />
          </label>
        </div>

        {imageErrors[field] && (
          <div className="career-job-image-error">{imageErrors[field]}</div>
        )}

        {images.length === 0 ? (
          <div className="career-job-image-empty">{emptyMessage}</div>
        ) : (
          <div className="career-job-image-grid">
            {images.map((image) => (
              <figure key={image.id} className="career-job-image-card">
                <a
                  href={image.dataUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={`Enlarge ${image.name}`}
                >
                  <img src={image.dataUrl} alt={image.name} />
                  <figcaption>{image.name}</figcaption>
                </a>

                <button
                  type="button"
                  onClick={() => removeCareerImage(field, image.id)}
                  className="career-job-image-delete gd-hit-target"
                  title="Delete photo"
                  aria-label={`Delete ${image.name}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </figure>
            ))}
          </div>
        )}
      </div>
    );
  };

  const deleteCareerItem = (id: string) => {
    removeCareerApplication(id);

    if (activeCareerDetailId === id) {
      setOptimisticSelectedItem(null);
      closeCareerDetail();
    }
  };

  const closeWindow = () => {
    setOptimisticSelectedItem(null);
    closeCareerDetail();
  };

  const startWindowMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;

    const target = event.target as HTMLElement;

    if (
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest("select") ||
      target.closest("a")
    ) {
      return;
    }

    dragRef.current = {
      type: "move",
      startX: event.clientX,
      startY: event.clientY,
      startWindow: windowState,
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
  };

  const startWindowResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();

    dragRef.current = {
      type: "resize",
      startX: event.clientX,
      startY: event.clientY,
      startWindow: windowState,
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "nwse-resize";
  };

  const getCoverLetterItems = (item: CareerItem): CoverLetterItem[] => {
    if (item.coverLetterItems && item.coverLetterItems.length > 0) {
      return item.coverLetterItems.map((coverItem) => ({
        id: coverItem.id,
        question: coverItem.question ?? "",
        status: coverItem.status ?? "todo",
        answer: coverItem.answer ?? "",
        strategy: coverItem.strategy ?? coverItem.memo ?? "",
        memo: coverItem.memo ?? coverItem.strategy ?? "",
        answerLimit: coverItem.answerLimit,
      }));
    }

    return (item.coverLetterQuestions ?? []).map((question, index) => ({
      id: `legacy-question-${index}`,
      question,
      status: "todo",
      answer: "",
      strategy: "",
      memo: "",
      answerLimit: undefined,
    }));
  };

  const updateCoverLetterItem = (
    itemId: string,
    patch: Partial<CoverLetterItem>
  ) => {
    if (!selectedItem) return;

    const currentItems = getCoverLetterItems(selectedItem);

    const nextItems = currentItems.map((item) =>
      item.id === itemId
        ? {
            ...item,
            ...patch,
            memo: patch.strategy ?? patch.memo ?? item.memo ?? "",
          }
        : item
    );

    updateSelectedItem({
      coverLetterItems: nextItems,
      coverLetterQuestions: nextItems.map((item) => item.question),
    });
  };

  const addCoverLetterItem = () => {
    if (!selectedItem) return;

    const currentItems = getCoverLetterItems(selectedItem);

    const nextItems: CoverLetterItem[] = [
      ...currentItems,
      {
        id: createCoverLetterId(),
        question: "",
        status: "todo",
        answer: "",
        strategy: "",
        memo: "",
        answerLimit: undefined,
      },
    ];

    updateSelectedItem({
      coverLetterItems: nextItems,
      coverLetterQuestions: nextItems.map((item) => item.question),
    });
  };

  const removeCoverLetterItem = (itemId: string) => {
    if (!selectedItem) return;

    const nextItems = getCoverLetterItems(selectedItem).filter(
      (item) => item.id !== itemId
    );

    setCollapsedCoverItems((current) => {
      const next = { ...current };
      delete next[itemId];
      return next;
    });

    updateSelectedItem({
      coverLetterItems: nextItems,
      coverLetterQuestions: nextItems.map((item) => item.question),
    });
  };

  const toggleCoverLetterItem = (itemId: string) => {
    setCollapsedCoverItems((current) => ({
      ...current,
      [itemId]: !current[itemId],
    }));
  };

  const renderCareerCard = (item: CareerItem, compact = false) => {
    const nextSchedule = getNextCareerSchedule(item);
    const ddayTone = nextSchedule?.tone ?? "none";
    const coverLetterCount =
      item.coverLetterItems?.length ?? item.coverLetterQuestions?.length ?? 0;

    return (
      <article
        key={item.id}
        className={[
          compact ? "career-board-card" : "career-list-item",
          ddayTone === "urgent" ? "is-urgent" : "",
          ddayTone === "soon" ? "is-soon" : "",
          ddayTone === "closed" ? "is-closed" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => openCareerWindow(item)}
      >
        <div className="career-list-top">
          <div className="career-list-main">
            <div className="career-list-title-row">
              <div className="career-list-title">
                <strong>{item.company}</strong>
                <span>{item.role}</span>
              </div>
              {nextSchedule && (
                <span
                  className={`career-dday-pill ${ddayTone}`}
                  title={`${nextSchedule.label} · ${getDdayLabel(nextSchedule.date)}`}
                >
                  {getDdayLabel(nextSchedule.date)}
                </span>
              )}
            </div>
          </div>

          <div className="career-list-side">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                deleteCareerItem(item.id);
              }}
              className="career-delete-button gd-hit-target"
              title="Delete"
              aria-label={`Delete ${item.company || "career"} application`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="career-list-meta">
          {/*
           * Inline status control: the card remains clickable for opening the
           * detail window, but this select stops propagation so status can be
           * changed directly from the list/board view.
           * 한국어: 카드 전체는 상세 창을 열고, 상태 select만 즉시 상태를
           * 바꾸도록 이벤트 전파를 막는다.
           */}
          <div className="career-status-control">
            <span className="career-status-label" aria-hidden="true">
              {item.status}
            </span>
            <select
              value={item.status}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => {
                event.stopPropagation();
                updateCareerApplication(item.id, {
                  status: event.target.value as CareerStatus,
                });
              }}
              className={`career-status-select status-${item.status.toLowerCase()}`}
              aria-label={`${item.company || "Career"} status`}
            >
              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </div>

          {item.postingUrl && (
            <button
              type="button"
              className="career-posting-link gd-hit-target"
              title={item.postingUrl}
              onClick={(event) => {
                event.stopPropagation();
                void openExternalUrl(item.postingUrl);
              }}
            >
              <Link2 className="w-3 h-3" />
              Posting
            </button>
          )}

          {!item.postingUrl && (
            /*
             * Mobile Career's full list always exposes the posting-link action,
             * including when no URL has been saved. Mirror that affordance in
             * the desktop widget so a missing link can be added without first
             * hunting through the detail form. Stop bubbling because the whole
             * application card also opens that same detail window on click.
             */
            <button
              type="button"
              className="career-posting-link is-missing gd-hit-target"
              aria-label={`Add posting URL for ${item.company || "this application"}`}
              onClick={(event) => {
                event.stopPropagation();
                openCareerWindow(item);
              }}
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              Add URL
            </button>
          )}

          <span>
            <FileText className="w-3 h-3" />
            CL {coverLetterCount}
          </span>

          {syncChipVisible && (
            <span>
              <CalendarDays className="w-3 h-3" />
              {nextSchedule ? "Synced" : "No date"}
            </span>
          )}
        </div>
      </article>
    );
  };

  return (
    <>
      {/* Figma Component: Career Widget / detailOnly에서는 이 Grid surface를 렌더링하지 않는다. */}
      {!detailOnly && (
      <section
        ref={careerWidgetRef}
        className="glass-card widget-frame career-widget"
        /*
         * EN: Career owns a custom header for its pipeline controls, but it
         * still participates in the shared Mac Core icon contract.
         * KO: Career는 파이프라인 전용 header를 쓰지만 공통 위젯 의미 아이콘
         * 계약에도 참여하도록 제목을 데이터 속성으로 전달한다.
         */
        data-widget-title="Career"
      >
        {/* Figma Frame: Widget Header / Horizontal Auto Layout / Space Between */}
        <div className="career-widget-header glass-card-header widget-card-header widget-frame__header">
          <div className="career-widget-title-wrap glass-card-title-group widget-card-title-group widget-frame__title-group">
            <div className="glass-icon-box glass-card-icon widget-card-icon widget-frame__icon">
              <BriefcaseBusiness className="w-4 h-4" />
            </div>

            <div className="glass-card-copy widget-card-copy widget-frame__copy">
              <h3 className="glass-card-title widget-card-title widget-frame__title">
                Career
              </h3>
              <p className="glass-card-subtitle widget-card-subtitle widget-frame__subtitle">
                {summary.total} applications · {summary.urgent} urgent
              </p>
            </div>
          </div>

          {/* Header Action Slot
             English: Career now uses the shared widget-frame action wrapper so
             theme chrome can reserve space for the add button consistently.
             Korean: Pixel Desk의 가짜 윈도우 버튼과 겹치지 않도록 공통
             액션 영역으로 감싸 버튼 위치를 안정화한다. */}
          <div className="glass-card-actions widget-frame__actions career-widget-actions">
            <button
              type="button"
              onClick={addCareerItem}
              className="career-icon-button widget-header-add-action"
              title="Add application"
              aria-label="Add career application"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/*
         * Shared Widget Frame body / 공통 위젯 본문:
         * This wrapper fills the space below Career's header. The two shared
         * classes connect it to foundation/base.css and widget-frame/widget-size-and-spacing.css, which provide
         * the same inner inset used by GlassCard.tsx widgets. The Career-only
         * class connects to widgets/career.css for the summary/filter/list
         * grid inside this inset. Keep per-section spacing inside that grid;
         * do not put outer card padding on `.career-widget`.
         */}
        <div className="glass-card-body widget-frame__body career-widget__body">
        {/* Figma Frame: Pipeline Summary / Three-column responsive grid */}
        <div className="career-summary-grid">
          <div className="career-summary-card">
            <strong>{summary.preparing}</strong>
            <span>Preparing</span>
          </div>

          <div className="career-summary-card">
            <strong>{summary.applied}</strong>
            <span>Applied</span>
          </div>

          <div className="career-summary-card">
            <strong>{summary.interviews}</strong>
            <span>Interview</span>
          </div>
        </div>

        {/* View selector stays left; the single compact status filter occupies
            the right edge so long status labels never wrap into extra rows. */}
        <div className="career-filter-row">
          <div className="career-view-toggle">
            <button
              type="button"
              onClick={() => {
                hasChosenViewRef.current = true;
                setViewMode("list");
              }}
              className={`career-filter-pill gd-hit-target ${viewMode === "list" ? "is-active" : ""}`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>

            <button
              type="button"
              onClick={() => {
                hasChosenViewRef.current = true;
                setViewMode("board");
              }}
              className={`career-filter-pill gd-hit-target ${viewMode === "board" ? "is-active" : ""}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Board
            </button>
          </div>

          {/* 상태 필터: 보이는 글자(span)와 투명한 실제 <select> 를 겹친다.
              모바일 공통 규칙(responsive/screen-size-breakpoints.css: 모든 select 16px — iOS 확대 방지)이
              필터 글자를 16px 로 키워 "All statuse…" 처럼 크고 잘려 보였다(실기기 피드백).
              목록 행의 상태칸(.career-status-control)과 같은 방식: 글자는 span 이 위젯 글자 단계로 그리고,
              select 는 투명하게 덮여 눌림·선택만 맡는다(16px 그대로라 iOS 확대도 생기지 않음).
              모양: styles/widgets/career.css "상태 필터 겹침" 블록. */}
          <label className="career-status-filter-select career-status-filter">
            <span className="career-status-filter-label" aria-hidden="true">
              {statusFilter === "All" ? "All statuses" : statusFilter}
            </span>
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as CareerStatus | "All")
              }
              aria-label="Filter by status"
            >
              {(["All", ...statusOptions] as const).map((status) => (
                <option key={status} value={status}>
                  {status === "All" ? "All statuses" : status}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </label>
        </div>

        {/* Scroll Container: List View / Application Card instances */}
        <div className={viewMode === "board" ? "career-list career-list-hidden" : "career-list"}>
          {filteredItems.length === 0 ? (
            <div className="career-empty-box">
              No applications yet. Press + to add one.
            </div>
          ) : (
            filteredItems.map((item) => renderCareerCard(item))
          )}
        </div>

        {/* Figma Variant: Board View / status columns share the same CareerItem records */}
        {viewMode === "board" && (
          <div className="career-board">
            {boardColumns.map((column) => (
              <section key={column.status} className="career-board-column">
                <header className="career-board-column-header">
                  <strong>{column.status}</strong>
                  <span>{column.items.length}</span>
                </header>

                <div className="career-board-column-body">
                  {column.items.length === 0 ? (
                    <div className="career-empty-box career-board-empty">No cards</div>
                  ) : (
                    column.items.map((item) => renderCareerCard(item, true))
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
        {/* End of `.career-widget__body`: all following children belong to the
            root section or the separate Career detail portal, not this body. */}
        </div>
      </section>
      )}

      {/* Figma Component: Career Detail Floating Window / Dashboard 위를 이동·resize 가능 */}
      {selectedItem &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="career-floating-layer"
            onPointerDown={(event) => {
              /*
               * Floating dismiss contract:
               * Career owns a custom movable portal instead of the shared
               * FloatingWindow shell, so it mirrors the same outside-click
               * behavior here. 한국어: 창 바깥을 누르면 현재 입력값은 이미
               * controlled state에 저장되어 있으므로 detail 창만 닫는다.
               */
              if (event.target === event.currentTarget) {
                closeWindow();
              }
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 99999,
              pointerEvents: "auto",
            }}
          >
            <div
              className="career-floating-window"
              style={{
                position: "fixed",
                left: windowState.x,
                top: windowState.y,
                width: windowState.width,
                height: windowState.height,
                minWidth: 560,
                minHeight: 540,
                display: "grid",
                gridTemplateRows: "auto minmax(0, 1fr)",
                overflow: "hidden",
                pointerEvents: "auto",
              }}
            >
              {/* Floating Window Title Bar: drag handle + primary identity + window actions */}
              <div
                className="career-floating-titlebar"
                onPointerDown={startWindowMove}
                style={{
                  minHeight: 72,
                  padding: "16px 18px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  cursor: "grab",
                  userSelect: "none",
                }}
              >
                <div className="career-floating-title">
                  <GripHorizontal className="w-4 h-4" />

                  <div>
                    <div className="career-modal-kicker">Career Detail</div>
                    <h2>{selectedItem.company || "New Company"}</h2>
                    <p>{selectedItem.role || "New Position"}</p>
                  </div>
                </div>

                <div className="career-modal-actions">
                  {selectedItem.postingUrl && (
                    <button
                      type="button"
                      onClick={() => void openExternalUrl(selectedItem.postingUrl)}
                      className="career-small-button gd-hit-target"
                      title={selectedItem.postingUrl}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Posting
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={closeWindow}
                    className="career-icon-button career-floating-close-button gd-hit-target"
                    aria-label="Close career detail"
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scroll Container: Detail sections만 scroll되고 Title Bar는 고정된다. */}
              <div
                className="career-floating-body"
                style={{
                  minHeight: 0,
                  overflow: "auto",
                  padding: 18,
                  display: "grid",
                  alignContent: "start",
                  gap: 16,
                }}
              >
                <section className="career-detail-section">
                  <div className="career-section-title">Application Core</div>

                  <div className="career-detail-grid">
                    <label className="career-field">
                      <span>Company</span>
                      <input
                        value={selectedItem.company}
                        onChange={(event) =>
                          updateSelectedItem({
                            company: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="career-field">
                      <span>Role</span>
                      <input
                        value={selectedItem.role}
                        onChange={(event) =>
                          updateSelectedItem({
                            role: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="career-field">
                      <span>Status</span>
                      <select
                        value={selectedItem.status}
                        onChange={(event) =>
                          updateSelectedItem({
                            status: event.target.value as CareerStatus,
                          })
                        }
                      >
                        {statusOptions.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="career-field career-field-wide">
                      <span>Posting URL</span>
                      <input
                        value={selectedItem.postingUrl}
                        onChange={(event) =>
                          updateSelectedItem({
                            postingUrl: event.target.value,
                          })
                        }
                        placeholder="https://..."
                      />
                    </label>

                    <div className="career-field career-field-wide career-application-files">
                      <div className="career-job-images-header">
                        <div>
                          <strong>Application Documents</strong>
                          <span>
                            Word / HWP · {(selectedItem.applicationFiles ?? []).length}/{CAREER_DOCUMENT_LIMIT} files
                            · 4 MB each, 8 MB total
                          </span>
                        </div>
                        <label className="career-job-image-add">
                          <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                          Attach file
                          <input
                            type="file"
                            accept=".doc,.docx,.hwp,.hwpx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/x-hwp,application/haansofthwp,application/vnd.hancom.hwpx"
                            multiple
                            onChange={(event) => void addCareerDocuments(event)}
                          />
                        </label>
                      </div>

                      {documentError && (
                        <div className="career-job-image-error" role="alert">
                          {documentError}
                        </div>
                      )}

                      {(selectedItem.applicationFiles ?? []).length > 0 && (
                        <div className="career-document-list">
                          {(selectedItem.applicationFiles ?? []).map((file) => (
                            <div className="career-document-row" key={file.id}>
                              <a
                                href={file.dataUrl}
                                download={file.name}
                                className="career-document-download"
                                title={`Download ${file.name}`}
                              >
                                <FileText size={16} aria-hidden="true" />
                                <span>{file.name}</span>
                                <small>{formatFileSize(file.size)}</small>
                              </a>
                              <button
                                type="button"
                                className="career-document-remove gd-hit-target"
                                onClick={() => removeCareerDocument(file.id)}
                                aria-label={`Delete ${file.name}`}
                                title="Delete attachment"
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <label className="career-field career-field-wide">
                      <span>Job Posting</span>
                      <textarea
                        value={selectedItem.jobDescription}
                        onChange={(event) =>
                          updateSelectedItem({
                            jobDescription: event.target.value,
                          })
                        }
                        onPaste={handleJobDescriptionPaste}
                        className="career-textarea"
                        placeholder="Key points, preferred qualifications, required skills, keywords... (you can paste images)"
                      />
                    </label>
                  </div>

                  {/* Job detail photos stay beside the role description they explain. */}
                  {renderCareerImageGallery(
                    "jobImages",
                    "Job Detail Photos",
                    "Add screenshots of the job description, org charts or reference images."
                  )}
                </section>

                <section className="career-detail-section">
                  <div className="career-section-title">
                    Application period · Calendar
                  </div>

                  <div className="career-sync-note">
                    Only this period shows on the Calendar by default. Leave the dates empty if they aren't set yet. It appears as{" "}
                    <strong>
                      {selectedItem.company || "Company"} · Application period
                    </strong>
                    .
                  </div>

                  <div className="career-detail-grid">
                    <label className="career-field">
                      <span>Opens</span>
                      <input
                        type="date"
                        value={selectedItem.applicationStartDate}
                        onChange={(event) =>
                          updateSelectedItem({
                            applicationStartDate: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="career-field">
                      <span>Start time</span>
                      <input
                        type="time"
                        value={selectedItem.applicationStartTime}
                        onChange={(event) =>
                          updateSelectedItem({
                            applicationStartTime: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="career-field">
                      <span>Closes</span>
                      <input
                        type="date"
                        value={selectedItem.applicationEndDate}
                        onChange={(event) =>
                          updateSelectedItem({
                            applicationEndDate: event.target.value,
                            deadline: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="career-field">
                      <span>Deadline time</span>
                      <input
                        type="time"
                        value={selectedItem.applicationEndTime}
                        onChange={(event) =>
                          updateSelectedItem({
                            applicationEndTime: event.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="career-field">
                      <span>Location</span>
                      <input
                        value={selectedItem.location}
                        onChange={(event) =>
                          updateSelectedItem({
                            location: event.target.value,
                          })
                        }
                        placeholder="Seoul, Remote..."
                      />
                    </label>

                    <label className="career-field">
                      <span>Work Type</span>
                      <input
                        value={selectedItem.workType}
                        onChange={(event) =>
                          updateSelectedItem({
                            workType: event.target.value,
                          })
                        }
                        placeholder="New grad / intern / full-time..."
                      />
                    </label>
                  </div>

                  <div className="career-window-preview">
                    <CalendarDays className="w-4 h-4" />
                    {formatApplicationWindow(selectedItem)}
                  </div>

                  {/* 목록·보드 카드에 Synced / No date 칩을 보일지 (앱 전체 설정, 기본 숨김).
                      배치: widgets/career.css "칩 표시 체크" 섹션 */}
                  <label className="career-sync-chip-toggle">
                    <input
                      type="checkbox"
                      checked={syncChipVisible}
                      onChange={(event) => changeSyncChipVisible(event.target.checked)}
                    />
                    <span>Show calendar status (Synced / No date) in the list</span>
                  </label>
                </section>

                <section className="career-detail-section career-stage-section">
                  <div className="career-section-row">
                    <div className="career-stage-toolbar-copy">
                      <button
                        type="button"
                        className="career-section-title career-stage-toolbar-toggle"
                        aria-expanded={stageToolsExpanded}
                        onClick={() => setStageToolsExpanded((expanded) => !expanded)}
                      >
                        <span>Next stages · synced to Calendar</span>
                        <ChevronDown
                          aria-hidden="true"
                          className={stageToolsExpanded ? "is-expanded" : ""}
                        />
                      </button>
                      {stageToolsExpanded && (
                        <p className="career-section-subtitle">
                          Manage results, tests, exams and interviews here. Confirmed dates show on the Calendar;
                          if a date isn't set, write the expected timing instead.
                        </p>
                      )}
                    </div>

                    {stageToolsExpanded && (
                      <div className="career-stage-add-row">
                        {careerStageOptions
                          .filter((option) =>
                            [
                              "document-result",
                              "written-exam",
                              "interview-1",
                              "interview-2",
                              "other",
                            ].includes(option.kind)
                          )
                          .map((option) => (
                            <button
                              key={option.kind}
                              type="button"
                              onClick={() => addCareerStage(option.kind)}
                              className="career-small-button gd-hit-target"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              {option.label}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="career-stage-list">
                    {getCareerStages(selectedItem).length === 0 ? (
                      <div className="career-empty-box">
                        No stages yet. Add only the ones you need.
                      </div>
                    ) : (
                      getCareerStages(selectedItem).map((stage, index) => (
                        <article key={stage.id} className="career-stage-item">
                          <div className="career-stage-marker-wrap">
                            <span
                              className={`career-stage-marker status-${stage.status}`}
                            >
                              {index + 1}
                            </span>
                            <span className="career-stage-line" />
                          </div>

                          <div className="career-stage-card">
                            <div className="career-stage-top">
                              <select
                                value={stage.kind ?? "other"}
                                onChange={(event) => {
                                  const kind = event.target
                                    .value as CareerStageKind;
                                  const template =
                                    careerStageOptions.find(
                                      (option) => option.kind === kind
                                    ) ?? careerStageOptions[0];

                                  updateCareerStage(stage.id, {
                                    kind,
                                    label:
                                      stage.label === "" ||
                                      careerStageOptions.some(
                                        (option) =>
                                          option.label === stage.label
                                      )
                                        ? template.label
                                        : stage.label,
                                    time: stage.time || template.defaultTime,
                                  });
                                }}
                                className="career-stage-kind"
                                aria-label="Stage type"
                              >
                                {careerStageOptions.map((option) => (
                                  <option
                                    key={option.kind}
                                    value={option.kind}
                                  >
                                    {option.label}
                                  </option>
                                ))}
                              </select>

                              <input
                                value={stage.label}
                                onChange={(event) =>
                                  updateCareerStage(stage.id, {
                                    label: event.target.value,
                                  })
                                }
                                className="career-stage-title-input"
                                placeholder="Stage name"
                              />

                              <select
                                value={stage.status}
                                onChange={(event) =>
                                  updateCareerStage(stage.id, {
                                    status: event.target
                                      .value as CareerStageStatus,
                                  })
                                }
                                className="career-stage-status"
                                aria-label="Stage status"
                              >
                                {careerStageStatusOptions.map((option) => (
                                  <option
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => removeCareerStage(stage.id)}
                                className="career-stage-delete gd-hit-target"
                                title="Delete selection schedule"
                                aria-label={`Delete ${stage.label || "Stage"}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="career-stage-bottom">
                              <label className="career-field">
                                <span>Schedule Type</span>
                                <select
                                  value={stage.dateMode ?? "single"}
                                  onChange={(event) => {
                                    const dateMode = event.target
                                      .value as CareerStage["dateMode"];

                                    updateCareerStage(stage.id, {
                                      dateMode,
                                      endDate:
                                        dateMode === "single"
                                          ? stage.date ?? ""
                                          : stage.endDate,
                                      endTime:
                                        dateMode === "single"
                                          ? stage.endTime || stage.time
                                          : stage.endTime,
                                    });
                                  }}
                                  aria-label="Single day or date range"
                                >
                                  <option value="single">Single day</option>
                                  <option value="range">Range</option>
                                </select>
                              </label>

                              <label className="career-field">
                                <span>Date</span>
                                <input
                                  type="date"
                                  value={stage.date ?? ""}
                                  onChange={(event) =>
                                    updateCareerStage(stage.id, {
                                      date: event.target.value,
                                      endDate:
                                        stage.dateMode === "range"
                                          ? stage.endDate
                                          : event.target.value,
                                    })
                                  }
                                />
                              </label>

                              <label className="career-field">
                                <span>Time</span>
                                <input
                                  type="time"
                                  value={stage.time ?? ""}
                                  onChange={(event) =>
                                    updateCareerStage(stage.id, {
                                      time: event.target.value,
                                      endTime:
                                        stage.dateMode === "range"
                                          ? stage.endTime
                                          : stage.endTime || event.target.value,
                                    })
                                  }
                                />
                              </label>

                              {stage.dateMode === "range" && (
                                <label className="career-field">
                                  <span>End Date</span>
                                  <input
                                    type="date"
                                    value={stage.endDate ?? ""}
                                    onChange={(event) =>
                                      updateCareerStage(stage.id, {
                                        endDate: event.target.value,
                                      })
                                    }
                                  />
                                </label>
                              )}

                              <label className="career-field">
                                <span>End Time</span>
                                <input
                                  type="time"
                                  value={stage.endTime ?? ""}
                                  onChange={(event) =>
                                    updateCareerStage(stage.id, {
                                      endTime: event.target.value,
                                    })
                                  }
                                />
                              </label>
                            </div>

                            <label className="career-field career-stage-estimate-field">
                              <span>Expected timing · date not set</span>
                              <input
                                type="text"
                                value={stage.dateText ?? ""}
                                onChange={(event) =>
                                  updateCareerStage(stage.id, {
                                    dateText: event.target.value,
                                  })
                                }
                                placeholder="e.g. Results expected in the 2nd week of June"
                              />
                            </label>

                            <div className="career-stage-note-row">
                              <label className="career-field career-stage-note-field">
                                <span>Notes</span>
                                <textarea
                                  value={stage.notes ?? ""}
                                  onChange={(event) =>
                                    updateCareerStage(stage.id, {
                                      notes: event.target.value,
                                    })
                                  }
                                  className="career-stage-memo"
                                  placeholder="Test location, what to bring, links, how results are announced..."
                                />
                              </label>

                              <span className="career-stage-sync-note">
                                {stage.status === "skipped"
                                  ? "Skipped stages don't show on the Calendar"
                                  : stage.date
                                    ? "Linked to Calendar"
                                    : stage.dateText
                                      ? "Expected timing saved · shows on the Calendar once the date is set"
                                      : "Enter a date to show it on the Calendar"}
                              </span>
                            </div>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </section>

                <section className="career-detail-section career-cover-section">
                  <div className="career-section-row">
                    <div>
                      <div className="career-section-title">
                        Cover Letter Questions
                      </div>
                      <p className="career-section-subtitle">
                        Click a question to edit it · answer length counts
                        spaces
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={addCoverLetterItem}
                      className="career-small-button gd-hit-target"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Question
                    </button>
                  </div>

                  <div className="career-cover-wide-list">
                    {getCoverLetterItems(selectedItem).length === 0 ? (
                      <div className="career-empty-box">
                        No cover letter questions yet.
                      </div>
                    ) : (
                      getCoverLetterItems(selectedItem).map((item, index) => {
                        const answerCount = countWithSpaces(
                          item.answer ?? ""
                        );
                        const answerLimit = item.answerLimit;
                        const isOverLimit =
                          typeof answerLimit === "number" &&
                          answerCount > answerLimit;
                        const isCollapsed = Boolean(
                          collapsedCoverItems[item.id]
                        );

                        return (
                          <article
                            key={item.id}
                            className={[
                              "career-cover-wide-row",
                              isOverLimit ? "is-over-limit" : "",
                              isCollapsed ? "is-collapsed" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <div className="career-cover-question-line">
                              <FileText className="career-cover-icon" />

                              <textarea
                                value={item.question}
                                rows={1}
                                onInput={handleAutoGrowTextarea}
                                onFocus={(event) =>
                                  autoGrowTextarea(event.currentTarget)
                                }
                                onChange={(event) =>
                                  updateCoverLetterItem(item.id, {
                                    question: event.target.value,
                                  })
                                }
                                className="career-cover-question-input career-auto-textarea"
                                placeholder={`${index + 1}. Enter the cover letter question`}
                              />

                              <button
                                type="button"
                                onClick={() => toggleCoverLetterItem(item.id)}
                                className="career-cover-collapse-toggle"
                                aria-expanded={!isCollapsed}
                                title={isCollapsed ? "Expand answer" : "Collapse answer"}
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                                {isCollapsed ? "Expand" : "Collapse"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  updateCoverLetterItem(item.id, {
                                    status:
                                      item.status === "done"
                                        ? "drafting"
                                        : "done",
                                  })
                                }
                                className={`career-cover-done-toggle ${
                                  item.status === "done" ? "is-done" : ""
                                }`}
                                aria-pressed={item.status === "done"}
                              >
                                <span>
                                  {item.status === "done" && (
                                    <Check className="w-3 h-3" />
                                  )}
                                </span>
                                Done
                              </button>

                              <label className="career-cover-limit-field">
                                <span>Limit</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={item.answerLimit ?? ""}
                                  onChange={(event) =>
                                    updateCoverLetterItem(item.id, {
                                      answerLimit: parseAnswerLimit(
                                        event.target.value
                                      ),
                                    })
                                  }
                                  placeholder="600"
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() =>
                                  removeCoverLetterItem(item.id)
                                }
                                className="career-delete-button gd-hit-target"
                                title="Delete question"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {!isCollapsed && (
                              <div className="career-cover-writing-line">
                                <label className="career-cover-writing-field">
                                  <div className="career-cover-writing-header">
                                    <span>Answer</span>

                                    <strong
                                      className={isOverLimit ? "is-over" : ""}
                                    >
                                      {answerCount}
                                      {typeof answerLimit === "number"
                                        ? ` / ${answerLimit}`
                                        : " chars"}
                                    </strong>
                                  </div>

                                  <textarea
                                    value={item.answer ?? ""}
                                    rows={4}
                                    onInput={handleAutoGrowTextarea}
                                    onFocus={(event) =>
                                      autoGrowTextarea(event.currentTarget)
                                    }
                                    onChange={(event) =>
                                      updateCoverLetterItem(item.id, {
                                        answer: event.target.value,
                                      })
                                    }
                                    className="career-cover-answer-textarea career-auto-textarea"
                                    placeholder="Write your answer draft here"
                                  />

                                  {isOverLimit && (
                                    <div className="career-cover-limit-warning">
                                      Over by{" "}
                                      {answerCount - (answerLimit ?? 0)} characters (incl. spaces)
                                    </div>
                                  )}
                                </label>

                                <label className="career-cover-writing-field">
                                  <div className="career-cover-writing-header">
                                    <span>Strategy</span>
                                    <strong>Memo</strong>
                                  </div>

                                  <textarea
                                    value={item.strategy ?? item.memo ?? ""}
                                    rows={3}
                                    onInput={handleAutoGrowTextarea}
                                    onFocus={(event) =>
                                      autoGrowTextarea(event.currentTarget)
                                    }
                                    onChange={(event) =>
                                      updateCoverLetterItem(item.id, {
                                        strategy: event.target.value,
                                        memo: event.target.value,
                                      })
                                    }
                                    className="career-cover-strategy-textarea career-auto-textarea"
                                    placeholder="Keywords, structure, experiences to highlight, length plan"
                                  />
                                </label>
                              </div>
                            )}
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>

                <section className="career-detail-section">
                  <div className="career-section-title">Notes</div>

                  <textarea
                    value={selectedItem.notes}
                    onChange={(event) =>
                      updateSelectedItem({
                        notes: event.target.value,
                      })
                    }
                    className="career-textarea career-notes-textarea"
                    placeholder="Strategy, cover letter direction, interview prep notes..."
                  />

                  {/* Notes photos belong to the same application snapshot as text.
                      면접 메모 사진, 현장 자료, 손글씨 기록을 Notes와 함께 저장합니다. */}
                  {renderCareerImageGallery(
                    "noteImages",
                    "Notes Photos",
                    "Add photos or screenshots to keep with these notes."
                  )}
                </section>

                <div className="career-detail-danger-row">
                  <button
                    type="button"
                    onClick={() => {
                      deleteCareerItem(selectedItem.id);
                    }}
                    className="career-danger-button"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete application
                  </button>
                </div>
              </div>

              <div
                className="career-window-resize-handle"
                onPointerDown={startWindowResize}
                style={{
                  position: "absolute",
                  right: 8,
                  bottom: 8,
                  width: 24,
                  height: 24,
                  cursor: "nwse-resize",
                }}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
