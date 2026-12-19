/**
 * ============================================================
 * [Figma Mapping] Calendar / Quick Add Popover
 * ============================================================
 *
 * EN: Small popover opened by clicking an empty day cell (Month) or an empty
 *     spot on the time grid (Day). Type a title and press Enter to save; the
 *     time, memo and color are optional. Opening an existing event still uses
 *     the full Calendar Event window.
 * KO: 빈 날짜 칸(월간)이나 시간표의 빈 자리(일간)를 누르면 뜨는 작은 입력창.
 *     제목만 적고 Enter 를 누르면 저장된다. 시간·메모·색은 선택 사항이다.
 *     이미 있는 일정을 열 때는 기존 "Calendar Event" 상세 창을 그대로 쓴다.
 *
 * Parent / 부모: src/components/widgets/CalendarWidget.tsx
 * Reuses / 재사용: EventColorPicker (기존 색 선택 · HEX · 사용자 색 그대로)
 * Style / 스타일: src/styles/widgets/calendar.css 의 "Quick add popover" 섹션
 *                 (색: themes/widgets/calendar.css)
 * Figma 구조: Popover Frame > Title Input + Time Row (Start / End / All day)
 *             + Memo Input + Color Picker + Footer (Open full editor / Save)
 * Variants: Month (날짜만) / Day (시간 미리 채움) / All day
 *
 * Keyboard / 키보드: Enter 저장 · Esc 닫기 · Tab 다음 칸.
 * Position / 위치: 누른 자리 옆에 뜨고, 화면 밖으로 나가지 않게 JS 로만 보정한다
 *   (크기는 CSS 담당, 여기서는 좌표만 계산한다).
 * ============================================================
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Maximize2 } from "lucide-react";

import { EventColorPicker } from "./EventColorPicker";

export type QuickAddDraft = {
  title: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  notes: string;
  color: string;
};

export type QuickAddRequest = {
  /** 일정이 들어갈 날짜 (yyyy-mm-dd). */
  date: string;
  /** 시간표에서 눌렀을 때 미리 채울 시작 시각 ("09:30"). 없으면 하루 종일. */
  startTime?: string;
  /** 눌린 자리의 화면 좌표 (팝오버를 옆에 띄우는 기준). */
  x: number;
  y: number;
};

type QuickAddPopoverProps = {
  request: QuickAddRequest;
  /** 새 일정의 기본 색. */
  initialColor: string;
  onSave: (draft: QuickAddDraft) => void;
  onClose: () => void;
  /** "자세히" — 저장 없이 전체 편집 창으로 넘어간다. */
  onOpenFull: (draft: QuickAddDraft) => void;
};

const POPOVER_WIDTH = 320;
const EDGE_GAP = 12;

const pad2 = (value: number) => String(value).padStart(2, "0");

/** "09:30" + 60분 → "10:30" (24시를 넘으면 23:59 로 맞춘다). */
const addMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, (h || 0) * 60 + (m || 0) + minutes);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
};

export const QuickAddPopover = ({
  request,
  initialColor,
  onSave,
  onClose,
  onOpenFull,
}: QuickAddPopoverProps) => {
  const rootRef = useRef<HTMLFormElement | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState(initialColor);
  const [allDay, setAllDay] = useState(!request.startTime);
  const [startTime, setStartTime] = useState(request.startTime ?? "09:00");
  const [endTime, setEndTime] = useState(
    addMinutes(request.startTime ?? "09:00", 60)
  );
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: request.x,
    top: request.y,
  });

  /* 열리면 제목 칸에 바로 커서를 둔다. */
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  /* 팝오버 크기를 잰 뒤 화면 안으로 좌표를 보정한다. */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const { width, height } = root.getBoundingClientRect();
    const maxLeft = window.innerWidth - width - EDGE_GAP;
    const maxTop = window.innerHeight - height - EDGE_GAP;
    setPosition({
      left: Math.max(EDGE_GAP, Math.min(request.x + 12, maxLeft)),
      top: Math.max(EDGE_GAP, Math.min(request.y + 12, maxTop)),
    });
  }, [request.x, request.y]);

  /* 바깥을 누르거나 Esc 를 누르면 닫는다. */
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      onClose();
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const buildDraft = (): QuickAddDraft => ({
    title: title.trim() || "New Event",
    startDate: request.date,
    startTime: allDay ? "00:00" : startTime,
    endDate: request.date,
    endTime: allDay ? "23:59" : endTime,
    notes: notes.trim(),
    color,
  });

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    onSave(buildDraft());
  };

  /* 메모 칸에서 Enter 로 저장(여러 줄은 Shift+Enter). */
  const handleNotesKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") submit();
  };

  return createPortal(
    <form
      ref={rootRef}
      className="calendar-quick-add"
      style={{ left: position.left, top: position.top, width: POPOVER_WIDTH } as CSSProperties}
      onSubmit={submit}
      aria-label="Quick add event"
    >
      <input
        ref={titleRef}
        className="calendar-quick-add-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="제목을 적고 Enter"
        aria-label="Event title"
        spellCheck={false}
      />

      <div className="calendar-quick-add-row">
        <span className="calendar-quick-add-date">{request.date}</span>
        <label className="calendar-quick-add-allday">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(event) => setAllDay(event.target.checked)}
          />
          <span>하루 종일</span>
        </label>
      </div>

      {!allDay && (
        <div className="calendar-quick-add-row">
          <input
            type="time"
            value={startTime}
            onChange={(event) => {
              setStartTime(event.target.value);
              if (event.target.value && event.target.value >= endTime) {
                setEndTime(addMinutes(event.target.value, 60));
              }
            }}
            aria-label="Start time"
          />
          <span aria-hidden="true">→</span>
          <input
            type="time"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
            aria-label="End time"
          />
        </div>
      )}

      <input
        className="calendar-quick-add-notes"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        onKeyDown={handleNotesKeyDown}
        placeholder="메모 (선택)"
        aria-label="Memo"
      />

      <EventColorPicker value={color} onChange={setColor} />

      <div className="calendar-quick-add-footer">
        <button
          type="button"
          className="calendar-quick-add-full"
          onClick={() => onOpenFull(buildDraft())}
          title="Open the full editor"
        >
          <Maximize2 className="w-3 h-3" />
          <span>자세히</span>
        </button>
        <button type="submit" className="calendar-quick-add-save">
          저장
        </button>
      </div>
    </form>,
    document.body
  );
};
