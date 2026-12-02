/** Date-based scrapbook. Coordinates are in a 900px notebook, independent of
 * viewport size. Photos, editable stickers and ink share one ordered layer list.
 * Existing Journal/Memo records and the old canvas snapshot remain untouched. */
import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Eraser,
  ImagePlus,
  MousePointer2,
  Music2,
  Pencil,
  Plus,
  Redo2,
  Smile,
  Star,
  Sun,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { prepareLocalImageDataUrl } from "../../lib/localImage";
import { addDaysToDateString, todayString } from "./journal/journalUtils";

type Kind =
  | "text"
  | "photo"
  | "music"
  | "weather"
  | "date"
  | "rating"
  | "mood"
  | "place"
  | "deco"
  | "clock"
  | "ink";
type Piece = {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  text: string;
  detail: string;
  color: string;
  background: string;
  size: number;
  style: string;
  src?: string;
  url?: string;
  rating?: number;
  points?: number[][];
};
type Page = { pieces: Piece[]; paper: string; height: number };
type Book = Record<string, Page>;
const EMPTY: Book = {};
const PAPER_WIDTH = 900;
const blank = (): Page => ({ pieces: [], paper: "grid", height: 1200 });
const uid = () => crypto.randomUUID();
const labels: Record<Kind, string> = {
  text: "글",
  photo: "사진",
  music: "음악",
  weather: "날씨",
  date: "날짜",
  rating: "별점",
  mood: "기분",
  place: "장소",
  deco: "장식",
  clock: "시간",
  ink: "손그림",
};
const swatches = [
  "#27292f",
  "#ec768f",
  "#e6ad49",
  "#72a591",
  "#729fc9",
  "#9c88ba",
  "#ffffff",
];
const stickerKinds: Kind[] = [
  "music",
  "weather",
  "date",
  "clock",
  "rating",
  "mood",
  "place",
  "deco",
];
const defaults: Partial<Record<Kind, Partial<Piece>>> = {
  text: {
    text: "오늘의 작은 기록",
    detail: "",
    w: 290,
    h: 160,
    background: "transparent",
    size: 25,
    style: "handwriting",
  },
  photo: { text: "a little moment", w: 320, h: 360, style: "polaroid" },
  music: {
    text: "오늘의 노래",
    detail: "아티스트",
    w: 310,
    h: 110,
    style: "light",
  },
  weather: {
    text: "23°",
    detail: "맑음 · 서울",
    w: 165,
    h: 190,
    style: "light",
  },
  clock: {
    text: new Date().toLocaleTimeString("ko-KR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    detail: "기억하고 싶은 시간",
    w: 240,
    h: 135,
    style: "dark",
  },
  date: { text: "", detail: "", w: 145, h: 165, style: "light" },
  rating: { text: "오늘의 평점", rating: 4, w: 265, h: 110 },
  mood: { text: "오늘의 기분", detail: "좋아", w: 170, h: 190 },
  place: {
    text: "기억하고 싶은 곳",
    detail: "장소를 기록해요",
    w: 230,
    h: 210,
  },
  deco: {
    text: "✦",
    w: 110,
    h: 110,
    background: "transparent",
    color: "#bf9dc9",
    size: 84,
  },
};
function createPiece(kind: Kind, count: number): Piece {
  return {
    id: uid(),
    kind,
    x: 70 + (count % 4) * 30,
    y: 90 + (count % 5) * 45,
    w: 240,
    h: 160,
    rotation: 0,
    text: "",
    detail: "",
    color: "#303139",
    background: "#ffffff",
    size: 18,
    style: "light",
    ...defaults[kind],
    ...(kind === "clock"
      ? {
          text: new Date().toLocaleTimeString("ko-KR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
          background: "#25262e",
          color: "#ffffff",
        }
      : {}),
  };
}
function initialBook(): Book {
  // Import only the old quick notes; never overwrite the previous snapshot.
  try {
    if (localStorage.getItem("glassday.diary.pages.v2")) return EMPTY;
    const old = JSON.parse(
      localStorage.getItem("glassday.diary.canvas.v1") || "{}",
    );
    const notes = (old.items || []).filter(
      (item: { kind: string; text?: string }) =>
        item.kind === "note" && item.text,
    );
    return notes.length
      ? {
          [todayString()]: {
            ...blank(),
            pieces: notes.map((note: { text: string }, i: number) => ({
              ...createPiece("text", i),
              text: note.text,
            })),
          },
        }
      : EMPTY;
  } catch {
    return EMPTY;
  }
}

export const DiaryWorkspace = () => {
  const [fallback] = useState(initialBook);
  const { value: book, setValue: setBook } = useLocalStorage<Book>(
    "glassday.diary.pages.v2",
    fallback,
  );
  const [date, setDate] = useState(todayString);
  const [month, setMonth] = useState(() => todayString().slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<"select" | "pen" | "eraser">("select");
  const [tray, setTray] = useState(false);
  const [color, setColor] = useState("#27292f");
  const [brush, setBrush] = useState(4);
  const [history, setHistory] = useState<Page[]>([]);
  const [future, setFuture] = useState<Page[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const paperRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const storageError = (() => {
    try {
      return Object.keys(book).length &&
        localStorage.getItem("glassday.diary.pages.v2") !== JSON.stringify(book)
        ? "저장 공간이 부족해 이번 변경을 저장하지 못했어요. 사진 수를 줄이거나 브라우저 저장 공간을 확보해 주세요."
        : "";
    } catch {
      return "저장 공간을 사용할 수 없어 변경 내용을 저장하지 못했어요.";
    }
  })();
  const gesture = useRef<{
    mode: "move" | "resize" | "draw";
    startX: number;
    startY: number;
    original: Piece;
    before: Page;
  } | null>(null);
  const [draftPage, setDraftPage] = useState<Page | null>(null);
  const page = draftPage ?? book[date] ?? blank();
  const active = page.pieces.find((p) => p.id === selected);
  const commit = (next: Page, remember = true) => {
    // Pointer movement stays in memory; persist once when the gesture ends.
    if (!remember) {
      setDraftPage(next);
      return;
    }
    setDraftPage(null);
    if (remember) {
      setHistory((h) => [...h.slice(-29), page]);
      setFuture([]);
    }
    setBook((current) => ({ ...current, [date]: next }));
  };
  const update = (patch: Partial<Piece>, remember = true) => {
    if (active)
      commit(
        {
          ...page,
          pieces: page.pieces.map((p) =>
            p.id === active.id ? { ...p, ...patch } : p,
          ),
        },
        remember,
      );
  };
  const chooseDate = (next: string) => {
    if (!next) return;
    setDraftPage(null);
    gesture.current = null;
    setDate(next);
    setMonth(next.slice(0, 7));
    setSelected(null);
    setHistory([]);
    setFuture([]);
    setTool("select");
  };
  const add = (kind: Kind, src?: string) => {
    const piece = {
      ...createPiece(kind, page.pieces.length),
      ...(src ? { src } : {}),
    };
    commit({ ...page, pieces: [...page.pieces, piece] });
    setSelected(piece.id);
    setTool("select");
    setTray(false);
  };
  const undo = () => {
    if (!history.length) return;
    setFuture((f) => [...f, page]);
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBook((b) => ({ ...b, [date]: prev }));
    setSelected(null);
  };
  const redo = () => {
    if (!future.length) return;
    setHistory((h) => [...h, page]);
    const next = future[future.length - 1];
    setFuture((f) => f.slice(0, -1));
    setBook((b) => ({ ...b, [date]: next }));
    setSelected(null);
  };
  const point = (event: ReactPointerEvent) => {
    const bounds = paperRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) * PAPER_WIDTH) / bounds.width,
      y: ((event.clientY - bounds.top) * PAPER_WIDTH) / bounds.width,
    };
  };
  const begin = (
    event: ReactPointerEvent,
    piece: Piece,
    mode: "move" | "resize",
  ) => {
    if (tool !== "select") return;
    event.stopPropagation();
    event.preventDefault();
    setSelected(piece.id);
    const p = point(event);
    gesture.current = {
      mode,
      startX: p.x,
      startY: p.y,
      original: piece,
      before: page,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const draw = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool === "select") {
      setSelected(null);
      return;
    }
    if (tool === "eraser") return;
    event.preventDefault();
    const p = point(event);
    const piece: Piece = {
      ...createPiece("ink", 0),
      x: 0,
      y: 0,
      w: PAPER_WIDTH,
      h: page.height,
      color,
      size: brush,
      points: [
        [p.x, p.y],
        [p.x, p.y],
      ],
    };
    gesture.current = {
      mode: "draw",
      startX: p.x,
      startY: p.y,
      original: piece,
      before: page,
    };
    commit({ ...page, pieces: [...page.pieces, piece] }, false);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const p = point(event);
    const dx = p.x - g.startX;
    const dy = p.y - g.startY;
    if (g.mode === "draw") {
      const last = g.original.points!.at(-1)!;
      if (Math.hypot(last[0] - p.x, last[1] - p.y) < 1) return;
      g.original = {
        ...g.original,
        points: [...g.original.points!, [p.x, p.y]],
      };
      commit(
        {
          ...page,
          pieces: page.pieces.map((item) =>
            item.id === g.original.id ? g.original : item,
          ),
        },
        false,
      );
    } else {
      const patch =
        g.mode === "move"
          ? {
              x: Math.max(
                0,
                Math.min(PAPER_WIDTH - g.original.w, g.original.x + dx),
              ),
              y: Math.max(
                0,
                Math.min(page.height - g.original.h, g.original.y + dy),
              ),
            }
          : {
              w: Math.max(
                70,
                Math.min(PAPER_WIDTH - g.original.x, g.original.w + dx),
              ),
              h: Math.max(
                60,
                Math.min(page.height - g.original.y, g.original.h + dy),
              ),
            };
      commit(
        {
          ...page,
          pieces: page.pieces.map((item) =>
            item.id === g.original.id ? { ...item, ...patch } : item,
          ),
        },
        false,
      );
    }
  };
  const end = () => {
    if (!gesture.current) return;
    const before = gesture.current.before;
    gesture.current = null;
    setBook((current) => ({ ...current, [date]: page }));
    setDraftPage(null);
    setHistory((h) => [...h.slice(-29), before]);
    setFuture([]);
  };
  const pickImage = (target: string | null = null) => {
    imageTarget.current = target;
    fileRef.current?.click();
  };
  const upload = async (files: FileList | null) => {
    if (!files) return;
    setUploading(true);
    setError("");
    const additions: Piece[] = [];
    try {
      for (const file of Array.from(files).slice(0, 8)) {
        const src = await prepareLocalImageDataUrl(file, {
          maxInputBytes: 20 * 1024 * 1024,
          maxEdge: 1400,
          quality: 0.82,
        });
        additions.push({
          ...createPiece("photo", page.pieces.length + additions.length),
          src,
        });
      }
      if (imageTarget.current) {
        commit({
          ...page,
          pieces: page.pieces.map((p) =>
            p.id === imageTarget.current ? { ...p, src: additions[0]?.src } : p,
          ),
        });
      } else {
        commit({ ...page, pieces: [...page.pieces, ...additions] });
        setSelected(additions.at(-1)?.id ?? null);
      }
      setTool("select");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "사진을 불러오지 못했어요.",
      );
    } finally {
      imageTarget.current = null;
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  const monthDate = new Date(`${month}-01T12:00:00`);
  const days = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth() + 1,
    0,
  ).getDate();
  const monthOffset = (delta: number) => {
    const next = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + delta,
      1,
      12,
    );
    setMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`,
    );
  };
  const dateObject = new Date(`${date}T12:00:00`);
  const renderPiece = (p: Piece) => {
    if (p.kind === "photo")
      return (
        <>
          <img src={p.src} alt={p.text || "다이어리 사진"} draggable={false} />
          <span className="diary-photo-caption">{p.text}</span>
        </>
      );
    if (p.kind === "text" || p.kind === "deco")
      return <span className="diary-written">{p.text}</span>;
    if (p.kind === "music")
      return (
        <>
          <div className="diary-album">
            {p.src ? <img src={p.src} alt="앨범 이미지" /> : <Music2 />}
          </div>
          <div className="diary-song">
            <strong>{p.text}</strong>
            <small>{p.detail}</small>
            <div className="diary-song-track" />
            <small>
              0:00 <span>나의 플레이리스트</span>
            </small>
          </div>
        </>
      );
    if (p.kind === "weather")
      return (
        <>
          <Sun className="diary-weather-symbol" />
          <strong className="diary-temperature">{p.text}</strong>
          <span>{p.detail}</span>
        </>
      );
    if (p.kind === "clock")
      return (
        <>
          <small>{p.detail}</small>
          <strong className="diary-clock-value">{p.text}</strong>
        </>
      );
    if (p.kind === "date")
      return (
        <>
          <small>
            {dateObject.toLocaleDateString("ko-KR", { month: "long" })}
          </small>
          <strong className="diary-date-number">{dateObject.getDate()}</strong>
          <span>
            {dateObject.toLocaleDateString("ko-KR", { weekday: "long" })}
          </span>
        </>
      );
    if (p.kind === "rating")
      return (
        <>
          <span>{p.text}</span>
          <div className="diary-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                aria-label={`${n}점`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setSelected(p.id);
                  commit({
                    ...page,
                    pieces: page.pieces.map((item) =>
                      item.id === p.id ? { ...item, rating: n } : item,
                    ),
                  });
                }}
              >
                <Star fill={n <= (p.rating ?? 0) ? "currentColor" : "none"} />
              </button>
            ))}
          </div>
        </>
      );
    if (p.kind === "mood")
      return (
        <>
          <span>{p.text}</span>
          <Smile className="diary-mood-face" />
          <strong>{p.detail}</strong>
        </>
      );
    if (p.kind === "place")
      return (
        <>
          <div className="diary-location-mark">
            <Sun />
            <span>{p.detail}</span>
          </div>
          <strong>{p.text}</strong>
          {p.url && /^https?:\/\//i.test(p.url) && (
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer"
              onPointerDown={(e) => e.stopPropagation()}
            >
              지도에서 보기 ↗
            </a>
          )}
        </>
      );
    return null;
  };
  return (
    <section className="diary-workspace" aria-label="날짜별 다이어리">
      <div role="complementary" className="diary-library">
        <div className="diary-library-title">
          <span>My diary</span>
          <small>작은 순간을 모아서</small>
        </div>
        <div className="diary-month-nav">
          <button onClick={() => monthOffset(-1)} aria-label="이전 달">
            <ChevronLeft />
          </button>
          <strong>
            {monthDate.toLocaleDateString("ko-KR", {
              year: "numeric",
              month: "long",
            })}
          </strong>
          <button onClick={() => monthOffset(1)} aria-label="다음 달">
            <ChevronRight />
          </button>
        </div>
        <div className="diary-mini-calendar">
          {"일월화수목금토".split("").map((d) => (
            <small key={d}>{d}</small>
          ))}
          {Array.from({ length: monthDate.getDay() }, (_, i) => (
            <span key={`empty-${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const day = `${month}-${String(i + 1).padStart(2, "0")}`;
            return (
              <button
                key={day}
                className={day === date ? "is-selected" : ""}
                data-recorded={Boolean(book[day]?.pieces.length)}
                onClick={() => chooseDate(day)}
                aria-label={day}
                aria-pressed={day === date}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <button
          className="diary-today"
          onClick={() => chooseDate(todayString())}
        >
          오늘의 페이지
        </button>
        <div className="diary-recent">
          <small>기록한 날</small>
          {Object.keys(book)
            .filter((d) => book[d].pieces.length)
            .sort()
            .reverse()
            .slice(0, 8)
            .map((d) => (
              <button
                key={d}
                onClick={() => chooseDate(d)}
                className={d === date ? "is-current" : ""}
              >
                <span>{d.slice(5).replace("-", ". ")}</span>
                <small>
                  {book[d].pieces.filter((p) => p.kind === "photo").length}{" "}
                  photos
                </small>
              </button>
            ))}
        </div>
      </div>
      <div className="diary-studio">
        <header className="diary-page-header">
          <div>
            <small>
              {dateObject.toLocaleDateString("en-US", { weekday: "long" })}
            </small>
            <h2>
              {dateObject.toLocaleDateString("ko-KR", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </h2>
          </div>
          <div className="diary-page-actions">
            <button
              onClick={() => chooseDate(addDaysToDateString(date, -1))}
              aria-label="이전 날"
            >
              <ChevronLeft />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => chooseDate(e.target.value)}
              aria-label="다이어리 날짜"
            />
            <button
              onClick={() => chooseDate(addDaysToDateString(date, 1))}
              aria-label="다음 날"
            >
              <ChevronRight />
            </button>
          </div>
        </header>
        {(error || storageError) && (
          <p className="diary-error" role="alert">
            {error || storageError}
          </p>
        )}
        <div className="diary-paper-scroll">
          <div
            ref={paperRef}
            className={`diary-paper diary-paper--${page.paper} tool-${tool}`}
            style={{
              aspectRatio: `${PAPER_WIDTH}/${page.height}`,
              width: `${zoom}%`,
            }}
            onPointerDown={draw}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          >
            {!page.pieces.length && (
              <div className="diary-paper-empty">
                <span>
                  {String(dateObject.getMonth() + 1).padStart(2, "0")} /{" "}
                  {String(dateObject.getDate()).padStart(2, "0")}
                </span>
                <p>기억하고 싶은 오늘</p>
                <small>사진 한 장, 짧은 글, 그리고 작은 낙서.</small>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => pickImage()}
                >
                  <ImagePlus />첫 사진 붙이기
                </button>
              </div>
            )}
            {page.pieces.map((p) =>
              p.kind === "ink" ? (
                <svg
                  key={p.id}
                  className="diary-ink"
                  viewBox={`0 0 ${PAPER_WIDTH} ${page.height}`}
                  style={{ zIndex: page.pieces.indexOf(p) + 1 }}
                >
                  <polyline
                    points={p.points?.map((v) => v.join(",")).join(" ")}
                    stroke={p.color}
                    strokeWidth={p.size}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      pointerEvents: tool === "eraser" ? "stroke" : "none",
                      cursor: tool === "eraser" ? "crosshair" : "inherit",
                    }}
                    onPointerDown={(e) => {
                      if (tool === "eraser") {
                        e.stopPropagation();
                        commit({
                          ...page,
                          pieces: page.pieces.filter(
                            (item) => item.id !== p.id,
                          ),
                        });
                      }
                    }}
                  />
                </svg>
              ) : (
                <article
                  key={p.id}
                  className={`diary-piece diary-piece--${p.kind} style-${p.style} ${selected === p.id ? "is-selected" : ""}`}
                  style={{
                    left: `${p.x / 9}%`,
                    top: `${(p.y / page.height) * 100}%`,
                    width: `${p.w / 9}%`,
                    height: `${(p.h / page.height) * 100}%`,
                    transform: `rotate(${p.rotation}deg)`,
                    color: p.color,
                    background: p.background,
                    fontSize: `${p.size / 9}cqw`,
                    zIndex: page.pieces.indexOf(p) + 1,
                    pointerEvents: tool === "select" ? "auto" : "none",
                  }}
                  onPointerDown={(e) => begin(e, p, "move")}
                  tabIndex={0}
                  aria-label={`${labels[p.kind]} 선택`}
                  onFocus={(e) => {
                    if (e.target === e.currentTarget) setSelected(p.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const steps: Record<string, number[]> = {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    };
                    if (steps[e.key]) {
                      e.preventDefault();
                      const [dx, dy] = steps[e.key];
                      const n = e.shiftKey ? 10 : 1;
                      commit({
                        ...page,
                        pieces: page.pieces.map((item) =>
                          item.id === p.id
                            ? {
                                ...item,
                                x: Math.max(
                                  0,
                                  Math.min(
                                    PAPER_WIDTH - item.w,
                                    item.x + dx * n,
                                  ),
                                ),
                                y: Math.max(
                                  0,
                                  Math.min(
                                    page.height - item.h,
                                    item.y + dy * n,
                                  ),
                                ),
                              }
                            : item,
                        ),
                      });
                    }
                    if (e.key === "Delete" || e.key === "Backspace") {
                      e.preventDefault();
                      commit({
                        ...page,
                        pieces: page.pieces.filter((item) => item.id !== p.id),
                      });
                      setSelected(null);
                    }
                  }}
                >
                  {renderPiece(p)}
                  {selected === p.id && (
                    <button
                      className="diary-piece-resize"
                      aria-label="크기 조절"
                      onPointerDown={(e) => begin(e, p, "resize")}
                    />
                  )}
                </article>
              ),
            )}
          </div>
          <button
            className="diary-extend"
            onClick={() => commit({ ...page, height: page.height + 400 })}
          >
            <Plus />
            종이 늘리기
          </button>
        </div>
        {tray && (
          <div className="diary-sticker-tray">
            <header>
              <strong>오늘의 조각</strong>
              <button onClick={() => setTray(false)} aria-label="스티커 닫기">
                <X />
              </button>
            </header>
            <div>
              {stickerKinds.map((kind) => (
                <button key={kind} onClick={() => add(kind)}>
                  <span>
                    {kind === "music" ? (
                      <Music2 />
                    ) : kind === "weather" ? (
                      <Sun />
                    ) : kind === "rating" ? (
                      <Star />
                    ) : kind === "mood" ? (
                      <Smile />
                    ) : kind === "clock" ? (
                      <Clock3 />
                    ) : kind === "date" ? (
                      "01"
                    ) : kind === "deco" ? (
                      "✦"
                    ) : (
                      "↗"
                    )}
                  </span>
                  {labels[kind]}
                </button>
              ))}
            </div>
            <small>추가한 조각을 누르면 글과 스타일을 바꿀 수 있어요.</small>
          </div>
        )}
        <div className="diary-tools" role="toolbar" aria-label="다꾸 도구">
          <button
            onClick={undo}
            disabled={!history.length}
            aria-label="실행 취소"
          >
            <Undo2 />
          </button>
          <button
            onClick={redo}
            disabled={!future.length}
            aria-label="다시 실행"
          >
            <Redo2 />
          </button>
          <i />
          <button
            aria-pressed={tool === "select"}
            onClick={() => setTool("select")}
            title="선택 / 이동"
          >
            <MousePointer2 />
          </button>
          <button onClick={() => add("text")} title="글 추가">
            <Type />
          </button>
          <button
            onClick={() => pickImage()}
            title="사진 / 내 스티커 추가"
            disabled={uploading}
          >
            <ImagePlus />
          </button>
          <button
            aria-expanded={tray}
            onClick={() => setTray(!tray)}
            title="스티커"
          >
            <Smile />
          </button>
          <i />
          <button
            aria-pressed={tool === "pen"}
            onClick={() => {
              setTool("pen");
              setSelected(null);
            }}
            title="펜"
          >
            <Pencil />
          </button>
          <button
            aria-pressed={tool === "eraser"}
            onClick={() => {
              setTool("eraser");
              setSelected(null);
            }}
            title="획 지우개"
          >
            <Eraser />
          </button>
          <input
            type="range"
            min="1"
            max="24"
            value={brush}
            onChange={(e) => setBrush(Number(e.target.value))}
            aria-label="펜 굵기"
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            aria-label="펜 색상"
          />
          <select
            aria-label="종이 종류"
            value={page.paper}
            onChange={(e) => commit({ ...page, paper: e.target.value })}
          >
            <option value="plain">무지</option>
            <option value="grid">모눈</option>
            <option value="lines">줄노트</option>
            <option value="pink">핑크</option>
            <option value="cream">크림</option>
          </select>
          <select
            aria-label="캔버스 확대"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          >
            <option value={100}>100%</option>
            <option value={150}>150%</option>
            <option value={200}>200%</option>
          </select>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => void upload(e.target.files)}
        />
        <span className="diary-save-status" role="status">
          {uploading ? (
            "사진 불러오는 중…"
          ) : error || storageError ? (
            "저장 상태를 확인해 주세요"
          ) : (
            <>
              <Check />
              자동 저장
            </>
          )}
        </span>
      </div>
      {active && (
        <div
          role="complementary"
          className="diary-inspector"
          aria-label="선택한 조각 편집"
        >
          <header>
            <strong>{labels[active.kind]} 편집</strong>
            <button onClick={() => setSelected(null)} aria-label="편집 닫기">
              <X />
            </button>
          </header>
          {active.kind !== "date" && (
            <>
              <label>
                내용
                <textarea
                  value={active.text}
                  onChange={(e) => update({ text: e.target.value })}
                />
              </label>
              {["music", "weather", "mood", "place", "clock"].includes(
                active.kind,
              ) && (
                <label>
                  상세 내용
                  <input
                    value={active.detail}
                    onChange={(e) => update({ detail: e.target.value })}
                  />
                </label>
              )}
            </>
          )}
          {["music", "place"].includes(active.kind) && (
            <label>
              {active.kind === "music" ? "노래 링크" : "지도 링크"}
              <input
                type="url"
                placeholder="https://"
                value={active.url ?? ""}
                onChange={(e) => update({ url: e.target.value })}
              />
            </label>
          )}
          {active.kind === "music" &&
            active.url &&
            /^https?:\/\//i.test(active.url) && (
              <a href={active.url} target="_blank" rel="noreferrer">
                노래 열기 ↗
              </a>
            )}
          {["photo", "music"].includes(active.kind) && (
            <button
              className="diary-replace-image"
              onClick={() => pickImage(active.id)}
            >
              <ImagePlus />
              {active.kind === "music" ? "앨범 이미지" : "사진 바꾸기"}
            </button>
          )}
          <label>
            스타일
            <select
              value={active.style}
              onChange={(e) => {
                const style = e.target.value;
                update({
                  style,
                  ...(style === "dark"
                    ? { background: "#25262e", color: "#ffffff" }
                    : style === "light"
                      ? { background: "#ffffff", color: "#303139" }
                      : style === "glass"
                        ? { background: "#ffffffa8", color: "#303139" }
                        : {}),
                });
              }}
            >
              {(active.kind === "photo"
                ? ["polaroid", "rounded", "circle", "cutout"]
                : active.kind === "text"
                  ? ["handwriting", "sans", "serif"]
                  : ["light", "dark", "glass"]
              ).map((s) => (
                <option key={s} value={s}>
                  {
                    (
                      {
                        polaroid: "폴라로이드",
                        rounded: "둥근 사진",
                        circle: "원형",
                        cutout: "원본 / 투명 스티커",
                        handwriting: "손글씨",
                        sans: "고딕",
                        serif: "명조",
                        light: "밝게",
                        dark: "어둡게",
                        glass: "반투명",
                      } as Record<string, string>
                    )[s]
                  }
                </option>
              ))}
            </select>
          </label>
          <label>
            글씨 크기
            <input
              type="range"
              min="12"
              max="96"
              value={active.size}
              onChange={(e) => update({ size: Number(e.target.value) })}
            />
          </label>
          <label>
            회전 <span>{active.rotation}°</span>
            <input
              type="range"
              min="-180"
              max="180"
              value={active.rotation}
              onChange={(e) => update({ rotation: Number(e.target.value) })}
            />
          </label>
          <label>
            크기
            <input
              type="range"
              min="80"
              max="700"
              value={active.w}
              onChange={(e) => {
                const w = Math.min(
                  Number(e.target.value),
                  PAPER_WIDTH - active.x,
                );
                update({
                  w,
                  h: Math.min(
                    page.height - active.y,
                    (active.h * w) / active.w,
                  ),
                });
              }}
            />
          </label>
          <div className="diary-colors">
            {swatches.map((c) => (
              <button
                key={c}
                aria-label={`글씨 색 ${c}`}
                style={{ background: c }}
                onClick={() => update({ color: c })}
              />
            ))}
            <input
              type="color"
              value={active.color}
              onChange={(e) => update({ color: e.target.value })}
              aria-label="글씨 색"
            />
          </div>
          <label>
            바탕색
            <input
              type="color"
              value={
                active.background === "transparent"
                  ? "#ffffff"
                  : active.background
              }
              onChange={(e) => update({ background: e.target.value })}
            />
            <button onClick={() => update({ background: "transparent" })}>
              투명하게
            </button>
          </label>
          <div className="diary-layer-actions">
            <button
              onClick={() =>
                commit({
                  ...page,
                  pieces: [
                    ...page.pieces.filter((p) => p.id !== active.id),
                    active,
                  ],
                })
              }
            >
              <ArrowUp />맨 앞으로
            </button>
            <button
              onClick={() =>
                commit({
                  ...page,
                  pieces: [
                    active,
                    ...page.pieces.filter((p) => p.id !== active.id),
                  ],
                })
              }
            >
              <ArrowDown />맨 뒤로
            </button>
            <button
              onClick={() => {
                const copy = {
                  ...active,
                  id: uid(),
                  x: Math.min(PAPER_WIDTH - active.w, active.x + 20),
                  y: Math.min(page.height - active.h, active.y + 20),
                };
                commit({ ...page, pieces: [...page.pieces, copy] });
                setSelected(copy.id);
              }}
            >
              <Copy />
              복제
            </button>
            <button
              onClick={() => {
                commit({
                  ...page,
                  pieces: page.pieces.filter((p) => p.id !== active.id),
                });
                setSelected(null);
              }}
            >
              <Trash2 />
              삭제
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
