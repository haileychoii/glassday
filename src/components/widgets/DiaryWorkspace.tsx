/** Date-based scrapbook. Coordinates are in a 900px notebook, independent of
 * viewport size. Photos, editable stickers and ink share one ordered layer list.
 * Existing Journal/Memo records and the old canvas snapshot remain untouched. */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Brush,
  Check,
  Cloud,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Circle,
  Clock3,
  Copy,
  Eraser,
  Droplets,
  Eye,
  EyeOff,
  Grip,
  Highlighter,
  ImagePlus,
  Layers,
  Lock,
  Menu,
  Minus,
  MousePointer2,
  Music2,
  Palette,
  Pencil,
  PencilLine,
  PenTool,
  Plus,
  Redo2,
  Smile,
  SlidersHorizontal,
  Square,
  Star,
  Sun,
  Trash2,
  Type,
  Undo2,
  Unlock,
  WandSparkles,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { getStroke } from "perfect-freehand";
import "../../lib/diaryBrushEngine.js";
import { useDashboardData } from "../../context/DashboardDataContext";
import { DiaryImageEditor } from "./DiaryImageEditor";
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
  | "checklist"
  | "habit"
  | "video"
  | "schedule"
  | "dday"
  | "study"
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
  erasures?: { id: string; points: number[][]; radius: number }[];
  opacity?: number;
  cap?: "round" | "butt";
  pressureSensitive?: boolean;
  borderColor?: string;
  fillColor?: string | null;
  borderWidth?: number;
  seed?: number;
  locked?: boolean;
  favorite?: boolean;
  targetId?: string;
  layerId?: string;
};
type DiaryLayer = { id: string; name: string; visible: boolean; locked: boolean };
type ToolDock = "top" | "bottom" | "left" | "right";

/* 획마다 다른 붓 모양 시드 (이벤트 핸들러에서만 호출) */
const makeStrokeSeed = () => (Math.random() * 1e9) | 0;

const makeSmoothStrokePath = (points: number[][]) => {
  if (points.length < 3) return points.length ? `M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")} Z` : "";
  const midpoint = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = midpoint(points[points.length - 1], points[0]);
  return `M ${start[0]} ${start[1]} ${points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const end = midpoint(point, next);
    return `Q ${point[0]} ${point[1]} ${end[0]} ${end[1]}`;
  }).join(" ")} Z`;
};

// Matches the low latency midpoint/quadratic rendering used while drawing.
const makeSmoothCenterlinePath = (points: number[][]) => {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;
  const midpoint = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = midpoint(points[0], points[1]);
  const commands = [`M ${points[0][0]} ${points[0][1]}`, `Q ${points[0][0]} ${points[0][1]} ${start[0]} ${start[1]}`];
  for (let index = 2; index < points.length; index += 1) {
    const end = midpoint(points[index - 1], points[index]);
    commands.push(`Q ${points[index - 1][0]} ${points[index - 1][1]} ${end[0]} ${end[1]}`);
  }
  const last = points[points.length - 1];
  commands.push(`Q ${last[0]} ${last[1]} ${last[0]} ${last[1]}`);
  return commands.join(" ");
};

/* 형광펜(자유선) 전용 선 경로.
   - 쓰는 곳: 그리는 중 미리보기(paintLiveInkTo, Path2D 로 한 번에 다시 그림)와 저장된 획(SVG <path>) 둘 다.
     두 곳이 같은 경로를 써야 손을 뗄 때 모양이 바뀌지 않는다.
   - 끝 모양이 네모(cap = "butt")일 때 끝 방향은 마지막 아주 짧은 구간의 방향을 따른다.
     손가락 떨림으로 마지막 1~2px 이 옆으로 꺾이면 네모 끝이 비뚤어진 평행사변형이 됐다
     ("네모난 거 이상해" 피드백). 그래서 시작·끝에서 선 굵기 절반 안쪽에 있는 점은 빼고,
     끝 방향을 충분히 긴 구간으로 정한다.
   - makeSmoothCenterlinePath 는 마지막에 길이 0인 곡선(Q last last last)을 붙여 끝 방향이 불안정해서
     형광펜에는 쓰지 않고, 마지막은 직선(L)으로 끝낸다. */
const makeHighlighterPath = (points: number[][], strokeWidth: number) => {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]} L ${points[0][0] + 0.01} ${points[0][1]}`;
  const first = points[0];
  const last = points[points.length - 1];
  const settle = strokeWidth * 0.5;
  const inner = points.slice(1, -1).filter((point) =>
    Math.hypot(point[0] - first[0], point[1] - first[1]) > settle &&
    Math.hypot(point[0] - last[0], point[1] - last[1]) > settle);
  const kept = [first, ...inner, last];
  if (kept.length === 2) return `M ${first[0]} ${first[1]} L ${last[0]} ${last[1]}`;
  const commands = [`M ${first[0]} ${first[1]}`];
  for (let index = 1; index < kept.length - 1; index += 1) {
    const point = kept[index];
    const next = kept[index + 1];
    const end = index === kept.length - 2 ? next : [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
    commands.push(`Q ${point[0]} ${point[1]} ${end[0]} ${end[1]}`);
  }
  return commands.join(" ");
};

type Page = {
  pieces: Piece[];
  layers?: DiaryLayer[];
  paper: string;
  height: number;
  dark?: boolean;
  spacing?: number;
  lineOpacity?: number;
  paperColor?: string;
  widgetGap?: number;
  widgetRadius?: number;
};
type DiaryHabit = {
  id: string;
  name: string;
  startDate: string;
  dailyGoal: number;
  progressRule: "goal" | "once";
  color: string;
  logs: Record<string, number>;
};
type Book = Record<string, Page>;
type DiarySnapshot = { book: Book; habits: DiaryHabit[] };
const EMPTY: Book = {};
const EMPTY_HABITS: DiaryHabit[] = [];
const PAPER_WIDTH = 900;
const GRID_COLUMNS = 8;
const GRID_CELL = PAPER_WIDTH / GRID_COLUMNS;
const DEFAULT_LAYER_ID = "layer-1";
type BrushEngineStroke = {
  type: "cloud" | "fluffy" | "puffy" | "outline" | "pencil" | "crayon" | "watercolor" | "eraser";
  points: { x: number; y: number; p: number }[];
  size: number;
  borderWidth: number;
  borderColor: string;
  fillColor: string | null;
  color: string;
  usePressure: boolean;
  innerShade: boolean;
  seed: number;
  density: number;
};
type BrushEngineWindow = Window & {
  Brushes?: { renderStroke: (context: CanvasRenderingContext2D, stroke: BrushEngineStroke) => void };
};
const customBrushImageCache = new WeakMap<number[][], Map<string, string>>();
const customBrushType = (style: string): BrushEngineStroke["type"] | null => {
  if (style === "fluff" || style === "cloud") return "cloud";
  if (style === "fluffy" || style === "puffy" || style === "outline" || style === "3dbrush") return style === "3dbrush" ? "outline" : style;
  if (style === "pencil" || style === "crayon" || style === "watercolor") return style;
  return null;
};
const makeBrushEngineStroke = (piece: Piece): BrushEngineStroke | null => {
  const type = customBrushType(piece.style);
  if (!type) return null;
  const seed = piece.seed ?? Array.from(piece.id).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
  return {
    type,
    points: (piece.points ?? []).map(([x, y, p]) => ({ x, y, p: p ?? 0.5 })),
    size: piece.size,
    borderWidth: piece.borderWidth ?? (type === "cloud" ? 5 : type === "outline" ? 4.5 : 0),
    borderColor: piece.borderColor ?? (
      type === "cloud" ? "#f5a9c9"
        : type === "fluffy" ? "#141414"
          : type === "puffy" ? "#86d3f5"
            : type === "outline" ? "#1b1b1f"
              : piece.color
    ),
    fillColor: piece.fillColor === undefined ? (
      type === "outline" ? "#a987c4"
        : type === "cloud" || type === "fluffy" || type === "puffy" ? "#ffffff"
          : null
    ) : piece.fillColor,
    color: piece.color,
    usePressure: !!piece.pressureSensitive,
    innerShade: false,
    seed,
    density: type === "pencil" || type === "crayon" ? 0.95 : type === "watercolor" ? 0.6 : 0.8,
  };
};
const applyBrushOpacity = (context: CanvasRenderingContext2D, opacity: number) => {
  if (opacity >= 1) return;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "destination-in";
  context.globalAlpha = opacity;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  context.restore();
};
const drawBrushEngineStroke = (context: CanvasRenderingContext2D, piece: Piece) => {
  const stroke = makeBrushEngineStroke(piece);
  const renderer = (window as BrushEngineWindow).Brushes?.renderStroke;
  if (!stroke || !renderer || !stroke.points.length) return false;
  renderer(context, stroke);
  applyBrushOpacity(context, piece.opacity ?? 1);
  return true;
};
const brushEngineImage = (piece: Piece, renderScale: number) => {
  const points = piece.points ?? [];
  const type = customBrushType(piece.style);
  if (!type || !points.length || renderScale <= 0) return null;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
  const key = [type, piece.color, piece.size, piece.opacity ?? 1, !!piece.pressureSensitive, piece.borderColor, piece.fillColor, piece.borderWidth, piece.seed, renderScale, pixelRatio].join(":");
  let byStyle = customBrushImageCache.get(points);
  const cached = byStyle?.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(piece.w * renderScale * pixelRatio));
  canvas.height = Math.max(1, Math.ceil(piece.h * renderScale * pixelRatio));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const screenPiece = {
    ...piece,
    points: points.map(([x, y, pressure]) => [x * renderScale, y * renderScale, pressure]),
  };
  if (!drawBrushEngineStroke(context, screenPiece)) return null;
  const image = canvas.toDataURL("image/png");
  if (!byStyle) {
    byStyle = new Map();
    customBrushImageCache.set(points, byStyle);
  }
  byStyle.set(key, image);
  return image;
};
/* [Diary] 겹쳐 그린 몽글 브러시를 한 덩어리로 (구름·fluffy·puffy 그림자·outline)
   - 예전: 획마다 따로 PNG 를 만들어 겹쳤다 → 뒤 획의 테두리/그림자가 앞 획 위에 그대로 보여
     "따로 그린 두 줄"처럼 끊겨 보였다.
   - 지금: 같은 레이어에서 연달아 그린, 같은 브러시·같은 색(diaryBrushEngine.canMerge) 획들을
     엔진의 renderGroup 으로 한 번에 그린다 → 테두리·그림자를 먼저 모두 칠하고 속을 나중에 칠해
     겹친 곳의 선이 사라지고 하나의 모양으로 이어진다.
   - 묶음의 마지막 획(가장 위 z)에 합친 그림을 그리고, 나머지 획은 투명하게 남겨 지우개 클릭만 받는다. */
type BrushEngineGroupWindow = Window & {
  Brushes?: {
    renderGroup?: (context: CanvasRenderingContext2D, strokes: BrushEngineStroke[]) => void;
    canMerge?: (a: BrushEngineStroke, b: BrushEngineStroke) => boolean;
  };
};
const brushGroupImageCache = new Map<string, string>();
const canMergeBrushPieces = (a: Piece, b: Piece) => {
  if (a.kind !== "ink" || b.kind !== "ink" || a.targetId || b.targetId) return false;
  if (a.erasures?.length || b.erasures?.length) return false;
  if ((a.layerId ?? DEFAULT_LAYER_ID) !== (b.layerId ?? DEFAULT_LAYER_ID)) return false;
  if ((a.opacity ?? 1) !== (b.opacity ?? 1)) return false;
  const engine = (window as BrushEngineGroupWindow).Brushes;
  const sa = makeBrushEngineStroke(a);
  const sb = makeBrushEngineStroke(b);
  return !!(sa && sb && engine?.canMerge?.(sa, sb));
};
const brushEngineGroupImage = (pieces: Piece[], renderScale: number) => {
  const leader = pieces[pieces.length - 1];
  const renderGroup = (window as BrushEngineGroupWindow).Brushes?.renderGroup;
  if (!renderGroup || renderScale <= 0) return null;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
  const key = [
    pieces.map((piece) => `${piece.id}/${piece.points?.length ?? 0}/${piece.size}/${piece.color}/${piece.borderColor}/${piece.fillColor}`).join(","),
    renderScale, pixelRatio, leader.w, leader.h,
  ].join(":");
  const cached = brushGroupImageCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(leader.w * renderScale * pixelRatio));
  canvas.height = Math.max(1, Math.ceil(leader.h * renderScale * pixelRatio));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const strokes = pieces
    .map((piece) => makeBrushEngineStroke({
      ...piece,
      points: (piece.points ?? []).map(([x, y, pressure]) => [x * renderScale, y * renderScale, pressure]),
    }))
    .filter((stroke): stroke is BrushEngineStroke => !!stroke);
  renderGroup(context, strokes);
  applyBrushOpacity(context, leader.opacity ?? 1);
  const image = canvas.toDataURL("image/png");
  if (brushGroupImageCache.size > 60) brushGroupImageCache.clear();
  brushGroupImageCache.set(key, image);
  return image;
};
const makeDefaultLayer = (): DiaryLayer => ({
  id: DEFAULT_LAYER_ID,
  name: "Layer 1",
  visible: true,
  locked: false,
});
const blank = (): Page => ({ pieces: [], layers: [makeDefaultLayer()], paper: "plain", height: 900 });
const dailyPageKey = (date: string, index: number) =>
  index === 0 ? date : `${date}::${index + 1}`;
const dailyPageDates = (book: Book, date: string) =>
  Object.keys(book)
    .filter((key) => key === date || key.startsWith(`${date}::`))
    .sort((a, b) => {
      const index = (key: string) => Number(key.split("::")[1] ?? 1);
      return index(a) - index(b);
    });
const uid = () => crypto.randomUUID();
const labels: Record<Kind, string> = {
  checklist: "To-do / checklist",
  habit: "Habit",
  video: "YouTube",
  schedule: "Event",
  dday: "D-day",
  study: "10-min study",
  text: "Text",
  photo: "Photo",
  music: "Music",
  weather: "Weather",
  date: "Date",
  rating: "Rating",
  mood: "Mood",
  place: "Place",
  deco: "Decoration",
  clock: "Time",
  ink: "Drawing",
};
const defaultSwatches = [
  "#262626", "#ffffff", "#f5a9c9", "#ef7aa3", "#e8463a", "#f6a15b", "#f3d36b", "#e8dcc8",
  "#a0613f", "#6fb095", "#7bb6e8", "#5b9be0", "#4a3fc4", "#a987c4", "#a79db0",
];
const initialBrushSizes: Record<string, number> = {
  pen: 4,
  pencil: 10,
  highlighter: 20,
  straight: 20,
  crayon: 30,
  watercolor: 36,
  pastel: 20,
  fluff: 40,
  fluffy: 40,
  puffy: 24,
  outline: 22,
  "3dbrush": 22,
};
/* 붓마다 처음 색. 전부 위 색 칩 줄(defaultSwatches)에 있는 색만 쓴다.
   색 칩 줄은 모든 붓이 같이 쓰고, 칩 강조는 "지금 붓 색과 같은 칩"이라
   기본 색이 칩 줄에 없으면 아무 칩도 강조되지 않았다(펜 기본 #27292f 등).
   예전 기본값을 이미 저장한 기기는 아래 migrateDiaryBrushColorsToSwatches 가 한 번 바꿔 준다. */
const initialBrushColors: Record<string, string> = {
  pen: "#262626",
  pencil: "#262626",
  highlighter: "#262626",
  straight: "#262626",
  crayon: "#ef7aa3",
  watercolor: "#e8463a",
  pastel: "#ef7aa3",
  fluff: "#f5a9c9",
  fluffy: "#262626",
  puffy: "#7bb6e8",
  outline: "#262626",
  "3dbrush": "#262626",
};
type CustomBrushConfig = { borderColor: string; fillColor: string; fillTransparent: boolean; borderWidth: number };
type CustomBrushStyle = "fluff" | "fluffy" | "puffy" | "outline";
const initialCustomBrushSettings: Record<CustomBrushStyle, CustomBrushConfig> = {
  fluff: { borderColor: "#f5a9c9", fillColor: "#ffffff", fillTransparent: false, borderWidth: 5 },
  fluffy: { borderColor: "#262626", fillColor: "#ffffff", fillTransparent: false, borderWidth: 0 },
  puffy: { borderColor: "#7bb6e8", fillColor: "#ffffff", fillTransparent: false, borderWidth: 0 },
  outline: { borderColor: "#262626", fillColor: "#a987c4", fillTransparent: false, borderWidth: 4.5 },
};
/* 예전 기본 붓 색 → 색 칩 줄에 있는 가장 가까운 색 (한 번만 실행)
   - 대상: 사용자가 직접 고른 적 없이 "예전 기본값 그대로" 저장된 값만. 직접 고른 색은 건드리지 않는다.
   - 저장 위치: glassday.diary.brush.color.v1(지금 색), .colors.v1(붓별 색), .custom.v1(특수 붓 테두리색)
   - 끝나면 glassday.diary.brush.swatch-migrated.v1 을 남겨 다시 돌지 않는다.
   - 컴포넌트가 저장값을 읽기 전에 돌도록 모듈을 불러올 때 실행한다. */
const LEGACY_BRUSH_COLOR_MAP: Record<string, string> = {
  "#27292f": "#262626",
  "#141414": "#262626",
  "#1b1b1f": "#262626",
  "#86d3f5": "#7bb6e8",
};
const migrateDiaryBrushColorsToSwatches = () => {
  if (typeof window === "undefined") return;
  const doneKey = "glassday.diary.brush.swatch-migrated.v1";
  try {
    const storage = window.localStorage;
    if (storage.getItem(doneKey)) return;
    const mapColor = (value: unknown) =>
      typeof value === "string" ? LEGACY_BRUSH_COLOR_MAP[value.toLowerCase()] ?? value : value;
    const current = storage.getItem("glassday.diary.brush.color.v1");
    if (current) storage.setItem("glassday.diary.brush.color.v1", JSON.stringify(mapColor(JSON.parse(current))));
    const perBrush = storage.getItem("glassday.diary.brush.colors.v1");
    if (perBrush) {
      const parsed = JSON.parse(perBrush) as Record<string, string>;
      storage.setItem(
        "glassday.diary.brush.colors.v1",
        JSON.stringify(Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, mapColor(value)]))),
      );
    }
    const custom = storage.getItem("glassday.diary.brush.custom.v1");
    if (custom) {
      const parsed = JSON.parse(custom) as Record<string, CustomBrushConfig>;
      storage.setItem(
        "glassday.diary.brush.custom.v1",
        JSON.stringify(Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, { ...value, borderColor: mapColor(value?.borderColor) }]))),
      );
    }
    storage.setItem(doneKey, "1");
  } catch {
    // 저장값이 깨져 있으면 바꾸지 않고 넘어간다(그 값은 useLocalStorage 가 기본값으로 대신 읽는다).
  }
};
migrateDiaryBrushColorsToSwatches();

const hexToHsv = (hex: string) => {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? delta / max : 0, v: max };
};
const hsvToHex = (h: number, s: number, v: number) => {
  const c = v * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, "0")).join("")}`;
};
const stickerKinds: Kind[] = [
  "text",
  "photo",
  "checklist",
  "habit",
  "video",
  "schedule",
  "dday",
  "study",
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
  checklist: {
    text: "",
    detail: "",
    w: 290,
    h: 260,
  },
  habit: { text: "", detail: "", w: 220, h: 180 },
  video: { text: "", w: 290, h: 230 },
  schedule: { text: "", w: 290, h: 240 },
  dday: { text: "", detail: "", w: 220, h: 180 },
  study: { text: "", detail: "", w: 290, h: 240 },
  text: {
    text: "",
    detail: "",
    w: 290,
    h: 160,
    background: "transparent",
    size: 25,
    style: "handwriting",
  },
  photo: { text: "", w: 320, h: 360, style: "rounded" },
  music: {
    text: "",
    detail: "",
    w: 310,
    h: 110,
    style: "light",
  },
  weather: {
    text: "",
    detail: "",
    w: 165,
    h: 190,
    style: "light",
  },
  clock: {
    text: new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    detail: "",
    w: 240,
    h: 135,
    style: "light",
  },
  date: { text: "", detail: "", w: 145, h: 165, style: "light" },
  rating: { text: "", rating: 0, w: 265, h: 110 },
  mood: { text: "", detail: "", w: 170, h: 190 },
  place: {
    text: "",
    detail: "",
    w: 230,
    h: 210,
  },
  deco: {
    text: "",
    w: 110,
    h: 110,
    background: "transparent",
    color: "#bf9dc9",
    size: 84,
  },
};
const layoutWidgetKinds: Kind[] = [
  "music", "weather", "date", "clock", "rating", "mood", "place",
  "checklist", "habit", "video", "schedule", "dday", "study",
];
function findWidgetPosition(
  pieces: Piece[],
  width: number,
  height: number,
  pageHeight: number,
  gap: number,
) {
  const cell = GRID_CELL;
  const inset = gap / 2;
  const items = pieces.filter((piece) => piece.kind !== "ink");
  const positions = (limit: number, size: number) =>
    Array.from({ length: Math.ceil(limit / cell) }, (_, index) => index * cell + inset)
      .filter((value) => value + size <= limit - inset);
  const ys = positions(
    pageHeight,
    height,
  );
  const xs = positions(
    PAPER_WIDTH,
    width,
  );
  for (const y of ys) {
    for (const x of xs) {
      const fits = items.every(
        (piece) =>
          x + width + gap <= piece.x ||
          piece.x + piece.w + gap <= x ||
          y + height + gap <= piece.y ||
          piece.y + piece.h + gap <= y,
      );
      if (fits) return { x, y };
    }
  }
  const bottom = items.reduce(
    (max, piece) => Math.max(max, piece.y + piece.h),
    0,
  );
  return { x: inset, y: Math.max(inset, Math.ceil((bottom + inset) / cell) * cell + inset) };
}
function createPiece(
  kind: Kind,
  count: number,
  existing: Piece[] = [],
  pageHeight = 900,
  widgetGap = 8,
): Piece {
  const piece: Piece = {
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
          text: new Date().toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        }
      : {}),
  };
  if (layoutWidgetKinds.includes(kind)) {
    const cell = GRID_CELL;
    const spanSize = (size: number) =>
      Math.max(cell - widgetGap, Math.round((size + widgetGap) / GRID_CELL) * GRID_CELL - widgetGap);
    piece.w = Math.min(PAPER_WIDTH - widgetGap, spanSize(piece.w));
    piece.h = Math.max(GRID_CELL - widgetGap, spanSize(piece.h));
    Object.assign(
      piece,
      findWidgetPosition(
        existing,
        piece.w,
        piece.h,
        pageHeight,
        widgetGap,
      ),
    );
  }
  return piece;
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

/* [Diary] 저장 공간 줄이기 (브라우저 저장소 약 5MB 를 앱 전체가 같이 쓴다)
   1) 좌표 반올림: 획 점은 종이 좌표(가로 900)라 소수 첫째 자리면 화면에서 차이가 없다.
      필압은 소수 둘째 자리. 예전엔 15자리 소수로 저장돼 획 데이터가 거의 두 배였다.
   2) 완전히 지워진 획 삭제: 지우개는 원래 획 위에 "가리는 경로"를 얹는 방식이라
      다 지운 획도 점 + 지운 경로가 그대로 남아 오히려 커졌다.
      획의 모든 점이 지운 경로 안쪽(지우개 반지름 - 획 굵기 절반 이내)에 있으면 화면에 남는 게 없으므로 뺀다.
   - 되돌리기 기록은 메모리에만 있고 저장되지 않으므로 여기서 다루지 않는다. */
const roundTo = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
const compactPoints = (points: number[][]) =>
  points.map((point) => point.map((value, index) => (typeof value === "number" ? roundTo(value, index < 2 ? 1 : 2) : value)));
const pointToSegmentDistance = (point: number[], start: number[], end: number[]) => {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lengthSquared)) : 0;
  return Math.hypot(point[0] - (start[0] + t * dx), point[1] - (start[1] + t * dy));
};
const isFullyErased = (piece: Piece) => {
  const points = piece.points ?? [];
  if (piece.kind !== "ink" || !points.length || !piece.erasures?.length) return false;
  /* 구름·puffy 처럼 굵게 퍼지는 브러시는 실제 폭이 size 보다 넓어서 넉넉하게 본다 */
  const halfWidth = piece.size * (customBrushType(piece.style) ? 1.1 : 0.6);
  return points.every((point) => piece.erasures!.some((erasure) => {
    const reach = erasure.radius - halfWidth;
    if (reach <= 0 || !erasure.points?.length) return false;
    if (erasure.points.length === 1) return Math.hypot(point[0] - erasure.points[0][0], point[1] - erasure.points[0][1]) <= reach;
    for (let index = 1; index < erasure.points.length; index += 1) {
      if (pointToSegmentDistance(point, erasure.points[index - 1], erasure.points[index]) <= reach) return true;
    }
    return false;
  }));
};
const compactBook = (book: Book): Book => {
  let changedBook = false;
  const next: Book = {};
  Object.entries(book).forEach(([key, page]) => {
    if (!page?.pieces) { next[key] = page; return; }
    let changedPage = false;
    const pieces = page.pieces.flatMap((piece) => {
      if (piece.kind !== "ink") return [piece];
      if (isFullyErased(piece)) { changedPage = true; return []; }
      const points = piece.points ? compactPoints(piece.points) : piece.points;
      const erasures = piece.erasures?.map((erasure) => ({ ...erasure, points: compactPoints(erasure.points ?? []) }));
      const same = JSON.stringify(points) === JSON.stringify(piece.points) && JSON.stringify(erasures) === JSON.stringify(piece.erasures);
      if (same) return [piece];
      changedPage = true;
      return [{ ...piece, points, erasures }];
    });
    if (changedPage) { changedBook = true; next[key] = { ...page, pieces }; }
    else next[key] = page;
  });
  return changedBook ? next : book;
};
export const DiaryWorkspace = () => {
  const { calendarEvents } = useDashboardData();
  const [fallback] = useState(initialBook);
  const { value: book, setValue: setBookRaw } = useLocalStorage<Book>(
    "glassday.diary.pages.v2",
    fallback,
  );
  /* 모든 저장 전에 compactBook 으로 줄인다 (위 설명). 처음 열 때 한 번도 정리해서 기존 기록도 줄인다. */
  const setBook = useCallback<Dispatch<SetStateAction<Book>>>(
    (value) => setBookRaw((previous) => compactBook(typeof value === "function" ? (value as (prev: Book) => Book)(previous) : value)),
    [setBookRaw],
  );
  useEffect(() => {
    setBook((previous) => previous);
  }, [setBook]);
  const [date, setDate] = useState(todayString);
  const [dailyPageIndex, setDailyPageIndex] = useState(0);
  const [dailyPageFlow, setDailyPageFlow] = useState<"horizontal" | "vertical">("horizontal");
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [moveToDate, setMoveToDate] = useState(todayString);
  const [month, setMonth] = useState(() => todayString().slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [multiSelected, setMultiSelected] = useState<string[]>([]);
  const [tool, setTool] = useState<"select" | "pen" | "eraser">("select");
  const [toolPopover, setToolPopover] = useState<"pen" | "highlighter" | "brush" | "effects" | "eraser" | "page" | null>(null);
  const [handwritingTarget, setHandwritingTarget] = useState<string | null>(null);
  const [arrangeMode, setArrangeMode] = useState(false);
  const [tray, setTray] = useState(false);
  const { value: color, setValue: setColor } = useLocalStorage("glassday.diary.brush.color.v1", "#262626");
  const { value: brushColors, setValue: setBrushColors } = useLocalStorage<Record<string, string>>(
    "glassday.diary.brush.colors.v1",
    initialBrushColors,
  );
  const [paletteFallback] = useState<string[]>(() => {
    try {
      if (typeof window === "undefined") return defaultSwatches;
      const saved = JSON.parse(
        localStorage.getItem("glassday.diary.brush.palette.v1") ||
        localStorage.getItem("glassday.diary.quick-colors.v1") ||
        "null",
      );
      return Array.isArray(saved) && saved.length === defaultSwatches.length && saved.every((value) => /^#[\da-f]{6}$/i.test(value))
        ? saved
        : defaultSwatches;
    } catch {
      return defaultSwatches;
    }
  });
  const { value: swatches, setValue: setSwatches } = useLocalStorage<string[]>(
    "glassday.diary.brush.palette.v1",
    paletteFallback,
  );
  const { value: selectedSwatchIndex, setValue: setSelectedSwatchIndex } = useLocalStorage(
    "glassday.diary.brush.palette-index.v1",
    0,
  );
  const [pickerTarget, setPickerTarget] = useState<"current" | "border" | "fill" | number | null>(null);
  const [pickerBrushStyle, setPickerBrushStyle] = useState<CustomBrushStyle>("fluff");
  const [colorDraft, setColorDraft] = useState(color);
  const [colorBeforeEdit, setColorBeforeEdit] = useState(color);
  /* 붓 크기 = 크기 동그라미 3개(작게·중간·크게) 중 고른 칸의 값.
     - 동그라미를 누른 상태에서 크기 막대를 움직이면 그 동그라미 값 자체가 바뀌고 저장된다
       (예: 가운데 칸을 70px 로 바꾸면 다시 바꾸기 전까지 가운데 칸 = 70px).
     - 펜·연필·형광펜·크레용·특수 붓 어느 것으로 바꿔도 같은 3칸·같은 선택을 쓴다.
       예전엔 붓 종류마다 크기를 따로 저장(glassday.diary.brush.sizes.v1)해서 붓을 바꾸면 크기가 튀었다
       ("붓 크기는 안 바뀌는 거지" 피드백). 그 키는 이제 읽지 않는다.
     - 저장: glassday.diary.brush.size-presets.v1(3칸 값), .size-preset-index.v1(고른 칸).
     - 동그라미 그림 크기는 아래 sizePresetDot 으로 값에 비례해 커진다. */
  const { value: sizePresets, setValue: setSizePresets } = useLocalStorage<number[]>(
    "glassday.diary.brush.size-presets.v1",
    [4, 16, 48],
  );
  const { value: sizePresetIndex, setValue: setSizePresetIndex } = useLocalStorage<number>(
    "glassday.diary.brush.size-preset-index.v1",
    0,
  );
  const brush = sizePresets[sizePresetIndex] ?? sizePresets[0] ?? initialBrushSizes.pen;
  /* 지우개 크기는 붓 크기와 따로 저장한다. 같이 쓰면 지우개 크기를 바꿀 때 붓 동그라미 값까지 바뀐다.
     단위는 종이 좌표(종이 폭 900). 휴대폰에서 종이가 약 370px 로 보여서 60 ≈ 화면 25px.
     예전 기본값 24(화면 약 10px)는 지우개 결과를 미리보기와 같은 폭으로 맞춘 뒤 너무 가늘어서
     v2 키로 기본값을 60 으로 다시 시작한다. */
  const { value: eraserSize, setValue: setEraserSize } = useLocalStorage<number>(
    "glassday.diary.eraser.size.v2",
    60,
  );
  const { value: brushSettings, setValue: setBrushSettings } = useLocalStorage(
    "glassday.diary.brush.custom.v1",
    initialCustomBrushSettings,
  );
  const [history, setHistory] = useState<DiarySnapshot[]>([]);
  const [future, setFuture] = useState<DiarySnapshot[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const paperRef = useRef<HTMLDivElement>(null);
  const [paperWidth, setPaperWidth] = useState(0);
  const liveInkRef = useRef<HTMLCanvasElement>(null);
  const liveInkPoint = useRef<[number, number] | null>(null);
  const liveInkRawPoint = useRef<[number, number] | null>(null);
  /* 형광펜 미리보기용 점 목록(종이 절대 좌표). 형광펜은 반투명이라 구간마다 따로 칠하면
     구간 끝이 겹친 곳마다 색이 진해져 얼룩·네모 자국이 생겼다. 그래서 점을 모아 두고
     움직일 때마다 캔버스를 지우고 획 전체를 한 번에 다시 칠한다 (paintLiveInkTo). */
  const liveHighlightPoints = useRef<number[][]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [zoomLocked, setZoomLocked] = useState(false);
  const zoomIsLocked = zoomLocked || tool !== "select";
  const [view, setView] = useState<"day" | "week" | "month">("day");
  const [calendarOpen, setCalendarOpen] = useState(true);
  const { value: toolDock, setValue: setToolDock } = useLocalStorage<ToolDock>(
    "glassday.diary.tool-dock.v1",
    "bottom",
  );
  const [toolMounts, setToolMounts] = useState<Record<ToolDock, HTMLDivElement | null>>({
    top: null,
    bottom: null,
    left: null,
    right: null,
  });
  const [toolSidePosition, setToolSidePosition] = useState<{ left: number; top: number } | null>(null);
  const studioRef = useRef<HTMLDivElement>(null);
  const toolDragPointer = useRef<{ pointerId: number; startX: number; startY: number; moved: boolean } | null>(null);
  const { value: brushType, setValue: setBrushType } = useLocalStorage("glassday.diary.brush.type.v1", "pen");
  useEffect(() => {
    const storedColor = brushColors[brushType];
    if (storedColor && storedColor !== color) setColor(storedColor);
  }, [brushType, brushColors, color, setColor]);
  const { value: pressure, setValue: setPressure } = useLocalStorage("glassday.diary.brush.pressure.v1", true);
  const { value: opacity, setValue: setOpacity } = useLocalStorage("glassday.diary.brush.opacity.v1", 1);
  const { value: highlighterOpacity, setValue: setHighlighterOpacity } = useLocalStorage("glassday.diary.brush.highlighter-opacity.v1", 0.35);
  const { value: cap, setValue: setCap } = useLocalStorage<"round" | "butt">("glassday.diary.brush.cap.v1", "round");
  const chooseBrushType = (type: string) => {
    setBrushType(type);
    setColor(brushColors[type] ?? color);
  };
  /* 크기 막대: 지금 고른 동그라미 칸의 값을 바꾼다 (모든 붓 공통). */
  const changeBrushSize = (size: number) => {
    setSizePresets((current) => current.map((value, index) => index === sizePresetIndex ? size : value));
  };
  const updateCustomBrushSettings = (style: CustomBrushStyle, patch: Partial<CustomBrushConfig>) => {
    setBrushSettings((current) => ({ ...current, [style]: { ...current[style], ...patch } }));
  };
  const setActiveBrushColor = (nextColor: string) => {
    setColor(nextColor);
    setBrushColors((current) => ({ ...current, [brushType]: nextColor }));
    if (["fluff", "fluffy", "outline"].includes(brushType)) {
      updateCustomBrushSettings(brushType as CustomBrushStyle, { borderColor: nextColor });
    }
  };
  const activeCustomBrushStyle: CustomBrushStyle = brushType === "outline" || brushType === "fluffy" || brushType === "puffy" ? brushType : "fluff";
  const activeCustomBrushSettings = brushSettings[activeCustomBrushStyle];
  const openBrushColorPicker = (target: "border" | "fill") => {
    const settings = brushSettings[activeCustomBrushStyle];
    const selectedColor = target === "border" ? settings.borderColor : settings.fillColor;
    setPickerBrushStyle(activeCustomBrushStyle);
    setColorBeforeEdit(selectedColor);
    setColorDraft(selectedColor);
    setPickerTarget(target);
  };
  const { value: eraserMode, setValue: setEraserMode } = useLocalStorage("glassday.diary.brush.eraser-mode.v1", "area");
  const { value: stickers, setValue: setStickers } = useLocalStorage<Piece[]>(
    "glassday.diary.stickers.v1",
    [],
  );
  const { value: habitRecords, setValue: setHabitRecords } =
    useLocalStorage<DiaryHabit[]>("glassday.diary.habits.v1", EMPTY_HABITS);
  const [stickerShelf, setStickerShelf] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [activeLayerId, setActiveLayerId] = useState(DEFAULT_LAYER_ID);
  const [cropOpen, setCropOpen] = useState(false);
  const storageError = (() => {
    try {
      return Object.keys(book).length &&
        localStorage.getItem("glassday.diary.pages.v2") !== JSON.stringify(book)
        ? "Not enough storage to save this change. Remove some photos or free up browser storage."
        : "";
    } catch {
      return "Storage is unavailable, so your changes weren't saved.";
    }
  })();
  const gesture = useRef<{
    mode: "move" | "resize" | "draw";
    startX: number;
    startY: number;
    original: Piece;
    before: Page;
    moving: Piece[];
    toggleOnClick: boolean;
  } | null>(null);
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);
  const multiTouchActive = useRef(false);
  const areaEraseSession = useRef<{ id: string; before: Page; current: Page; points: number[][]; last: number[]; didErase: boolean; touched: Set<string>; previewColor: string } | null>(null);
  /* 획 점 배열 → 사각 범위 [minX, minY, maxX, maxY] 캐시 (영역 지우개 빠른 건너뛰기용, updateAreaErase).
     점 배열이 바뀌면 새 배열이라 자동으로 다시 계산되고, 안 쓰는 배열은 WeakMap 이라 저절로 사라진다. */
  const strokeBounds = useRef(new WeakMap<number[][], number[]>());
  const piecePress = useRef<{
    timer: number;
    pointerId: number;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    piece: Piece;
    before: Page;
  } | null>(null);
  const [draftPage, setDraftPage] = useState<Page | null>(null);
  const dateObject = new Date(`${date}T12:00:00`);
  const weekDates = Array.from({ length: 7 }, (_, index) =>
    addDaysToDateString(date, index - ((dateObject.getDay() + 6) % 7)),
  );
  const monthDate = new Date(`${month}-01T12:00:00`);
  const days = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth() + 1,
    0,
  ).getDate();
  const currentPageKey =
    view === "day"
      ? dailyPageKey(date, dailyPageIndex)
      : view === "week"
        ? `week:${weekDates[0]}`
        : `month:${month}`;
  const page = draftPage ?? book[currentPageKey] ?? blank();
  /* 종이 폭 측정: 첫 화면을 그리기 전에 재도록 layout effect (렌더 중에 ref 를 읽지 않기 위해) */
  useLayoutEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    const measure = () => setPaperWidth(paper.getBoundingClientRect().width);
    const observer = new ResizeObserver(measure);
    observer.observe(paper);
    measure();
    return () => observer.disconnect();
  }, [currentPageKey, zoom, page.height]);
  const pageLayers = page.layers?.length ? page.layers : [makeDefaultLayer()];
  const activeLayer = pageLayers.find((layer) => layer.id === activeLayerId) ?? pageLayers[pageLayers.length - 1];
  const habitById = new Map(habitRecords.map((habit) => [habit.id, habit]));
  const habitPiecesById = new Map<string, { piece: Piece; firstDate: string }>();
  Object.entries({ ...book, [currentPageKey]: page })
    .filter(([key]) => /^\d{4}-\d{2}-\d{2}/.test(key))
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([day, entry]) => {
      entry.pieces
        .filter((piece) => piece.kind === "habit")
        .forEach((piece) => {
          if (!habitPiecesById.has(piece.id))
            habitPiecesById.set(piece.id, { piece, firstDate: day.slice(0, 10) });
        });
    });
  const diaryHabits = [
    ...habitRecords,
    ...[...habitPiecesById.entries()]
      .filter(([id]) => !habitById.has(id))
      .map(([id, { piece, firstDate }]) => ({
        id,
        name: piece.text,
        startDate: firstDate,
        dailyGoal: 1,
        progressRule: "goal" as const,
        color: "#e8759b",
        logs: Object.fromEntries(
          piece.detail
            .split(",")
            .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
            .map((day) => [day, 1]),
        ),
      })),
  ];
  const active = page.pieces.find((p) => p.id === selected);
  const activeHabit =
    active?.kind === "habit"
      ? diaryHabits.find((habit) => habit.id === active.id)
      : undefined;
  const makeSnapshot = (
    snapshotBook: Book = book,
    snapshotPage: Page = page,
    snapshotHabits: DiaryHabit[] = habitRecords,
  ): DiarySnapshot => ({
    book: { ...snapshotBook, [currentPageKey]: snapshotPage },
    habits: snapshotHabits,
  });
  const patchHabitRecord = (
    id: string,
    patch: Partial<DiaryHabit>,
    remember = true,
  ) => {
    const base = diaryHabits.find((habit) => habit.id === id);
    if (!base) return;
    if (remember) {
      setHistory((items) => [...items.slice(-29), makeSnapshot()]);
      setFuture([]);
    }
    setHabitRecords((records) => {
      const exists = records.some((habit) => habit.id === id);
      return exists
        ? records.map((habit) =>
            habit.id === id ? { ...habit, ...patch } : habit,
          )
        : [...records, { ...base, ...patch }];
    });
  };
  const toggleHabitDate = (id: string, day: string) => {
    const habit = diaryHabits.find((item) => item.id === id);
    if (!habit || day < habit.startDate) return;
    const currentCount = habit.logs[day] ?? 0;
    const nextCount =
      habit.progressRule === "once"
        ? currentCount > 0
          ? 0
          : 1
        : currentCount >= habit.dailyGoal
          ? 0
          : currentCount + 1;
    patchHabitRecord(id, {
      logs: { ...habit.logs, [day]: nextCount },
    });
  };
  const commit = (next: Page, remember = true) => {
    const previousIds = new Set(page.pieces.map((piece) => piece.id));
    const layers = next.layers?.length ? next.layers : pageLayers;
    const layerIds = new Set(layers.map((layer) => layer.id));
    const normalizedPage: Page = {
      ...next,
      layers,
      pieces: next.pieces.map((piece) => ({
        ...piece,
        layerId:
          (piece.layerId && layerIds.has(piece.layerId) ? piece.layerId : undefined) ??
          (previousIds.has(piece.id)
            ? layerIds.has(DEFAULT_LAYER_ID)
              ? DEFAULT_LAYER_ID
              : layers[0].id
            : activeLayer.id),
      })),
    };
    // Pointer movement stays in memory; persist once when the gesture ends.
    if (!remember) {
      setDraftPage(normalizedPage);
      return;
    }
    setDraftPage(null);
    if (remember) {
      setHistory((h) => [...h.slice(-29), makeSnapshot()]);
      setFuture([]);
    }
    setBook((current) => ({ ...current, [currentPageKey]: normalizedPage }));
  };
  const addDiaryLayer = () => {
    const layer = {
      id: uid(),
      name: `Layer ${pageLayers.length + 1}`,
      visible: true,
      locked: false,
    };
    commit({ ...page, layers: [...pageLayers, layer] });
    setActiveLayerId(layer.id);
  };
  const updateDiaryLayer = (id: string, patch: Partial<DiaryLayer>) => {
    commit({
      ...page,
      layers: pageLayers.map((layer) =>
        layer.id === id ? { ...layer, ...patch } : layer,
      ),
    });
  };
  const moveDiaryLayer = (id: string, offset: -1 | 1) => {
    const from = pageLayers.findIndex((layer) => layer.id === id);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= pageLayers.length) return;
    const reordered = [...pageLayers];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    commit({ ...page, layers: reordered });
  };
  const deleteDiaryLayer = (id: string) => {
    if (pageLayers.length <= 1) return;
    const index = pageLayers.findIndex((layer) => layer.id === id);
    const destination = pageLayers[index > 0 ? index - 1 : 1];
    commit({
      ...page,
      layers: pageLayers.filter((layer) => layer.id !== id),
      pieces: page.pieces.map((piece) =>
        (piece.layerId ?? DEFAULT_LAYER_ID) === id
          ? { ...piece, layerId: destination.id }
          : piece,
      ),
    });
    if (activeLayerId === id) setActiveLayerId(destination.id);
  };
  const update = (patch: Partial<Piece>, remember = true) => {
    if (active) {
      commit(
        {
          ...page,
          pieces: page.pieces.map((p) =>
            p.id === active.id ? { ...p, ...patch } : p,
          ),
        },
        remember,
      );
      if (active.kind === "habit" && patch.text !== undefined)
        patchHabitRecord(active.id, { name: patch.text }, false);
    }
  };
  const removePiece = (id: string) => {
    commit({
      ...page,
      pieces: page.pieces.filter(
        (piece) => piece.id !== id && piece.targetId !== id,
      ),
    });
    if (handwritingTarget === id) setHandwritingTarget(null);
  };
  const chooseDate = (next: string) => {
    if (!next) return;
    setDraftPage(null);
    gesture.current = null;
    setDate(next);
    setDailyPageIndex(0);
    setMoveToDate(next);
    setMonth(next.slice(0, 7));
    setSelected(null);
    setMultiSelected([]);
    setTool("select");
    setHandwritingTarget(null);
    setArrangeMode(false);
  };
  const addDailyPage = () => {
    if (view !== "day") return;
    const nextIndex = Math.max(1, dailyPageDates(book, date).length);
    const nextKey = dailyPageKey(date, nextIndex);
    setHistory((items) => [...items.slice(-29), makeSnapshot()]);
    setFuture([]);
    setBook((current) => ({
      ...current,
      [dailyPageKey(date, 0)]: current[dailyPageKey(date, 0)] ?? page,
      [nextKey]: {
        ...blank(),
        paper: page.paper,
        dark: page.dark,
        paperColor: page.paperColor,
        widgetGap: page.widgetGap,
        widgetRadius: page.widgetRadius,
      },
    }));
    setDailyPageIndex(nextIndex);
    setSelected(null);
    setOverviewOpen(false);
  };
  const add = (kind: Kind, src?: string) => {
    if (kind === "study" && view !== "day") return;
    const piece = {
      ...createPiece(
        kind,
        page.pieces.length,
        page.pieces,
        page.height,
        page.widgetGap ?? 8,
      ),
      ...(src ? { src } : {}),
      layerId: activeLayer.id,
    };
    commit({
      ...page,
      pieces: [...page.pieces, piece],
      height: Math.max(page.height, piece.y + piece.h + 8),
    });
    if (kind === "habit")
      setHabitRecords((records) =>
        records.some((habit) => habit.id === piece.id)
          ? records
          : [
              ...records,
              {
                id: piece.id,
                name: piece.text,
                startDate: date,
                dailyGoal: 1,
                progressRule: "goal",
                color: "#e8759b",
                logs: {},
              },
            ],
      );
    setSelected(piece.id);
    setTool("select");
    setArrangeMode(false);
    setMultiSelected([]);
    setTray(false);
  };
  const undo = () => {
    if (!history.length) return;
    setFuture((f) => [...f, makeSnapshot()]);
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBook(prev.book);
    setHabitRecords(prev.habits);
    setSelected(null);
  };
  const redo = () => {
    if (!future.length) return;
    setHistory((h) => [...h, makeSnapshot()]);
    const next = future[future.length - 1];
    setFuture((f) => f.slice(0, -1));
    setBook(next.book);
    setHabitRecords(next.habits);
    setSelected(null);
  };
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,[contenteditable=true]"))
      )
        return;
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if (event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(
    () => () => {
      if (piecePress.current) window.clearTimeout(piecePress.current.timer);
    },
    [],
  );
  useEffect(() => {
    const currentPalette = localStorage.getItem("glassday.diary.brush.palette.v1");
    const legacyPalette = localStorage.getItem("glassday.diary.quick-colors.v1");
    if (currentPalette === null && legacyPalette !== null) setSwatches(paletteFallback);
  }, [paletteFallback, setSwatches]);
  const point = (event: ReactPointerEvent) => {
    const bounds = paperRef.current!.getBoundingClientRect();
    const scale = Math.min(1, PAPER_WIDTH / page.height);
    const offsetX = (PAPER_WIDTH - PAPER_WIDTH * scale) / 2;
    return {
      x: (((event.clientX - bounds.left) * PAPER_WIDTH) / bounds.width - offsetX) / scale,
      y: ((event.clientY - bounds.top) * page.height) / bounds.height,
    };
  };
  /* 미리보기 캔버스 전체 지우기.
     캔버스에는 종이 좌표 → 화면 픽셀 변환(setTransform, 보통 1보다 작은 배율)이 걸려 있어서
     clearRect(0, 0, canvas.width, canvas.height) 를 그대로 부르면 왼쪽 위 일부만 지워졌다.
     그래서 종이 오른쪽·아래쪽에서 끝난 획은 손을 뗀 뒤에도 미리보기 조각이 남아
     저장된 획 위에 진한 자국(형광펜 끝의 짙은 쐐기)으로 겹쳐 보였다.
     변환을 잠시 기본값으로 돌려 캔버스 픽셀 전체를 지운다. */
  const clearLiveInk = () => {
    const canvas = liveInkRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
  };
  const paintLiveInkTo = (piece: Piece, x: number, y: number, force: number) => {
    if (customBrushType(piece.style)) return;
    const canvas = liveInkRef.current;
    const previous = liveInkPoint.current;
    if (!canvas || !previous) return;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;
    context.strokeStyle = piece.color;
    context.fillStyle = piece.color;
    context.globalAlpha = piece.opacity ?? 1;
    context.lineCap = piece.cap ?? "round";
    context.lineJoin = "round";
    const widthFactor = piece.style === "pastel" ? 1.08
      : ["highlighter", "straight"].includes(piece.style) ? 2.25
      : piece.style === "fluff" ? 1.8
      : piece.style === "3dbrush" ? 2.15
      : 1;
    context.lineWidth = piece.size * widthFactor;
    if (piece.style === "fluff") {
      context.shadowColor = piece.color;
      context.shadowBlur = Math.max(1, piece.size * 0.22);
    }
    if (piece.pressureSensitive && ["pen", "pencil"].includes(piece.style)) {
      context.lineWidth *= 0.35 + force * 0.65;
    }
    const control = liveInkRawPoint.current ?? previous;
    const midX = (control[0] + x) / 2;
    const midY = (control[1] + y) / 2;
    if (piece.style === "straight" || piece.style === "highlighter") {
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.restore();
    }
    if (piece.style === "highlighter") {
      /* 자유 형광펜: 획 전체를 한 경로로 한 번에 칠한다 (저장 후 SVG 와 같은 makeHighlighterPath). */
      liveHighlightPoints.current.push([x, y]);
      context.stroke(new Path2D(makeHighlighterPath(liveHighlightPoints.current, context.lineWidth)));
      context.globalAlpha = 1;
      liveInkPoint.current = [x, y];
      liveInkRawPoint.current = [x, y];
      return;
    }
    context.beginPath();
    context.moveTo(previous[0], previous[1]);
    if (piece.style === "straight") context.lineTo(x, y);
    else context.quadraticCurveTo(control[0], control[1], midX, midY);
    context.stroke();
    context.shadowBlur = 0;
    context.globalAlpha = 1;
    if (piece.style !== "straight") liveInkPoint.current = [midX, midY];
    liveInkRawPoint.current = [x, y];
  };
  const paintLiveBrushEngine = (piece: Piece) => {
    const canvas = liveInkRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    const paperBounds = paperRef.current?.getBoundingClientRect();
    const renderScale = (paperWidth || paperBounds?.width || PAPER_WIDTH) / PAPER_WIDTH * Math.min(1, PAPER_WIDTH / page.height);
    const canvasBounds = canvas.getBoundingClientRect();
    const pixelRatio = canvasBounds.width > 0 ? canvas.width / canvasBounds.width : 1;
    const sourcePoints = piece.targetId
      ? (piece.points ?? []).map(([x, y, p]) => [x + piece.x, y + piece.y, p])
      : piece.points ?? [];
    const livePiece = {
      ...piece,
      points: sourcePoints.map(([x, y, p]) => [x * renderScale, y * renderScale, p]),
    };
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    /* 그리는 중에도 합쳐 보이게: 바로 앞에 연달아 그린 같은 브러시 획들(저장된 묶음)과
       지금 획을 엔진 renderGroup 으로 함께 그린다. 미리보기 캔버스는 맨 위에 있으니
       앞 획들을 다시 그려도 같은 모양이 덮일 뿐이고, 겹친 곳의 테두리·그림자가 바로 사라진다. */
    const renderGroup = (window as BrushEngineGroupWindow).Brushes?.renderGroup;
    const run: Piece[] = [];
    if (renderGroup && !piece.targetId) {
      const committed = page.pieces.filter((item) => item.id !== piece.id);
      for (let index = committed.length - 1; index >= 0; index -= 1) {
        const candidate = committed[index];
        const next = run[0] ?? { ...piece, erasures: undefined };
        if (!canMergeBrushPieces(candidate, next)) break;
        run.unshift(candidate);
      }
    }
    if (renderGroup && run.length) {
      const strokes = [...run, piece]
        .map((item) => makeBrushEngineStroke({
          ...item,
          points: (item.points ?? []).map(([x, y, p]) => [x * renderScale, y * renderScale, p]),
        }))
        .filter((stroke): stroke is BrushEngineStroke => !!stroke);
      renderGroup(context, strokes);
      applyBrushOpacity(context, piece.opacity ?? 1);
    } else {
      drawBrushEngineStroke(context, livePiece);
    }
  };
  const updateToolSidePosition = (dock: ToolDock = toolDock) => {
    const studio = studioRef.current;
    if (!studio || (dock !== "left" && dock !== "right")) return;
    const studioBounds = studio.getBoundingClientRect();
    const paperBounds = paperRef.current?.getBoundingClientRect();
    const paperVisible = !!paperBounds && paperBounds.width > 0;
    setToolSidePosition({
      left: dock === "left"
        ? Math.max(8, paperVisible ? paperBounds!.left - studioBounds.left - 100 : 8)
        : paperVisible ? paperBounds!.right - studioBounds.left + 8 : studioBounds.width - 104,
      top: paperVisible ? Math.max(8, paperBounds!.top - studioBounds.top + 8) : 24,
    });
  };
  const startToolDockDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    toolDragPointer.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveToolDockDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = toolDragPointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 8) {
      drag.moved = true;
    }
  };
  const finishToolDockDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = toolDragPointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    toolDragPointer.current = null;
    if (!drag.moved || !studioRef.current) return;
    const studioBounds = studioRef.current.getBoundingClientRect();
    const distances: Array<{ dock: ToolDock; distance: number }> = [
      { dock: "left", distance: Math.abs(event.clientX - studioBounds.left) },
      { dock: "right", distance: Math.abs(studioBounds.right - event.clientX) },
      { dock: "top", distance: Math.abs(event.clientY - studioBounds.top) },
      { dock: "bottom", distance: Math.abs(studioBounds.bottom - event.clientY) },
    ];
    distances.sort((a, b) => a.distance - b.distance);
    const nextDock = distances[0].dock;
    setToolDock(nextDock);
    if (nextDock === "left" || nextDock === "right") {
      updateToolSidePosition(nextDock);
    } else {
      setToolSidePosition(null);
    }
  };
  useEffect(() => {
    if (toolDock !== "left" && toolDock !== "right") return;
    const reposition = () => updateToolSidePosition(toolDock);
    reposition();
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [toolDock]);
  const eraseInkPointer = (event: ReactPointerEvent<SVGElement>, piece: Piece) => {
    if (
      tool !== "eraser" ||
      eraserMode === "area" ||
      piece.locked ||
      (eraserMode === "highlight" && !["highlighter", "straight"].includes(piece.style))
    ) return;
    event.stopPropagation();
    commit({ ...page, pieces: page.pieces.filter((item) => item.id !== piece.id) });
  };
  const updateAreaErase = (session: NonNullable<typeof areaEraseSession.current>) => {
    const distanceToSegment = (point: number[], start: number[], end: number[]) => {
      const vx = end[0] - start[0];
      const vy = end[1] - start[1];
      const length = vx * vx + vy * vy;
      const t = length ? Math.max(0, Math.min(1, ((point[0] - start[0]) * vx + (point[1] - start[1]) * vy) / length)) : 0;
      return Math.hypot(point[0] - start[0] - t * vx, point[1] - start[1] - t * vy);
    };
    const intersects = (a: number[], b: number[], c: number[], d: number[]) => {
      const orientation = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const o1 = orientation(a, b, c);
      const o2 = orientation(a, b, d);
      const o3 = orientation(c, d, a);
      const o4 = orientation(c, d, b);
      return (o1 * o2 < 0 && o3 * o4 < 0) ||
        (Math.abs(o1) < 0.001 && distanceToSegment(c, a, b) < 0.001) ||
        (Math.abs(o2) < 0.001 && distanceToSegment(d, a, b) < 0.001) ||
        (Math.abs(o3) < 0.001 && distanceToSegment(a, c, d) < 0.001) ||
        (Math.abs(o4) < 0.001 && distanceToSegment(b, c, d) < 0.001);
    };
    /* 영역 지우개 계산 (손가락이 움직일 때마다 실행)
       예전 방식: 매번 "지금까지 문지른 경로 전체" × "모든 획의 모든 점"을 비교했다.
       오래 문지를수록 계산이 제곱으로 늘어 휴대폰이 멈추거나 페이지가 죽었다 ("지우개 자꾸 에러" 피드백).
       지금 방식:
       1) 새로 추가된 마지막 구간(직전 점 → 지금 점)만 각 획과 비교한다. 이미 닿은 획은 session.touched 에 기억.
       2) 획마다 사각 범위(bbox)를 먼저 보고, 지우개 구간이 범위 밖이면 점 비교를 건너뛴다.
       3) 이미 닿은 획은 비교 없이 지운 경로(마스크)만 늘려 준다.
       지운 모양 자체(획별 erasures 마스크, 아래 SVG <mask>)는 예전과 같다. */
    const lastIndex = session.points.length - 1;
    const segmentStart = session.points[Math.max(0, lastIndex - 1)];
    const segmentEnd = session.points[lastIndex];
    let changed = false;
    const nextPieces = session.current.pieces.map((piece) => {
      if (
        piece.kind !== "ink" || piece.locked ||
        pageLayers.find((layer) => layer.id === (piece.layerId ?? DEFAULT_LAYER_ID))?.locked ||
        (eraserMode === "highlight" && !["highlighter", "straight"].includes(piece.style))
      ) return piece;
      const originX = piece.targetId ? piece.x : 0;
      const originY = piece.targetId ? piece.y : 0;
      const radius = eraserSize / 2 + piece.size * 0.5;
      const alreadyTouched = session.touched.has(piece.id);
      if (!alreadyTouched) {
        const strokePoints = piece.points ?? [];
        if (!strokePoints.length) return piece;
        const start = [segmentStart[0] - originX, segmentStart[1] - originY];
        const end = [segmentEnd[0] - originX, segmentEnd[1] - originY];
        let bounds = strokeBounds.current.get(strokePoints);
        if (!bounds) {
          bounds = strokePoints.reduce((box, [x, y]) => [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
          strokeBounds.current.set(strokePoints, bounds);
        }
        if (
          Math.max(start[0], end[0]) < bounds[0] - radius || Math.min(start[0], end[0]) > bounds[2] + radius ||
          Math.max(start[1], end[1]) < bounds[1] - radius || Math.min(start[1], end[1]) > bounds[3] + radius
        ) return piece;
        const touchesStroke = strokePoints.some((strokePoint, index) => {
          const nextStrokePoint = strokePoints[index + 1] ?? strokePoint;
          return intersects(strokePoint, nextStrokePoint, start, end) || Math.min(
            distanceToSegment(strokePoint, start, end),
            distanceToSegment(nextStrokePoint, start, end),
            distanceToSegment(start, strokePoint, nextStrokePoint),
            distanceToSegment(end, strokePoint, nextStrokePoint),
          ) <= radius;
        });
        if (!touchesStroke) return piece;
        session.touched.add(piece.id);
      }
      changed = true;
      const localPath = session.points.map(([x, y]) => [x - originX, y - originY]);
      /* 실제로 지워지는 폭 = 지우개 크기 그대로 (미리보기와 같은 굵기).
         예전엔 획 굵기 절반을 더해 지워서, 보이는 지우개보다 넓게 지워지거나 결과가 예상과 달랐다.
         닿았는지 판정(radius)만 획 굵기를 더해 넉넉하게 본다. */
      const erasure = { id: session.id, points: localPath, radius: eraserSize / 2 };
      return {
        ...piece,
        erasures: [...(piece.erasures ?? []).filter((item) => item.id !== session.id), erasure],
      };
    });
    if (!changed) return;
    session.didErase = true;
    /* 문지르는 동안에는 React 화면(SVG 마스크)을 다시 그리지 않고 session.current 에만 쌓는다.
       예전엔 손가락이 움직일 때마다 지워진 모든 획의 마스크·질감 필터를 다시 그려 휴대폰이 멈췄다
       ("지우개 모드에서 멈춤" 피드백). 화면에는 paintAreaErasePreview 가 캔버스에 미리보기만 그리고,
       손을 떼면(end) 한 번에 페이지에 반영한다. */
    session.current = { ...session.current, pieces: nextPieces };
  };
  /* 영역 지우개 미리보기: 미리보기 캔버스(liveInkRef)에 지금까지 문지른 경로를 종이 바탕색으로 칠한다.
     굵기 = 지우개 크기(종이 좌표), 실제 마스크 폭과 같다. 손을 떼면 캔버스를 지우고 진짜 결과로 바뀐다.
     종이 줄무늬(괘선)도 잠깐 가려지지만 손을 떼면 돌아온다. */
  const paintAreaErasePreview = (session: NonNullable<typeof areaEraseSession.current>) => {
    const canvas = liveInkRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    context.strokeStyle = session.previewColor;
    context.fillStyle = session.previewColor;
    context.globalAlpha = 1;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = eraserSize;
    const [first, ...rest] = session.points;
    context.beginPath();
    if (!rest.length) {
      context.arc(first[0], first[1], eraserSize / 2, 0, Math.PI * 2);
      context.fill();
      return;
    }
    context.moveTo(first[0], first[1]);
    rest.forEach(([x, y]) => context.lineTo(x, y));
    context.stroke();
  };
  /* 미리보기 캔버스를 종이 크기에 맞추고 종이 좌표 → 캔버스 픽셀 변환을 건다 (펜 그리기·영역 지우개 공용). */
  const prepareLiveInkCanvas = () => {
    const canvas = liveInkRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio));
    canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio));
    const context = canvas.getContext("2d", { alpha: true });
    if (context) {
      const scale = Math.min(1, PAPER_WIDTH / page.height);
      const offsetX = (PAPER_WIDTH - PAPER_WIDTH * scale) / 2;
      context.setTransform(canvas.width * scale / PAPER_WIDTH, 0, 0, canvas.height / page.height, canvas.width * offsetX / PAPER_WIDTH, 0);
    }
  };
  /* 영역 지우개 안전 실행: 계산 중 예외가 나도 다이어리 화면 전체가 깨지지 않게,
     이번 지우기만 취소하고(미리보기 원래대로) 콘솔에 경고만 남긴다. 실제 저장된 페이지는 그대로다. */
  const runAreaErase = (session: NonNullable<typeof areaEraseSession.current>) => {
    try {
      updateAreaErase(session);
      paintAreaErasePreview(session);
    } catch (error) {
      console.warn("Diary eraser: cancelled this erase after an error", error);
      areaEraseSession.current = null;
      setDraftPage(null);
      clearLiveInk();
    }
  };
  const startAreaErase = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const at = point(event);
    const session = {
      id: uid(),
      before: page,
      current: page,
      points: [[at.x, at.y]],
      last: [at.x, at.y],
      didErase: false,
      touched: new Set<string>(),
      previewColor: (paperRef.current && getComputedStyle(paperRef.current).backgroundColor) || (page.dark ? "#252627" : "#ffffff"),
    };
    areaEraseSession.current = session;
    prepareLiveInkCanvas();
    runAreaErase(session);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Some mobile browsers do not expose pointer capture for this surface. */ }
  };
  const handlePinchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length >= 2) {
      multiTouchActive.current = true;
      if (areaEraseSession.current) {
        areaEraseSession.current = null;
        setDraftPage(null);
        clearLiveInk();
      }
      if (gesture.current?.mode === "draw") {
        gesture.current = null;
        clearLiveInk();
        liveInkPoint.current = null;
        liveInkRawPoint.current = null;
        setDraftPage(null);
      }
    }
    // Pinch zoom is only active in select mode. In drawing mode all multitouch
    // contacts cancel the current stroke so a second finger cannot fan ink.
    if (zoomIsLocked || gesture.current || event.touches.length !== 2) return;
    const [first, second] = [event.touches[0], event.touches[1]];
    const distance = Math.hypot(
      second.clientX - first.clientX,
      second.clientY - first.clientY,
    );
    gesture.current = null;
    setDraftPage(null);
    pinchStart.current = { distance: Math.max(distance, 1), zoom };
  };
  const handlePinchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (zoomIsLocked || !pinchStart.current || event.touches.length !== 2) return;
    event.preventDefault();
    const [first, second] = [event.touches[0], event.touches[1]];
    const distance = Math.hypot(
      second.clientX - first.clientX,
      second.clientY - first.clientY,
    );
    setZoom(
      Math.round(
        Math.min(300, Math.max(40, pinchStart.current.zoom * distance / pinchStart.current.distance)),
      ),
    );
  };
  const handlePinchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) {
      pinchStart.current = null;
      multiTouchActive.current = false;
    }
  };
  const begin = (
    event: ReactPointerEvent,
    piece: Piece,
    mode: "move" | "resize",
  ) => {
    if (tool !== "select" || piece.locked || pageLayers.find((layer) => layer.id === (piece.layerId ?? DEFAULT_LAYER_ID))?.locked) {
      setSelected(piece.id);
      return;
    }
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
      moving:
        mode === "move" && arrangeMode && multiSelected.includes(piece.id)
          ? page.pieces.filter((item) => multiSelected.includes(item.id))
          : [piece],
      toggleOnClick: mode === "move" && arrangeMode,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const cancelPiecePress = (event: ReactPointerEvent) => {
    const pending = piecePress.current;
    if (!pending || pending.pointerId !== event.pointerId) return;
    window.clearTimeout(pending.timer);
    piecePress.current = null;
  };
  const trackPiecePress = (event: ReactPointerEvent) => {
    const pending = piecePress.current;
    if (!pending || pending.pointerId !== event.pointerId) return;
    if (
      Math.hypot(
        event.clientX - pending.clientX,
        event.clientY - pending.clientY,
      ) > 10
    )
      cancelPiecePress(event);
  };
  const startPiecePress = (event: ReactPointerEvent, piece: Piece) => {
    if (tool !== "select" || piece.locked || pageLayers.find((layer) => layer.id === (piece.layerId ?? DEFAULT_LAYER_ID))?.locked) {
      setSelected(piece.id);
      return;
    }
    if (arrangeMode) {
      begin(event, piece, "move");
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest("button, input, a, select, textarea")
    )
      return;
    event.stopPropagation();
    event.preventDefault();
    setSelected(piece.id);
    const start = point(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointerId = event.pointerId;
    const timer = window.setTimeout(() => {
      const pending = piecePress.current;
      if (!pending || pending.pointerId !== pointerId) return;
      piecePress.current = null;
      setArrangeMode(true);
      setMultiSelected([pending.piece.id]);
      setSelected(pending.piece.id);
      gesture.current = {
        mode: "move",
        startX: pending.startX,
        startY: pending.startY,
        original: pending.piece,
        before: pending.before,
        moving: [pending.piece],
        toggleOnClick: false,
      };
    }, 460);
    piecePress.current = {
      timer,
      pointerId: event.pointerId,
      startX: start.x,
      startY: start.y,
      clientX: event.clientX,
      clientY: event.clientY,
      piece,
      before: page,
    };
  };
  const draw = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pinchStart.current || multiTouchActive.current) return;
    if (tool === "select") {
      setSelected(null);
      return;
    }
    if (tool === "eraser") {
      if (eraserMode === "area") {
        startAreaErase(event);
        return;
      }
      const at = point(event);
      const candidates = page.pieces.filter(
        (item) =>
          item.kind === "ink" &&
          !item.locked &&
          !pageLayers.find((layer) => layer.id === (item.layerId ?? DEFAULT_LAYER_ID))?.locked &&
          (eraserMode !== "highlight" ||
            ["highlighter", "straight"].includes(item.style)),
      );
      const distanceToSegment = (point: number[], start: number[], end: number[]) => {
        const dx = end[0] - start[0];
        const dy = end[1] - start[1];
        const length = dx * dx + dy * dy;
        const t = length ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / length)) : 0;
        return Math.hypot(point[0] - start[0] - t * dx, point[1] - start[1] - t * dy);
      };
      const hit = candidates.filter((item) => {
        const target = item.targetId
          ? page.pieces.find((piece) => piece.id === item.targetId)
          : undefined;
        const local = target ? [at.x - target.x, at.y - target.y] : [at.x, at.y];
        const points = item.points ?? [];
        const hitRadius = eraserSize / 2 + (item.size * (item.style === "highlighter" ? 2.25 : item.style === "fluff" ? 1.8 : 1)) / 2;
        return points.some((point, index) => distanceToSegment(local, point, points[index + 1] ?? point) <= hitRadius);
      });
      if (hit.length)
        commit({
          ...page,
          pieces: page.pieces.filter((item) => !hit.includes(item)),
        });
      return;
    }
    if (activeLayer.locked || !activeLayer.visible) return;
    event.preventDefault();
    const absolute = point(event);
    const target = handwritingTarget
      ? page.pieces.find((item) => item.id === handwritingTarget)
      : undefined;
    if (handwritingTarget && (!target || target.kind !== "text")) {
      setHandwritingTarget(null);
      return;
    }
    if (
      target &&
      (absolute.x < target.x || absolute.x > target.x + target.w ||
        absolute.y < target.y || absolute.y > target.y + target.h)
    )
      return;
    const p = target
      ? { x: absolute.x - target.x, y: absolute.y - target.y }
      : absolute;
    const pointPressure = pressure && event.pointerType === "pen"
      ? Math.max(0.05, Math.min(1, event.pressure || 0.5))
      : 0.5;
    const piece: Piece = {
      ...createPiece("ink", 0),
      x: target?.x ?? 0,
      y: target?.y ?? 0,
      w: target?.w ?? PAPER_WIDTH,
      h: target?.h ?? page.height,
      ...(target ? { targetId: target.id } : {}),
      layerId: activeLayer.id,
      color,
      style: brushType,
      ...(["fluff", "fluffy", "puffy", "outline"].includes(brushType) ? {
        borderColor: brushType === "puffy" ? color : brushSettings[brushType as CustomBrushStyle].borderColor,
        fillColor: brushSettings[brushType as CustomBrushStyle].fillTransparent
          ? null
          : brushSettings[brushType as CustomBrushStyle].fillColor,
        borderWidth: brushSettings[brushType as CustomBrushStyle].borderWidth,
      } : {}),
      opacity:
        ["highlighter", "straight"].includes(brushType)
          ? highlighterOpacity
          : ["watercolor", "fluff", "fluffy", "puffy", "outline", "3dbrush"].includes(brushType) ? opacity : 1,
      cap,
      pressureSensitive: pressure && event.pointerType === "pen",
      size: brush,
      // Keep one anchor until the pointer actually moves. Duplicated anchors
      // turn into a stamped circular dab in perfect-freehand.
      points: [[p.x, p.y, pointPressure]],
      seed: makeStrokeSeed(),
    };
    gesture.current = {
      mode: "draw",
      startX: p.x,
      startY: p.y,
      original: piece,
      before: page,
      moving: [piece],
      toggleOnClick: false,
    };
    const canvas = liveInkRef.current;
    if (canvas) {
      prepareLiveInkCanvas();
      liveInkPoint.current = [absolute.x, absolute.y];
      liveInkRawPoint.current = [absolute.x, absolute.y];
      liveHighlightPoints.current = [[absolute.x, absolute.y]];
      if (customBrushType(piece.style)) paintLiveBrushEngine(piece);
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (multiTouchActive.current) return;
    const eraserSession = areaEraseSession.current;
    if (tool === "eraser" && eraserSession) {
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent];
      for (const sample of samples) {
        const { x, y } = point(sample as unknown as ReactPointerEvent);
        /* 지우개 경로 점은 지우개 굵기의 1/6(최소 2) 이상 움직였을 때만 추가한다.
           예전엔 0.5 단위마다 점이 쌓여 마스크·저장 데이터가 커지고 느려졌다. 둥근 끝·이음이라 모양 차이는 없다. */
        if (Math.hypot(x - eraserSession.last[0], y - eraserSession.last[1]) < Math.max(2, eraserSize / 6)) continue;
        eraserSession.last = [x, y];
        eraserSession.points.push([x, y]);
        runAreaErase(eraserSession);
        if (!areaEraseSession.current) break;
      }
      return;
    }
    const g = gesture.current;
    if (!g) return;
    const p = point(event);
    const dx = p.x - g.startX;
    const dy = p.y - g.startY;
    if (g.mode === "draw") {
      const target = g.original.targetId
        ? page.pieces.find((item) => item.id === g.original.targetId)
        : undefined;
      if (target && (
        p.x < target.x || p.x > target.x + target.w ||
        p.y < target.y || p.y > target.y + target.h
      )) return;
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent];
      let points = g.original.points!;
      for (const sample of samples) {
        const { x, y } = point(sample as unknown as ReactPointerEvent);
        if (target && (x < target.x || x > target.x + target.w || y < target.y || y > target.y + target.h)) continue;
        const sx = target ? x - target.x : x;
        const sy = target ? y - target.y : y;
        const last = points[points.length - 1];
        if (Math.hypot(last[0] - sx, last[1] - sy) < 0.35) continue;
        const samplePressure = g.original.pressureSensitive
          ? Math.max(0.05, Math.min(1, sample.pressure || 0.5))
          : 0.5;
        const next = [sx, sy, samplePressure];
        // Keep every sampled point for brushes; only the explicit straight
        // style may collapse a path to its endpoints.
        points = g.original.style === "straight" ? [points[0], next] : [...points, next];
        paintLiveInkTo(g.original, x, y, samplePressure);
      }
      g.original = { ...g.original, points };
      if (customBrushType(g.original.style)) paintLiveBrushEngine(g.original);
    } else if (g.mode === "move") {
      const moving = new Map(g.moving.map((item) => [item.id, item]));
      commit(
        {
          ...page,
          pieces: page.pieces.map((item) => {
            const origin = moving.get(item.id);
            return origin
              ? {
                  ...item,
                  x: Math.max(
                    0,
                    Math.min(PAPER_WIDTH - origin.w, origin.x + dx),
                  ),
                  y: Math.max(
                    0,
                    Math.min(page.height - origin.h, origin.y + dy),
                  ),
                }
              : item;
          }),
        },
        false,
      );
    } else {
      const patch = {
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
    const eraserSession = areaEraseSession.current;
    if (eraserSession) {
      areaEraseSession.current = null;
      clearLiveInk();
      if (eraserSession.didErase) {
        setDraftPage(null);
        setBook((current) => ({ ...current, [currentPageKey]: eraserSession.current }));
        setHistory((items) => [...items.slice(-29), makeSnapshot(book, eraserSession.before)]);
        setFuture([]);
      } else {
        setDraftPage(null);
      }
      return;
    }
    if (!gesture.current) return;
    const finishedGesture = gesture.current;
    const before = finishedGesture.before;
    const finishedId = finishedGesture.original.id;
    if (finishedGesture.mode === "draw") {
      gesture.current = null;
      const finishedPiece = finishedGesture.original;
      if ((finishedPiece.style === "pastel" || finishedPiece.style === "watercolor") && (finishedPiece.points?.length ?? 0) < 2) {
        clearLiveInk();
        liveInkPoint.current = null;
        liveInkRawPoint.current = null;
        return;
      }
      const liveContext = liveInkRef.current?.getContext("2d");
      const smoothEnd = liveInkPoint.current;
      const rawEnd = liveInkRawPoint.current;
      if (liveContext && smoothEnd && rawEnd && finishedGesture.original.style !== "straight" && !customBrushType(finishedGesture.original.style)) {
        liveContext.beginPath();
        liveContext.moveTo(smoothEnd[0], smoothEnd[1]);
        liveContext.quadraticCurveTo(rawEnd[0], rawEnd[1], rawEnd[0], rawEnd[1]);
        liveContext.stroke();
      }
      clearLiveInk();
      liveInkPoint.current = null;
      liveInkRawPoint.current = null;
      const result = { ...page, pieces: [...page.pieces, finishedGesture.original] };
      setBook((current) => ({ ...current, [currentPageKey]: result }));
      setDraftPage(null);
      setHistory((items) => [...items.slice(-29), makeSnapshot(book, before)]);
      setFuture([]);
      return;
    }
    const moved = finishedGesture.moving.some((origin) => {
      const current = page.pieces.find((item) => item.id === origin.id);
      return (
        !!current &&
        (Math.abs(current.x - origin.x) > 2 || Math.abs(current.y - origin.y) > 2)
      );
    });
    gesture.current = null;
    if (finishedGesture.toggleOnClick && !moved) {
      setDraftPage(null);
      setSelected(finishedId);
      setMultiSelected((ids) =>
        ids.includes(finishedId)
          ? ids.filter((id) => id !== finishedId)
          : [...ids, finishedId],
      );
      return;
    }
    const gridKinds = [
      "music",
      "weather",
      "date",
      "clock",
      "rating",
      "mood",
      "place",
      "checklist",
      "habit",
      "video",
      "schedule",
      "dday",
      "study",
    ];
    const result = {
      ...page,
      pieces: page.pieces.map((item) =>
        finishedGesture.mode === "draw" && item.id === finishedId
          ? finishedGesture.original
          : finishedGesture.moving.some((origin) => origin.id === item.id) &&
        gridKinds.includes(item.kind)
          ? (() => {
              const gap = page.widgetGap ?? 8;
              const inset = gap / 2;
              const x = Math.max(inset, Math.min(
                PAPER_WIDTH - item.w - inset,
                Math.round((item.x - inset) / GRID_CELL) * GRID_CELL + inset,
              ));
              const y = Math.max(inset, Math.min(
                page.height - item.h - inset,
                Math.round((item.y - inset) / GRID_CELL) * GRID_CELL + inset,
              ));
              if (finishedGesture.mode !== "resize") return { ...item, x, y };
              const maxWidth = Math.max(GRID_CELL - gap, Math.floor((PAPER_WIDTH - x - inset) / GRID_CELL) * GRID_CELL - gap);
              const maxHeight = Math.max(GRID_CELL - gap, Math.floor((page.height - y - inset) / GRID_CELL) * GRID_CELL - gap);
              return {
                ...item,
                x,
                y,
                w: Math.min(maxWidth, Math.max(GRID_CELL - gap, Math.round((item.w + gap) / GRID_CELL) * GRID_CELL - gap)),
                h: Math.min(maxHeight, Math.max(GRID_CELL - gap, Math.round((item.h + gap) / GRID_CELL) * GRID_CELL - gap)),
              };
            })()
          : item,
      ),
    };
    setBook((current) => ({ ...current, [currentPageKey]: result }));
    setDraftPage(null);
    setHistory((h) => [...h.slice(-29), makeSnapshot(book, before)]);
    setFuture([]);
  };
  const selectedPieces = page.pieces.filter(
    (piece) =>
      multiSelected.includes(piece.id) && !piece.locked && piece.kind !== "ink",
  );
  const selectAllPieces = () => {
    const selectable = page.pieces.filter(
      (piece) => !piece.locked && piece.kind !== "ink",
    );
    setMultiSelected(
      selectable.length === multiSelected.length
        ? []
        : selectable.map((piece) => piece.id),
    );
  };
  const duplicateSelectedPieces = () => {
    if (!selectedPieces.length) return;
    const offset = Math.max(18, page.widgetGap ?? 8);
    const copies = selectedPieces.map((piece) => ({
      ...piece,
      id: uid(),
      x: Math.min(PAPER_WIDTH - piece.w, piece.x + offset),
      y: piece.y + offset,
      locked: false,
    }));
    commit({
      ...page,
      pieces: [...page.pieces, ...copies],
      height: Math.max(
        page.height,
        ...copies.map((piece) => piece.y + piece.h + 8),
      ),
    });
    setMultiSelected(copies.map((piece) => piece.id));
    setSelected(copies.at(-1)?.id ?? null);
  };
  const deleteSelectedPieces = () => {
    if (!selectedPieces.length) return;
    const deleted = new Set(selectedPieces.map((piece) => piece.id));
    commit({
      ...page,
      pieces: page.pieces.filter(
        (piece) => !deleted.has(piece.id) && !deleted.has(piece.targetId ?? ""),
      ),
    });
    setMultiSelected([]);
    setSelected(null);
  };
  const moveSelectedPieces = () => {
    if (!selectedPieces.length || !moveToDate || moveToDate === date) return;
    const movedIds = new Set(selectedPieces.map((piece) => piece.id));
    const movingPieces = page.pieces.filter(
      (piece) => movedIds.has(piece.id) || movedIds.has(piece.targetId ?? ""),
    );
    const targetPageKey = dailyPageKey(moveToDate, 0);
    const baseBook = { ...book, [currentPageKey]: page };
    const destination = baseBook[targetPageKey] ?? blank();
    const destinationLayers = destination.layers?.length
      ? destination.layers
      : [makeDefaultLayer()];
    const destinationLayerIds = new Set(destinationLayers.map((layer) => layer.id));
    const destinationPieces = movingPieces.map((piece) => ({
      ...piece,
      layerId:
        piece.layerId && destinationLayerIds.has(piece.layerId)
          ? piece.layerId
          : destinationLayers[destinationLayers.length - 1].id,
    }));
    const nextBook = {
      ...baseBook,
      [currentPageKey]: {
        ...page,
        pieces: page.pieces.filter(
          (piece) => !movedIds.has(piece.id) && !movedIds.has(piece.targetId ?? ""),
        ),
      },
      [targetPageKey]: {
        ...destination,
        layers: destinationLayers,
        pieces: [...destination.pieces, ...destinationPieces],
        height: Math.max(
          destination.height,
          ...movingPieces.map((piece) => piece.y + piece.h + 8),
        ),
      },
    };
    setHistory((items) => [...items.slice(-29), makeSnapshot(book, page)]);
    setFuture([]);
    setBook(nextBook);
    setDate(moveToDate);
    setDailyPageIndex(0);
    setView("day");
    setMonth(moveToDate.slice(0, 7));
    setDraftPage(null);
    setSelected(null);
    setMultiSelected([]);
    setArrangeMode(false);
  };
  const deleteHabit = (id: string) => {
    const baseBook = { ...book, [currentPageKey]: page };
    const nextBook = Object.fromEntries(
      Object.entries(baseBook).map(([day, entry]) => [
        day,
        { ...entry, pieces: entry.pieces.filter((piece) => piece.id !== id) },
      ]),
    );
    setHistory((items) => [...items.slice(-29), makeSnapshot(book, page)]);
    setFuture([]);
    setBook(nextBook);
    setHabitRecords((records) => records.filter((habit) => habit.id !== id));
    setSelected(null);
    setMultiSelected((ids) => ids.filter((item) => item !== id));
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
        const src =
          file.type === "image/gif"
            ? await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => reject(new Error("Couldn't read the GIF."));
                reader.readAsDataURL(file);
              })
            : await prepareLocalImageDataUrl(file, {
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
        err instanceof Error ? err.message : "Couldn't load the photo.",
      );
    } finally {
      imageTarget.current = null;
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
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
  const shiftDate = (delta: number) => {
    if (view !== "month") return addDaysToDateString(date, delta);
    const nextMonth = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + (delta < 0 ? -1 : 1),
      1,
      12,
    );
    const lastDay = new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth() + 1,
      0,
    ).getDate();
    nextMonth.setDate(Math.min(dateObject.getDate(), lastDay));
    return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}-${String(nextMonth.getDate()).padStart(2, "0")}`;
  };
  const weekStart = new Date(`${weekDates[0]}T12:00:00`);
  const weekEnd = new Date(`${weekDates[6]}T12:00:00`);
  const weekRangeLabel =
    weekStart.getMonth() === weekEnd.getMonth()
      ? `${weekStart.toLocaleDateString("en-US", { month: "short" })} ${weekStart.getDate()}–${weekEnd.getDate()}`
      : `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${weekEnd.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  const renderPiece = (p: Piece) => {
    const patchPiece = (patch: Partial<Piece>) =>
      commit({
        ...page,
        pieces: page.pieces.map((item) =>
          item.id === p.id ? { ...item, ...patch } : item,
        ),
      });
    if (p.kind === "checklist")
      return (
        <div className="diary-functional">
          <strong>To-do</strong>
          {p.text.split("\n").filter((line) => line.trim()).map((line, i) => (
            <label key={i} onPointerDown={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={p.detail.split(",").includes(String(i))}
                onChange={() => {
                  const ids = p.detail.split(",").filter(Boolean);
                  patchPiece({
                    detail: ids.includes(String(i))
                      ? ids.filter((n) => n !== String(i)).join(",")
                      : [...ids, String(i)].join(","),
                  });
                }}
              />
              {line}
            </label>
          ))}
        </div>
      );
    if (p.kind === "habit") {
      const habit = diaryHabits.find((item) => item.id === p.id);
      const count = habit?.logs[date] ?? 0;
      if (view !== "day" && habit) {
        const periodDays = view === "week"
          ? weekDates
          : Array.from({ length: days }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
        const completed = periodDays.filter((day) => {
          const amount = habit.logs[day] ?? 0;
          return habit.progressRule === "once" ? amount > 0 : amount >= habit.dailyGoal;
        }).length;
        return (
          <div className={`diary-functional diary-period-habit is-${view}`}>
            <strong>{p.text}</strong>
            <small>{completed}/{periodDays.length} days done</small>
            <div>
              {periodDays.map((day) => {
                const amount = habit.logs[day] ?? 0;
                const complete = habit.progressRule === "once" ? amount > 0 : amount >= habit.dailyGoal;
                return (
                  <button
                    key={day}
                    className={complete ? "is-complete" : ""}
                    style={{ "--habit-accent": habit.color } as CSSProperties}
                    aria-label={`${day} ${habit.name}: ${amount}/${habit.dailyGoal}`}
                    aria-pressed={complete}
                    disabled={day < habit.startDate}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => toggleHabitDate(habit.id, day)}
                  >{view === "week" ? new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { weekday: "short" }) : day.slice(-2)}</button>
                );
              })}
            </div>
          </div>
        );
      }
      const isComplete = habit
        ? habit.progressRule === "once"
          ? count > 0
          : count >= habit.dailyGoal
        : p.detail.split(",").includes(date);
      return (
        <>
          <strong>{p.text}</strong>
          <button
            className={`diary-habit-dot ${isComplete ? "is-complete" : ""}`}
            style={{ "--habit-accent": habit?.color ?? "#e8759b" } as CSSProperties}
            aria-pressed={isComplete}
            aria-label={`${date} habit ${count}/${habit?.dailyGoal ?? 1}`}
            disabled={!!habit && date < habit.startDate}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => toggleHabitDate(p.id, date)}
          >
            {isComplete ? "✓" : habit && habit.dailyGoal > 1 ? count : ""}
          </button>
          <small>{habit?.progressRule === "once" ? "Done once" : `${count}/${habit?.dailyGoal ?? 1} times`}</small>
        </>
      );
    }
    if (p.kind === "schedule")
      return (
        <div className="diary-functional">
          <strong>{p.text}</strong>
          {calendarEvents
            .filter((event) => event.startDate <= date && event.endDate >= date)
            .map((event) => (
              <div key={event.id}>
                <small>{event.startTime}</small> {event.title}
              </div>
            ))}
        </div>
      );
    if (p.kind === "dday") {
      const delta = Math.ceil(
        (new Date(p.detail + "T00:00:00").getTime() -
          new Date(date + "T00:00:00").getTime()) /
          86400000,
      );
      return (
        <>
          <span>{p.text}</span>
          <strong className="diary-date-number">
            {Number.isFinite(delta)
              ? delta === 0
                ? "D-Day"
                : delta > 0
                  ? `D-${delta}`
                  : `D+${-delta}`
              : "No date"}
          </strong>
        </>
      );
    }
    if (p.kind === "video") {
      let id = "";
      try {
        const u = new URL(p.url || "");
        id =
          u.hostname === "youtu.be"
            ? u.pathname.slice(1)
            : ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(
                  u.hostname,
                )
              ? u.searchParams.get("v") || u.pathname.split("/")[2] || ""
              : "";
      } catch {
        /* User is still typing. */
      }
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? (
        <a
          href={`https://www.youtube.com/watch?v=${id}`}
          target="_blank"
          rel="noreferrer"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <img
            style={{ width: "100%", borderRadius: "inherit" }}
            src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
            alt="YouTube preview"
          />
          {p.text}
        </a>
      ) : null;
    }
    if (p.kind === "study")
      if (view !== "day") return null;
    if (p.kind === "study")
      return (
        <div className="diary-functional">
          <strong>{p.text}</strong>
          <small>{p.detail.split(",").filter(Boolean).length * 10} min</small>
          <div className="diary-study-cells">
            {Array.from({ length: 48 }, (_, i) => (
              <button
                key={i}
                aria-label={`10-minute block ${i + 1}`}
                aria-pressed={p.detail.split(",").includes(String(i))}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  const cells = p.detail.split(",").filter(Boolean);
                  patchPiece({
                    detail: cells.includes(String(i))
                      ? cells.filter((n) => n !== String(i)).join(",")
                      : [...cells, String(i)].join(","),
                  });
                }}
              />
            ))}
          </div>
        </div>
      );

    if (p.kind === "photo")
      return (
        <>
          {p.src && <img src={p.src} alt={p.text || "Diary photo"} draggable={false} />}
          {p.text && <span className="diary-photo-caption">{p.text}</span>}
        </>
      );
    if (p.kind === "text" || p.kind === "deco")
      return <span className="diary-written">{p.text}</span>;
    if (p.kind === "music")
      return (
        <>
          <div className="diary-album">
            {p.src ? <img src={p.src} alt="Album art" /> : <Music2 />}
          </div>
          <div className="diary-song">
            {p.text && <strong>{p.text}</strong>}
            {p.detail && <small>{p.detail}</small>}
            {p.url && /^https?:\/\//i.test(p.url) && <a href={p.url} target="_blank" rel="noreferrer" onPointerDown={(event) => event.stopPropagation()}>열기 ↗</a>}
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
            {dateObject.toLocaleDateString("en-US", { month: "long" })}
          </small>
          <strong className="diary-date-number">{dateObject.getDate()}</strong>
          <span>
            {dateObject.toLocaleDateString("en-US", { weekday: "long" })}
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
                aria-label={`${n} stars`}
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
          {p.detail && <div className="diary-location-mark"><span>{p.detail}</span></div>}
          <strong>{p.text}</strong>
          {p.url && /^https?:\/\//i.test(p.url) && (
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer"
              onPointerDown={(e) => e.stopPropagation()}
            >
              View on map ↗
            </a>
          )}
        </>
      );
    return null;
  };
  return (
    <section
      className={`diary-workspace diary-local-${page.dark ? "dark" : "light"} ${!calendarOpen ? "is-calendar-collapsed" : ""} ${arrangeMode ? "diary-is-arranging" : ""}`}
      aria-label="Diary by date"
    >
      {cropOpen && active?.src && (
        <DiaryImageEditor
          src={active.src}
          onClose={() => setCropOpen(false)}
          onApply={(src) => {
            update({ src, style: "cutout", background: "transparent" });
            setCropOpen(false);
          }}
        />
      )}
      <div role="complementary" className="diary-library">
        <div className="diary-library-title">
          <span>My diary</span>
        </div>
        <div className="diary-month-nav">
          <button onClick={() => monthOffset(-1)} aria-label="Previous month">
            <ChevronLeft />
          </button>
          <strong>
            {monthDate.toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
            })}
          </strong>
          <button onClick={() => monthOffset(1)} aria-label="Next month">
            <ChevronRight />
          </button>
        </div>
        <div className="diary-mini-calendar">
          {/* 일요일부터 시작하는 요일 머리글. 같은 글자(S, T)가 두 번 나오므로 key 는 순서 번호를 쓴다. */}
          {["S", "M", "T", "W", "T", "F", "S"].map((d, index) => (
            <small key={index}>{d}</small>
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
                data-recorded={dailyPageDates(book, day).some((key) => book[key]?.pieces.length)}
                data-pages={dailyPageDates(book, day).length}
                data-ink={dailyPageDates(book, day).some((key) => book[key]?.pieces.some((piece) => piece.kind === "ink"))}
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
          Today's page
        </button>
        <div className="diary-recent">
          <small>Days with entries</small>
          {[...new Set(Object.keys(book)
            .filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d) && book[d].pieces.length)
            .map((d) => d.slice(0, 10)))]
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
      <div className={`diary-studio ${toolDock === "left" ? "diary-studio--tools-left" : toolDock === "right" ? "diary-studio--tools-right" : ""}`} ref={studioRef}>
        <nav className="diary-view-nav" aria-label="Diary view">
          <button
            className="diary-calendar-toggle"
            onClick={() => setCalendarOpen(!calendarOpen)}
            aria-expanded={calendarOpen}
            aria-label={calendarOpen ? "Hide calendar" : "Show calendar"}
          >
            <Menu />
          </button>
          <div>
            {(["day", "week", "month"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => {
                  setView(v);
                  setOverviewOpen(false);
                  setSelected(null);
                  setArrangeMode(false);
                  setMultiSelected([]);
                }}
              >
                {v === "day" ? "Day" : v === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
          <button
            className="diary-nav-add-widget"
            aria-expanded={tray}
            onClick={() => setTray(!tray)}
            aria-label="Add widget"
            title="Add widget"
          ><Plus /></button>
        </nav>
        {(["top", "left", "right"] as const).map((dock) => (
          <div
            key={dock}
            ref={(node) => {
              if (node) setToolMounts((current) => current[dock] ? current : { ...current, [dock]: node });
            }}
            className={`diary-tool-mount diary-tool-mount--${dock}${toolDock === dock ? " is-active" : ""}`}
            style={(dock === "left" || dock === "right") && toolSidePosition ? { left: `${toolSidePosition.left}px`, top: `${toolSidePosition.top}px` } : undefined}
          />
        ))}
        <header className="diary-page-header">
          <button
            className="diary-page-previous"
            onClick={() => chooseDate(shiftDate(view === "day" ? -1 : view === "week" ? -7 : -1))}
            aria-label={view === "day" ? "Previous day" : "Previous period"}
          ><ChevronLeft /></button>
          <div>
            <small>
              {view === "week"
                ? "Week"
                : view === "month"
                  ? `${monthDate.getFullYear()}`
                  : `${dateObject.toLocaleDateString("en-US", { month: "short", day: "numeric" })}${date === todayString() ? " · Today" : ""}`}
            </small>
            <h2>
              {view === "week"
                ? weekRangeLabel
                : view === "month"
                  ? monthDate.toLocaleDateString("en-US", { month: "long" })
                  : dateObject.toLocaleDateString("en-US", { weekday: "long" })}
            </h2>
          </div>
          <div className="diary-page-actions">
            <input
              type="date"
              value={date}
              onChange={(e) => chooseDate(e.target.value)}
              aria-label="Diary date"
            />
            <button
              onClick={() => chooseDate(shiftDate(view === "day" ? 1 : view === "week" ? 7 : 1))}
              aria-label={view === "day" ? "Next day" : "Next period"}
            >
              <ChevronRight />
            </button>
            {view === "day" && (
              <button
                className="diary-page-add"
                onClick={addDailyPage}
                aria-label="Add a page for today"
                title="Add a page for today"
              >
                <Plus />
              </button>
            )}
          </div>
        </header>
        {view === "day" && (
          <div className="diary-page-strip">
            <button onClick={() => setOverviewOpen(!overviewOpen)}>
              {overviewOpen ? "Back to page" : "All pages for this day"}
            </button>
            <div>
              <button
                disabled={dailyPageIndex === 0}
                aria-label="Previous page"
                onClick={() => setDailyPageIndex((index) => Math.max(0, index - 1))}
              >
                {dailyPageFlow === "horizontal" ? <ChevronLeft /> : <ChevronUp />}
              </button>
              <strong>{dailyPageIndex + 1} / {Math.max(1, dailyPageDates(book, date).length)}</strong>
              <button
                disabled={dailyPageIndex >= dailyPageDates(book, date).length - 1}
                aria-label="Next page"
                onClick={() => setDailyPageIndex((index) => Math.min(dailyPageDates(book, date).length - 1, index + 1))}
              >
                {dailyPageFlow === "horizontal" ? <ChevronRight /> : <ChevronDown />}
              </button>
            </div>
            {/* 쪽 넘김 방향: 예전엔 "Page turn [Horizontal ⌄]" 글자+선택상자가 한 줄을 따로 차지해서
                모바일에서 일기 종이가 너무 아래로 밀렸다(실기기 피드백).
                쪽 번호 옆 아이콘 버튼 하나로 바꿨다: ⇆ = 가로 넘김, ⇅ = 세로 넘김. 누를 때마다 바뀐다.
                글자 설명은 aria-label·title 로 남겨 화면 읽기 프로그램과 마우스 툴팁에서 보인다.
                모양: styles/widgets/diary-workspace.css 의 .diary-page-strip button (원형 아이콘 버튼). */}
            <button
              type="button"
              className="diary-page-flow-toggle"
              aria-label={`Page turn: ${dailyPageFlow === "horizontal" ? "Horizontal" : "Vertical"}`}
              title={`Page turn: ${dailyPageFlow === "horizontal" ? "Horizontal" : "Vertical"}`}
              onClick={() => setDailyPageFlow(dailyPageFlow === "horizontal" ? "vertical" : "horizontal")}
            >
              {dailyPageFlow === "horizontal" ? <ArrowLeftRight /> : <ArrowUpDown />}
            </button>
          </div>
        )}
        {overviewOpen && view === "day" && (
          <div className="diary-day-overview">
            {[...new Set(Object.keys(book)
              .filter((key) => /^\d{4}-\d{2}-\d{2}/.test(key))
              .map((key) => key.slice(0, 10)))]
              .filter((day) => dailyPageDates(book, day).some((key) => book[key]?.pieces.length))
              .sort()
              .reverse()
              .map((day) => {
                const dayPages = dailyPageDates(book, day);
                const pieces = dayPages.flatMap((key) => book[key]?.pieces ?? []);
                return (
                  <button
                    key={day}
                    onClick={() => {
                      chooseDate(day);
                      setOverviewOpen(false);
                    }}
                  >
                    <strong>{new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", weekday: "short" })}</strong>
                    <span>{dayPages.length} pages · {pieces.filter((piece) => piece.kind === "ink").length} drawings</span>
                    <div>
                      {pieces.filter((piece) => piece.kind === "photo" && piece.src).slice(0, 4).map((piece) => (
                        <img key={piece.id} src={piece.src} alt="Entry photo" />
                      ))}
                    </div>
                    <small>{pieces.find((piece) => piece.kind === "text")?.text || `${pieces.length} entries`}</small>
                  </button>
                );
              })}
          </div>
        )}
        {arrangeMode && (
          <div className="diary-arrange-actions" aria-label="Edit widgets together">
            <button onClick={selectAllPieces}>
              {multiSelected.length > 0 &&
              multiSelected.length ===
                page.pieces.filter(
                  (piece) => !piece.locked && piece.kind !== "ink",
                ).length
                ? "Deselect all"
                : "Select all"}
            </button>
            <span>{selectedPieces.length} selected</span>
            <button
              disabled={!selectedPieces.length}
              onClick={duplicateSelectedPieces}
            >
              <Copy /> Duplicate
            </button>
            <label>
              <input
                type="date"
                value={moveToDate}
                onChange={(event) => setMoveToDate(event.target.value)}
                aria-label="Move to date"
              />
            </label>
            <button
              disabled={!selectedPieces.length || moveToDate === date}
              onClick={moveSelectedPieces}
            >
              Move date
            </button>
            <button
              disabled={!selectedPieces.length}
              onClick={deleteSelectedPieces}
            >
              <Trash2 /> Delete
            </button>
          </div>
        )}
        {(error || storageError) && (
          <p className="diary-error" role="alert">
            {error || storageError}
          </p>
        )}
        {view === "week" && diaryHabits.length > 0 && (
          <section className="diary-week-habits" aria-label="This week's habits">
            {diaryHabits.map((habit) => {
              const eligibleDays = weekDates.filter(
                (day) => day >= habit.startDate,
              ).length;
              const completedDays = weekDates.filter((day) => {
                const count = habit.logs[day] ?? 0;
                return habit.progressRule === "once"
                  ? count > 0
                  : count >= habit.dailyGoal;
              }).length;
              return (
                <article className="diary-week-habit" key={habit.id}>
                  <header>
                    <strong>{habit.name}</strong>
                    <span>{completedDays}/{eligibleDays} days done</span>
                  </header>
                  <div className="diary-week-habit-days">
                    {weekDates.map((day) => {
                      const count = habit.logs[day] ?? 0;
                      const complete =
                        habit.progressRule === "once"
                          ? count > 0
                          : count >= habit.dailyGoal;
                      return (
                        <button
                          key={day}
                          className={complete ? "is-complete" : ""}
                          style={{ "--habit-accent": habit.color } as CSSProperties}
                          aria-label={`${day} ${habit.name}: ${count}/${habit.dailyGoal}`}
                          aria-pressed={complete}
                          disabled={day < habit.startDate}
                          onClick={() => toggleHabitDate(habit.id, day)}
                        >
                          <small>
                            {new Date(`${day}T12:00:00`).toLocaleDateString(
                              "en-US",
                              { weekday: "short" },
                            )}
                          </small>
                          <span>{complete ? "✓" : count || "·"}</span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </section>
        )}
        {view === "month" && diaryHabits.length > 0 && (
          <section className="diary-month-habits" aria-label="This month's habits">
            {diaryHabits.map((habit) => (
              <article key={habit.id}>
                <header>
                  <strong>{habit.name}</strong>
                  <small>{Array.from({ length: days }, (_, i) => {
                    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
                    const count = habit.logs[day] ?? 0;
                    return habit.progressRule === "once" ? count > 0 : count >= habit.dailyGoal;
                  }).filter(Boolean).length}/{days} days</small>
                </header>
                <div>
                  {Array.from({ length: days }, (_, i) => {
                    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
                    const count = habit.logs[day] ?? 0;
                    const complete = habit.progressRule === "once" ? count > 0 : count >= habit.dailyGoal;
                    return (
                      <button
                        key={day}
                        className={complete ? "is-complete" : ""}
                        style={{ "--habit-accent": habit.color } as CSSProperties}
                        disabled={day < habit.startDate}
                        aria-label={`${day} ${habit.name}: ${count}/${habit.dailyGoal}`}
                        aria-pressed={complete}
                        onClick={() => toggleHabitDate(habit.id, day)}
                      >{i + 1}</button>
                    );
                  })}
                </div>
              </article>
            ))}
          </section>
        )}
        {view !== "day" && (
          <div className={`diary-overview overview-${view}`}>
            {Array.from({ length: view === "week" ? 7 : days }, (_, i) => {
              const day =
                view === "week"
                  ? weekDates[i]
                  : `${month}-${String(i + 1).padStart(2, "0")}`;
              const entryPieces = dailyPageDates(book, day).flatMap(
                (key) => book[key]?.pieces ?? [],
              );
              return (
                <button
                  key={day}
                  onClick={() => {
                    chooseDate(day);
                    setView("day");
                  }}
                >
                  <strong>{day.slice(5)}</strong>
                  <div>
                    {entryPieces
                      .filter((p) => p.kind === "photo")
                      .slice(0, 3)
                      .map((p) => (
                        <img key={p.id} src={p.src} alt="Entry photo" />
                      ))}
                  </div>
                  <small>
                    {entryPieces.find((p) => p.kind === "text")?.text ||
                      (entryPieces.length
                        ? `${dailyPageDates(book, day).length} pages · ${entryPieces.length} entries`
                        : "Write")}
                  </small>
                </button>
              );
            })}
          </div>
        )}
        <div
          className={`diary-paper-scroll ${overviewOpen && view === "day" ? "is-hidden" : ""}`}
          onTouchStartCapture={handlePinchStart}
          onTouchMoveCapture={handlePinchMove}
          onTouchEndCapture={handlePinchEnd}
          onTouchCancelCapture={handlePinchEnd}
          onWheel={(event) => {
            if (zoomIsLocked || !event.ctrlKey) return;
            event.preventDefault();
            setZoom((current) => Math.round(Math.min(300, Math.max(40, current * Math.exp(-event.deltaY * 0.002)))));
          }}
        >
          <div
            ref={paperRef}
            key={currentPageKey}
            className={`diary-paper diary-paper--${page.paper} tool-${tool} page-flow-${dailyPageFlow} ${arrangeMode ? "is-arranging" : ""}`}
            style={
              {
                aspectRatio: "1 / 1",
                width: `${zoom}%`,
                backgroundColor: page.dark ? "#252627" : "#fff",
                "--diary-rule-size": `${page.spacing ?? 30}px`,
                "--diary-rule-color": page.dark
                  ? `rgba(255,255,255,${page.lineOpacity ?? 0.12})`
                  : `rgba(60,60,65,${page.lineOpacity ?? 0.08})`,
                "--diary-widget-gap": `${(page.widgetGap ?? 8) / 9}cqw`,
                "--diary-widget-radius": `${(page.widgetRadius ?? 20) / 9}cqw`,
              } as CSSProperties
            }
            onPointerDown={draw}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => {
          /* 브라우저가 터치를 중간에 취소해도(손바닥 인식·제스처 등) 그때까지 문지른 지우개 결과는 남긴다.
             예전엔 통째로 버려서 "지우개가 제대로 안 지워진다"처럼 보였다. */
          if (areaEraseSession.current) {
            end();
            return;
          }
          gesture.current = null;
          setDraftPage(null);
          clearLiveInk();
          liveInkPoint.current = null;
          liveInkRawPoint.current = null;
        }}
          >
            <canvas ref={liveInkRef} className="diary-live-ink" aria-hidden="true" />
            {(() => {
              /* 연달아 그린 합칠 수 있는 몽글 브러시 획 묶음 계산 (위 brushEngineGroupImage 설명 참고) */
              const mergeGroups = new Map<string, Piece[]>();
              let run: Piece[] = [];
              const flush = () => {
                if (run.length > 1) run.forEach((piece) => mergeGroups.set(piece.id, run));
                run = [];
              };
              page.pieces.forEach((piece) => {
                if (run.length && canMergeBrushPieces(run[run.length - 1], piece)) run.push(piece);
                else { flush(); run = [piece]; }
              });
              flush();
              return page.pieces.map((p) => {
              const pageScale = Math.min(1, PAPER_WIDTH / page.height);
              const pageOffsetX = (PAPER_WIDTH - PAPER_WIDTH * pageScale) / 2;
              const layerId = p.layerId ?? DEFAULT_LAYER_ID;
              const layerIndex = pageLayers.findIndex((layer) => layer.id === layerId);
              const layer = pageLayers[layerIndex] ?? pageLayers[0];
              if (!layer.visible) return null;
              const layerZIndex = Math.max(0, layerIndex) * (page.pieces.length + 1) + page.pieces.indexOf(p) + 1;
              const textureSeed = Array.from(p.id).reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) >>> 0, 7) % 10000;
              const inkPoints = p.points ?? [];
              const inkCenterline = inkPoints.map(([x, y]) => `${x},${y}`).join(" ");
              const smoothInkCenterline = makeSmoothCenterlinePath(inkPoints);
              const usesPressureOutline = p.pressureSensitive && ["pen", "pencil"].includes(p.style);
              const inkOutline = p.kind !== "ink" || !usesPressureOutline
                ? []
                : getStroke(inkPoints, {
                    size: p.size,
                    thinning: p.pressureSensitive ? (p.style === "pencil" ? 0.72 : 0.62) : 0,
                    smoothing: 0.88,
                    // Streamline trails the pointer; zero keeps the saved
                    // stroke aligned with the live stroke.
                    streamline: 0,
                    simulatePressure: false,
                    last: true,
                    start: { cap: true, taper: false },
                    end: { cap: true, taper: false },
                  });
              const inkPath = makeSmoothStrokePath(inkOutline);
              const isWash = p.style === "watercolor";
              const displayScale = (paperWidth || PAPER_WIDTH) / PAPER_WIDTH * pageScale;
              const mergeGroup = mergeGroups.get(p.id);
              const isMergeLeader = !!mergeGroup && mergeGroup[mergeGroup.length - 1].id === p.id;
              const customBrush = mergeGroup
                ? (isMergeLeader ? brushEngineGroupImage(mergeGroup, displayScale) : brushEngineImage(p, displayScale))
                : brushEngineImage(p, displayScale);
              const customBrushHidden = !!mergeGroup && !isMergeLeader;
              return p.kind === "ink" ? (
                <svg
                  key={p.id}
                  className="diary-ink"
                  viewBox={`0 0 ${p.targetId ? p.w : PAPER_WIDTH} ${p.targetId ? p.h : page.height}`}
                  style={(() => {
                    const target = p.targetId
                      ? page.pieces.find((item) => item.id === p.targetId)
                      : undefined;
                    return target
                      ? {
                          left: `${(target.x * pageScale + pageOffsetX) / 9}%`,
                          top: `${(target.y * pageScale) / 9}%`,
                          width: `${(target.w * pageScale) / 9}%`,
                          height: `${(target.h * pageScale) / 9}%`,
                          zIndex: layerZIndex,
                        }
                      : {
                          left: `${pageOffsetX / 9}%`,
                          top: 0,
                          width: `${pageScale * 100}%`,
                          height: "100%",
                          zIndex: layerZIndex,
                        };
                  })()}
                >
                  {(p.erasures?.length || p.style === "pastel" || (isWash && !customBrush)) && <defs>
                    {!!p.erasures?.length && <mask id={`diary-erase-mask-${p.id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={p.targetId ? p.w : PAPER_WIDTH} height={p.targetId ? p.h : page.height}>
                      <rect x="0" y="0" width={p.targetId ? p.w : PAPER_WIDTH} height={p.targetId ? p.h : page.height} fill="white" />
                      {p.erasures.filter((erasure) => erasure.points?.length).map((erasure) => erasure.points.length === 1
                        ? <circle key={erasure.id} cx={erasure.points[0][0]} cy={erasure.points[0][1]} r={erasure.radius} fill="black" />
                        : <polyline key={erasure.id} points={erasure.points.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="black" strokeWidth={erasure.radius * 2} strokeLinecap="round" strokeLinejoin="round" />)}
                    </mask>}
                    {p.style === "fluff" && <filter id={`diary-fluff-${p.id}`} x="-35%" y="-35%" width="170%" height="170%" colorInterpolationFilters="sRGB">
                      {/* 솜털 브러시는 가운데를 비우지 않고 가장자리만 부드럽게 흔든다. / Keep the stroke solid and soften only its edge; a cutout creates a hollow cloud outline. */}
                      <feTurbulence type="fractalNoise" baseFrequency="0.18 0.24" numOctaves="2" seed={textureSeed} result="soft-fiber" />
                      <feDisplacementMap in="SourceGraphic" in2="soft-fiber" scale={Math.max(2, p.size * 0.7)} xChannelSelector="R" yChannelSelector="G" />
                    </filter>}
                    {p.style === "3dbrush" && <filter id={`diary-3d-${p.id}`} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
                      <feGaussianBlur in="SourceAlpha" stdDeviation={Math.max(0.5, p.size * 0.16)} result="tube-shadow-blur" />
                      <feOffset in="tube-shadow-blur" dx="0" dy={Math.max(0.5, p.size * 0.18)} result="tube-shadow-offset" />
                      <feFlood floodColor="#25202a" floodOpacity="0.32" result="tube-shadow-color" />
                      <feComposite in="tube-shadow-color" in2="tube-shadow-offset" operator="in" result="tube-shadow" />
                      <feMerge><feMergeNode in="tube-shadow" /><feMergeNode in="SourceGraphic" /></feMerge>
                    </filter>}
                    {p.style === "pencil" && <filter id={`diary-pencil-${p.id}`} x="-18%" y="-18%" width="136%" height="136%" colorInterpolationFilters="sRGB">
                      <feTurbulence type="fractalNoise" baseFrequency="0.32 0.44" numOctaves="4" seed={textureSeed + 11} result="graphite-grain" />
                      <feDisplacementMap in="SourceGraphic" in2="graphite-grain" scale={Math.max(0.3, p.size * 0.07)} xChannelSelector="R" yChannelSelector="G" result="graphite-edge" />
                      <feColorMatrix in="graphite-grain" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.7 0 0 0 -0.72" result="paper-tooth-mask" />
                      <feComposite in="graphite-edge" in2="paper-tooth-mask" operator="in" />
                    </filter>}
                    {isWash && <filter id={`diary-watercolor-${p.id}`} x="-18%" y="-18%" width="136%" height="136%" colorInterpolationFilters="sRGB">
                      <feTurbulence type="fractalNoise" baseFrequency="0.24 0.34" numOctaves="4" seed={textureSeed + 23} result="pigment-grain" />
                      <feDisplacementMap in="SourceGraphic" in2="pigment-grain" scale={Math.max(0.45, p.size * 0.11)} xChannelSelector="R" yChannelSelector="G" result="soft-edge" />
                      <feGaussianBlur in="soft-edge" stdDeviation={Math.max(0.1, p.size * 0.004)} result="soft-wash" />
                      <feColorMatrix in="pigment-grain" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.1 0 0 0 -0.12" result="paper-grain-mask" />
                      <feComposite in="soft-wash" in2="paper-grain-mask" operator="in" />
                    </filter>}
                    {p.style === "pastel" && <filter id={`diary-crayon-${p.id}`} x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
                      <feTurbulence type="fractalNoise" baseFrequency="0.32 0.46" numOctaves="4" seed={textureSeed + 37} result="paper-tooth" />
                      <feDisplacementMap in="SourceGraphic" in2="paper-tooth" scale={Math.max(0.35, p.size * 0.085)} xChannelSelector="R" yChannelSelector="G" result="wax-edge" />
                      <feColorMatrix in="paper-tooth" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.7 0 0 0 -0.72" result="tooth-mask" />
                      <feComposite in="wax-edge" in2="tooth-mask" operator="in" />
                    </filter>}
                  </defs>}
                  <g mask={p.erasures?.length ? `url(#diary-erase-mask-${p.id})` : undefined}>
                  {customBrush ? <image href={customBrush} opacity={customBrushHidden ? 0 : undefined} x="0" y="0" width={p.targetId ? p.w : PAPER_WIDTH} height={p.targetId ? p.h : page.height} preserveAspectRatio="none" style={{ pointerEvents: tool === "eraser" && eraserMode !== "area" ? "visiblePainted" : "none" }} onPointerDown={(event) => eraseInkPointer(event, p)} /> : (p.style === "highlighter" || p.style === "straight") ? (
                    p.style === "straight" ? <polyline
                      points={inkCenterline}
                      stroke={p.color}
                      strokeWidth={p.size * 2.25}
                      opacity={p.opacity ?? 1}
                      fill="none"
                      strokeLinecap={p.cap ?? "round"}
                      strokeLinejoin="round"
                      style={{ mixBlendMode: "multiply", pointerEvents: tool === "eraser" && eraserMode !== "area" ? "stroke" : "none", cursor: tool === "eraser" ? "crosshair" : "inherit" }}
                      onPointerDown={(e) => eraseInkPointer(e, p)}
                    /> : <path
                      d={makeHighlighterPath(inkPoints, p.size * 2.25)}
                      stroke={p.color}
                      strokeWidth={p.size * 2.25}
                      opacity={p.opacity ?? 1}
                      fill="none"
                      strokeLinecap={p.cap ?? "round"}
                      strokeLinejoin="round"
                      style={{ mixBlendMode: "multiply", pointerEvents: tool === "eraser" && eraserMode !== "area" ? "stroke" : "none", cursor: tool === "eraser" ? "crosshair" : "inherit" }}
                      onPointerDown={(e) => eraseInkPointer(e, p)}
                    />
                  ) : <>
                    {isWash && !customBrush && <path d={smoothInkCenterline} fill="none" stroke={p.color} strokeWidth={p.size} strokeLinecap={p.cap ?? "round"} strokeLinejoin="round" opacity={(p.opacity ?? 1) * 0.22} filter={`url(#diary-watercolor-${p.id})`} style={{ mixBlendMode: "multiply" }} />}
                    {p.style === "pastel" && <path d={smoothInkCenterline} fill="none" stroke={p.color} strokeWidth={p.size * 1.08} strokeLinecap={p.cap ?? "round"} strokeLinejoin="round" opacity="0.4" />}
                    {p.style === "pencil" && <path d={smoothInkCenterline} fill="none" stroke={p.color} strokeWidth={p.size} strokeLinecap={p.cap ?? "round"} strokeLinejoin="round" opacity="0.35" />}
                    {usesPressureOutline ? <path
                      d={inkPath}
                      fill={p.color}
                      opacity={p.opacity ?? 1}
                      filter={p.style === "pencil" ? `url(#diary-pencil-${p.id})` : undefined}
                      style={{ pointerEvents: tool === "eraser" && eraserMode !== "area" ? "visiblePainted" : "none", cursor: tool === "eraser" ? "crosshair" : "inherit" }}
                      onPointerDown={(e) => eraseInkPointer(e, p)}
                    /> : <path
                      d={smoothInkCenterline}
                      fill="none"
                      stroke={p.color}
                      strokeWidth={p.size * (p.style === "pastel" ? 1.08 : 1)}
                      strokeLinecap={p.cap ?? "round"}
                      strokeLinejoin="round"
                      opacity={p.opacity ?? 1}
                      filter={isWash && !customBrush ? `url(#diary-watercolor-${p.id})` : p.style === "pastel" ? `url(#diary-crayon-${p.id})` : p.style === "pencil" ? `url(#diary-pencil-${p.id})` : undefined}
                      style={{ ...(isWash && !customBrush ? { mixBlendMode: "multiply" as const } : {}), pointerEvents: tool === "eraser" && eraserMode !== "area" ? "stroke" : "none", cursor: tool === "eraser" ? "crosshair" : "inherit" }}
                      onPointerDown={(e) => eraseInkPointer(e, p)}
                    />}
                  </>}
                  </g>
                  <title>{p.style}</title>
                </svg>
              ) : (
                <article
                  key={p.id}
                  className={`diary-piece diary-piece--${p.kind} style-${p.style} ${selected === p.id || multiSelected.includes(p.id) ? "is-selected" : ""} ${multiSelected.includes(p.id) ? "is-multi-selected" : ""}`}
                  style={{
                    left: `${(p.x * pageScale + pageOffsetX) / 9}%`,
                    top: `${(p.y * pageScale) / 9}%`,
                    width: `${(p.w * pageScale) / 9}%`,
                    height: `${(p.h * pageScale) / 9}%`,
                    transform: `rotate(${p.rotation}deg)`,
                    color: p.color,
                    background: p.background,
                    "--diary-piece-surface": p.background,
                    fontSize: `${p.size / 9}cqw`,
                    zIndex: layerZIndex,
                    pointerEvents: tool === "select" ? "auto" : "none",
                  } as CSSProperties}
                  onPointerDown={(e) => startPiecePress(e, p)}
                  onPointerMove={trackPiecePress}
                  onPointerUp={cancelPiecePress}
                  onPointerCancel={cancelPiecePress}
                  onContextMenu={(e) => e.preventDefault()}
                  tabIndex={0}
                  aria-label={`Select ${labels[p.kind]}`}
                  onFocus={(e) => {
                    if (e.target === e.currentTarget) setSelected(p.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || p.locked) return;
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
                      removePiece(p.id);
                      setSelected(null);
                    }
                  }}
                >
                  {renderPiece(p)}
                  {arrangeMode && multiSelected.includes(p.id) && (
                    <span className="diary-selection-mark" aria-hidden="true">
                      <Check />
                    </span>
                  )}
                  {selected === p.id && !p.locked && (
                    <button
                      className="diary-piece-resize"
                      aria-label="Resize"
                      onPointerDown={(e) => begin(e, p, "resize")}
                    />
                  )}
                </article>
              );
            });
            })()}
          </div>
        </div>
        {layersOpen && (
          <div className="diary-sticker-tray diary-layer-tray">
            <header>
              <strong>Layers · top is front</strong>
              <button onClick={addDiaryLayer} aria-label="Add layer" title="Add layer"><Plus /></button>
              <button onClick={() => setLayersOpen(false)}>Close</button>
            </header>
            <div className="diary-layer-list">
              {[...pageLayers].reverse().map((layer, reversedIndex) => {
                const index = pageLayers.length - reversedIndex - 1;
                const pieceCount = page.pieces.filter(
                  (piece) => (piece.layerId ?? DEFAULT_LAYER_ID) === layer.id,
                ).length;
                return (
                  <div key={layer.id} className={`diary-layer-row ${activeLayer.id === layer.id ? "is-active" : ""}`}>
                    <button
                      className="diary-layer-select"
                      aria-pressed={activeLayer.id === layer.id}
                      onClick={() => setActiveLayerId(layer.id)}
                    >
                      <span className="diary-layer-position">{index + 1}</span>
                      <span>{layer.name}</span>
                      <small>{pieceCount}</small>
                    </button>
                    <div className="diary-layer-actions">
                      <button aria-label={layer.visible ? "Hide layer" : "Show layer"} title={layer.visible ? "Hide" : "Show"} onClick={() => updateDiaryLayer(layer.id, { visible: !layer.visible })}>
                        {layer.visible ? <Eye /> : <EyeOff />}
                      </button>
                      <button aria-label={layer.locked ? "Unlock layer" : "Lock layer"} title={layer.locked ? "Unlock" : "Lock"} onClick={() => updateDiaryLayer(layer.id, { locked: !layer.locked })}>
                        {layer.locked ? <Lock /> : <Unlock />}
                      </button>
                      <button aria-label="Bring forward" title="Forward" disabled={index === pageLayers.length - 1} onClick={() => moveDiaryLayer(layer.id, 1)}><ArrowUp /></button>
                      <button aria-label="Send backward" title="Backward" disabled={index === 0} onClick={() => moveDiaryLayer(layer.id, -1)}><ArrowDown /></button>
                      <button aria-label="Delete layer" title="Delete" disabled={pageLayers.length <= 1} onClick={() => deleteDiaryLayer(layer.id)}><Trash2 /></button>
                    </div>
                  </div>
                );
              })}
            </div>
            <small>New drawings and widgets go on the selected layer.</small>
          </div>
        )}
        {stickerShelf && (
          <div className="diary-sticker-tray">
            <header>
              <strong>My stickers</strong>
              <button onClick={() => setStickerShelf(false)}>Close</button>
            </header>
            <div>
              {[...stickers]
                .sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite))
                .map((p) => (
                  <div key={p.id}>
                    <button
                      onClick={() => {
                        const copy = { ...p, id: uid(), x: 80, y: 100 };
                        commit({ ...page, pieces: [...page.pieces, copy] });
                        setStickerShelf(false);
                      }}
                    >
                      <img src={p.src} alt={p.text} />
                    </button>
                    <button
                      aria-label="Favorite"
                      onClick={() =>
                        setStickers((items) =>
                          items.map((item) =>
                            item.id === p.id
                              ? { ...item, favorite: !item.favorite }
                              : item,
                          ),
                        )
                      }
                    >
                      {p.favorite ? "★" : "☆"}
                    </button>
                    <button
                      aria-label="Delete sticker"
                      onClick={() =>
                        setStickers((items) =>
                          items.filter((item) => item.id !== p.id),
                        )
                      }
                    >
                      Delete
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
        {tray && (
          <div className="diary-sticker-tray diary-widget-tray">
            <header>
              <strong>Widgets</strong>
              <button onClick={() => setTray(false)} aria-label="Close stickers">
                <X />
              </button>
            </header>
            <div>
              {stickerKinds
                .filter((kind) => view === "day" || kind !== "study")
                .map((kind) => (
                <button
                  key={kind}
                  onClick={() => {
                    if (kind === "photo") {
                      setTray(false);
                      pickImage();
                    } else {
                      add(kind);
                      setTray(false);
                    }
                  }}
                >
                  <span>
                    {kind === "photo" ? (
                      <ImagePlus />
                    ) : kind === "music" ? (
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
          </div>
        )}
        <div
          ref={(node) => {
            if (node) setToolMounts((current) => current.bottom ? current : { ...current, bottom: node });
          }}
          className={`diary-tool-mount diary-tool-mount--bottom${toolDock === "bottom" ? " is-active" : ""}`}
        />
        {toolMounts[toolDock] && createPortal(<div className="diary-tools-shell">
          {toolPopover && (
            <div className={`diary-tool-popover diary-${toolPopover}-popover`} role="group" aria-label={`${toolPopover} settings`}>
              <div className="diary-popover-head">
                <strong aria-hidden="true">
                  {toolPopover === "pen" ? <Pencil /> : toolPopover === "highlighter" ? <Highlighter /> : toolPopover === "brush" ? <Brush /> : toolPopover === "effects" ? <WandSparkles /> : toolPopover === "eraser" ? <Eraser /> : <SlidersHorizontal />}
                </strong>
                <button aria-label="Close settings" onClick={() => setToolPopover(null)}><X /></button>
              </div>
              {(["pen", "highlighter", "brush", "effects"] as const).includes(toolPopover as "pen" | "highlighter" | "brush" | "effects") && (
                <>
                  <div className="diary-brush-types">
                    {(toolPopover === "pen"
                      ? [["pen", PenTool, "Pen"], ["pencil", Pencil, "Pencil"]] as const
                      : toolPopover === "highlighter"
                      ? [["highlighter", Highlighter, "Freehand highlighter"], ["straight", Minus, "Straight highlighter"]] as const
                        : toolPopover === "brush"
                          ? [["crayon", Brush, "Crayon"], ["watercolor", Droplets, "Watercolor brush"]] as const
                          : [["fluff", Cloud, "Cloud brush"], ["fluffy", Brush, "fluffy"], ["puffy", Cloud, "Puffy shadow"], ["outline", PencilLine, "Outline marker"]] as const
                    ).map(([type, Icon, label]) => (
                      <button
                        key={type}
                        aria-label={label}
                        title={label}
                        aria-pressed={brushType === type}
                        onClick={() => {
                          chooseBrushType(type);
                          setTool("pen");
                        }}
                      ><Icon /></button>
                    ))}
                    {/* 선 끝 모양(둥글게 O / 네모 ㅁ)은 펜·형광펜에서만 쓰며, 펜 종류 줄 오른쪽에 둔다.
                        예전엔 아래 크기 줄 끝에 있어서 휴대폰에서 줄이 길어져 옆 버튼이 가려졌다.
                        세로 구분선은 widgets/diary-workspace.css 의 .diary-brush-types-divider. */}
                    {(toolPopover === "pen" || toolPopover === "highlighter") && <>
                      <span className="diary-brush-types-divider" aria-hidden="true" />
                      <button aria-label="Round cap" title="Round cap" aria-pressed={cap === "round"} onClick={() => setCap("round")}><Circle /></button>
                      <button aria-label="Square cap" title="Square cap" aria-pressed={cap === "butt"} onClick={() => setCap("butt")}><Square /></button>
                    </>}
                  </div>
                  {toolPopover === "effects" && (brushType === "fluff" || brushType === "fluffy" || brushType === "outline") && (
                    <div className="diary-brush-colors">
                      <div className="diary-brush-color-control">
                        <span>Outline color</span>
                        <button type="button" className="diary-brush-color-chip" aria-label="Open outline color palette" title="Choose outline color" onClick={() => openBrushColorPicker("border")}><i style={{ backgroundColor: activeCustomBrushSettings.borderColor }} /></button>
                      </div>
                      <div className="diary-brush-color-control">
                        <span>Fill color</span>
                        <button type="button" className="diary-brush-color-chip" aria-label="Open fill color palette" title="Choose fill color" disabled={activeCustomBrushSettings.fillTransparent} onClick={() => openBrushColorPicker("fill")}><i style={{ backgroundColor: activeCustomBrushSettings.fillColor }} /></button>
                      </div>
                      <label className="diary-brush-transparent"><input type="checkbox" checked={activeCustomBrushSettings.fillTransparent} onChange={(event) => updateCustomBrushSettings(activeCustomBrushStyle, { fillTransparent: event.target.checked })} /> Transparent fill</label>
                      <label className="diary-brush-border-width"><span>Outline width</span><input type="range" min="0" max="24" step="0.5" value={activeCustomBrushSettings.borderWidth} onChange={(event) => updateCustomBrushSettings(activeCustomBrushStyle, { borderWidth: Number(event.target.value) })} /></label>
                      <output>{activeCustomBrushSettings.borderWidth}px</output>
                    </div>
                  )}
                  <div className="diary-brush-options">
                    {/* 크기 동그라미 3칸. 누르면 그 칸이 선택되고, 그 칸에 저장된 크기로 그린다.
                        점 크기는 값에 비례: 1px → 3px 점, 140px → 24px 점 (제곱근 비율이라 작은 값 차이도 보인다). */}
                    {sizePresets.map((size, index) => {
                      const sizePresetDot = Math.round(3 + 21 * Math.sqrt(Math.max(0, Math.min(139, size - 1)) / 139));
                      return (
                        <button key={index} aria-label={`Size ${size}px`} title={`${size}px`} aria-pressed={sizePresetIndex === index} onClick={() => setSizePresetIndex(index)}>
                          <i style={{ width: sizePresetDot, height: sizePresetDot }} />
                        </button>
                      );
                    })}
                    <input aria-label="Pen size" title="Size" type="range" min="1" max="140" value={brush} onChange={(event) => changeBrushSize(Number(event.target.value))} />
                    <output className="diary-brush-size-value">{brush}px</output>
                    {toolPopover !== "highlighter" && !(toolPopover === "brush" && brushType === "crayon") && (
                      <button aria-label="Pressure" title="Pressure" aria-pressed={pressure} onClick={() => setPressure(!pressure)}><PencilLine /></button>
                    )}
                    {toolPopover !== "pen" && (
                      <input aria-label={toolPopover === "brush" ? "Brush opacity" : toolPopover === "effects" ? "Effect opacity" : "Highlighter opacity"} title="Opacity" type="range" min="0.05" max="1" step="0.05" value={toolPopover === "highlighter" ? highlighterOpacity : opacity} onChange={(event) => (toolPopover === "highlighter" ? setHighlighterOpacity : setOpacity)(Number(event.target.value))} />
                    )}
                  </div>
                </>
              )}
              {toolPopover === "eraser" && (
                <div className="diary-brush-options">
                  {([
                    ["area", Circle, "Area eraser"],
                    ["stroke", Eraser, "Erase whole stroke"],
                    ["highlight", Highlighter, "Erase highlighter only"],
                  ] as const).map(([mode, Icon, label]) => (
                    <button key={mode} aria-label={label} title={label} aria-pressed={eraserMode === mode} onClick={() => setEraserMode(mode)}><Icon /></button>
                  ))}
                  <input aria-label="Eraser size" title="Size" type="range" min="1" max="140" value={eraserSize} onChange={(event) => setEraserSize(Number(event.target.value))} />
                  <output className="diary-brush-size-value">{eraserSize}px</output>
                </div>
              )}
              {toolPopover === "page" && (
                <div className="diary-page-options">
                  <div className="diary-paper-tones" role="group" aria-label="Paper tone">
                    <button
                      aria-label="Light paper"
                      aria-pressed={!page.dark}
                      style={{ background: "#fffefb" }}
                      onClick={() => commit({ ...page, dark: false, paperColor: undefined })}
                    />
                    <button
                      aria-label="Dark paper"
                      aria-pressed={!!page.dark}
                      style={{ background: "#252627" }}
                      onClick={() => commit({ ...page, dark: true, paperColor: undefined })}
                    />
                  </div>
                  <input aria-label="Widget spacing" title="Widget spacing" type="range" min="0" max="28" step="2" value={page.widgetGap ?? 8} onChange={(event) => commit({ ...page, widgetGap: Number(event.target.value) })} />
                  <input aria-label="Widget corners" title="Widget corners" type="range" min="0" max="36" step="2" value={page.widgetRadius ?? 20} onChange={(event) => commit({ ...page, widgetRadius: Number(event.target.value) })} />
                </div>
              )}
            </div>
          )}
          <div className="diary-tools" role="toolbar" aria-label="Diary tools">
          <div className="diary-tool-row diary-tool-row--actions">
          <button
            className="diary-toolbar-grip"
            aria-label="Move toolbar"
            title="Drag to move the toolbar"
            onPointerDown={startToolDockDrag}
            onPointerMove={moveToolDockDrag}
            onPointerUp={finishToolDockDrag}
            onPointerCancel={() => { toolDragPointer.current = null; }}
          ><Grip /></button>
          <button aria-label={arrangeMode ? "Done arranging" : "Arrange widgets"} aria-pressed={arrangeMode} title={arrangeMode ? "Done arranging" : "Arrange widgets"} onClick={() => {
            setArrangeMode(!arrangeMode);
            if (arrangeMode) { setMultiSelected([]); setSelected(null); }
          }}>{arrangeMode ? <Check /> : <Layers />}</button>
          <button onClick={undo} disabled={!history.length} aria-label="Undo" title="Undo"><Undo2 /></button>
          <button onClick={redo} disabled={!future.length} aria-label="Redo" title="Redo"><Redo2 /></button>
          <i />
          <button aria-pressed={tool === "select"} onClick={() => { setTool("select"); setHandwritingTarget(null); }} aria-label="Select / move" title="Select / move"><MousePointer2 /></button>
          <button onClick={() => add("text")} aria-label="Add text" title="Add text"><Type /></button>
          <button onClick={() => pickImage()} aria-label="Add photo" title="Add photo" disabled={uploading}><ImagePlus /></button>
          <i />
          <div className="diary-tool-modes" role="group" aria-label="Drawing mode">
          <button aria-pressed={tool === "pen" && ["pen", "pencil"].includes(brushType)} aria-expanded={toolPopover === "pen"} onClick={() => {
            const active = tool === "pen" && ["pen", "pencil"].includes(brushType);
            setArrangeMode(false);
            setTool("pen");
            setSelected(null);
            chooseBrushType(["pen", "pencil"].includes(brushType) ? brushType : "pen");
            setToolPopover(active ? (toolPopover === "pen" ? null : "pen") : null);
          }} aria-label="Pen" title="Pen">
            <Pencil />
          </button>
          <button aria-pressed={tool === "pen" && ["highlighter", "straight"].includes(brushType)} aria-expanded={toolPopover === "highlighter"} onClick={() => {
            const active = tool === "pen" && ["highlighter", "straight"].includes(brushType);
            setArrangeMode(false);
            setTool("pen");
            setSelected(null);
            chooseBrushType(["highlighter", "straight"].includes(brushType) ? brushType : "highlighter");
            setToolPopover(active ? (toolPopover === "highlighter" ? null : "highlighter") : null);
          }} aria-label="Highlighter" title="Highlighter">
            <Highlighter />
          </button>
          <button aria-pressed={tool === "pen" && ["crayon", "watercolor", "pastel"].includes(brushType)} aria-expanded={toolPopover === "brush"} onClick={() => {
            const active = tool === "pen" && ["crayon", "watercolor", "pastel"].includes(brushType);
            setArrangeMode(false);
            setTool("pen");
            setSelected(null);
            chooseBrushType(["crayon", "watercolor", "pastel"].includes(brushType) ? brushType : "crayon");
            setToolPopover(active ? (toolPopover === "brush" ? null : "brush") : null);
          }} aria-label="Brush" title="Brush">
            <Brush />
          </button>
          <button aria-pressed={tool === "pen" && ["fluff", "fluffy", "puffy", "outline", "3dbrush"].includes(brushType)} aria-expanded={toolPopover === "effects"} onClick={() => {
            const active = tool === "pen" && ["fluff", "fluffy", "puffy", "outline", "3dbrush"].includes(brushType);
            setArrangeMode(false);
            setTool("pen");
            setSelected(null);
            chooseBrushType(["fluff", "fluffy", "puffy", "outline", "3dbrush"].includes(brushType) ? brushType : "fluff");
            setToolPopover(active ? (toolPopover === "effects" ? null : "effects") : "effects");
          }} aria-label="Effect brush" title="Effect brush">
            <WandSparkles />
          </button>
          </div>
          <button aria-pressed={tool === "eraser"} aria-expanded={toolPopover === "eraser"} onClick={() => {
            setArrangeMode(false);
            setTool("eraser");
            setSelected(null);
            setToolPopover(toolPopover === "eraser" ? null : "eraser");
          }} aria-label="Eraser" title="Eraser"><Eraser /></button>
          </div>
          <div className="diary-tool-row diary-tool-row--colors">
          <div className="diary-quick-colors" role="group" aria-label="Quick colors">
            {swatches.map((swatch, index) => <button key={index} aria-label={`Color ${swatch}`} title="Choose drawing color" aria-pressed={swatch.toLowerCase() === color.toLowerCase()} style={{ backgroundColor: swatch, "--diary-swatch-color": swatch } as CSSProperties} onClick={() => {
              setSelectedSwatchIndex(index);
              setActiveBrushColor(swatch);
            }} />)}
            {/* 칩 테두리 강조(aria-pressed)는 "지금 펜 색과 같은 칩"이다. 예전엔 마지막에 누른 칩
                번호를 따라가서, 붓을 바꿔 펜 색이 달라져도 엉뚱한 칩이 강조돼 있었다. */}
          </div>
          {/* 색 바꾸기 버튼은 하나만 둔다.
              예전엔 팔레트 버튼이 둘이었다: "Edit selected swatch"(칩 색 바꿈)와
              "Pick a color"(지금 펜 색만 바꿈, 칩 줄은 그대로). 둘 다 팔레트 아이콘이라
              대부분 오른쪽(색 점 있는) 버튼을 눌렀고, 그러면 펜 색만 바뀌고 위 색 칩 줄은
              그대로라 "색 바꿨는데 적용이 안 된다"로 보였다(실기기 피드백).
              이제 이 버튼은 지금 고른 칩(selectedSwatchIndex)의 색을 바꾸고, 같은 색으로
              펜 색도 바꾼다(Apply 처리: 아래 diary-color-picker-actions 의 숫자 pickerTarget 분기).
              버튼 안 작은 점은 지금 펜 색. */}
          <button className="diary-current-color-picker" aria-label="Change selected color" title="Change selected color" aria-expanded={pickerTarget === selectedSwatchIndex} onClick={() => {
            setColorBeforeEdit(color);
            setColorDraft(color);
            setPickerTarget(selectedSwatchIndex);
          }}><Palette /><i style={{ backgroundColor: color }} /></button>
          <button aria-expanded={toolPopover === "page"} onClick={() => setToolPopover(toolPopover === "page" ? null : "page")} aria-label="Paper and widget settings" title="Paper and widget settings"><SlidersHorizontal /></button>
          <button onClick={() => setStickerShelf(!stickerShelf)} aria-label="Saved stickers" title="Saved stickers"><Star /></button>
          <button onClick={() => setLayersOpen(!layersOpen)} aria-label="Layers" title="Layers"><Layers /></button>
          <button
            aria-pressed={zoomLocked}
            aria-label={zoomLocked ? "Unlock zoom" : "Lock zoom"}
            title={zoomLocked ? "Unlock zoom" : "Lock zoom"}
            onClick={() => setZoomLocked((locked) => !locked)}
          >{zoomLocked ? <Lock /> : <Unlock />}</button>
          <label className="diary-zoom-control">
            <span>{zoom}%</span>
            <input aria-label="Canvas zoom" type="range" min="40" max="300" step="1" value={zoom} disabled={zoomIsLocked} onChange={(event) => setZoom(Number(event.target.value))} />
          </label>
          </div>
          </div>
          {pickerTarget !== null && <div className="diary-palette-editor diary-custom-color-picker" role="group" aria-label="Choose color">
            <div className="diary-palette-editor-head"><strong>{pickerTarget === "current" ? "Choose color" : pickerTarget === "border" ? "Edit outline color" : pickerTarget === "fill" ? "Edit fill color" : `Edit swatch ${pickerTarget + 1}`}</strong>{typeof pickerTarget === "number" && <button aria-label="Restore default palette" title="Restore default palette" onClick={() => {
              setSwatches(defaultSwatches);
              setColorDraft(defaultSwatches[pickerTarget]);
              setColor(defaultSwatches[selectedSwatchIndex]);
            }}><Undo2 /></button>}<button aria-label="Close" onClick={() => setPickerTarget(null)}><X /></button></div>
            <div className="diary-color-compare" aria-label="Previous vs. selected color">
              <div className="diary-color-compare-item">
                <span>Previous</span>
                <i style={{ backgroundColor: colorBeforeEdit }} />
                <code>{colorBeforeEdit.toUpperCase()}</code>
              </div>
              <div className="diary-color-compare-item">
                <span>Selected</span>
                <i style={{ backgroundColor: /^#[\da-f]{6}$/i.test(colorDraft) ? colorDraft : "transparent" }} />
                {/* Selected 의 6자리 코드는 바로 고칠 수 있는 입력칸이다 ("6색 코드 누르면 바꿀 수 있게" 요청).
                    - 예전엔 아래에 따로 HEX 줄이 있었는데 같은 값을 두 번 보여 줘서 이 칸으로 합쳤다.
                    - # 없이 쳐도 앞에 붙여 주고, 7글자(#RRGGBB)까지만 받는다.
                    - 6자리가 다 맞아야 미리보기 네모·Apply 가 반응한다 (위 <i>, 아래 Apply 의 정규식 검사).
                    - 대문자 표시와 글자 크기는 widgets/diary-workspace.css 의 .diary-color-compare-item > input. */}
                <input className="diary-color-hex-input" value={colorDraft} aria-label="HEX color code" maxLength={7} spellCheck={false} autoCapitalize="characters" autoComplete="off" onFocus={(event) => event.currentTarget.select()} onChange={(event) => {
                  const typed = event.target.value.trim();
                  setColorDraft((typed.startsWith("#") ? typed : `#${typed}`).slice(0, 7));
                }} />
              </div>
            </div>
            <div className="diary-mobile-palette-swatches" role="group" aria-label="Quick colors">
              {swatches.map((swatch, index) => <button type="button" key={index} aria-label={`Quick color ${swatch}`} title={swatch} onClick={() => setColorDraft(swatch)}><i style={{ backgroundColor: swatch }} /></button>)}
            </div>
            {(() => {
              const { h, s, v } = hexToHsv(/^#[\da-f]{6}$/i.test(colorDraft) ? colorDraft : "#ec768f");
              /* 색 견본 격자: 한 줄 12칸 × 12줄 = 144색.
                 - 열(가로) = 색상. 예전엔 36° 간격 10칸이라 순수 노랑(60° 근처)이 빠지고 연두빛 노랑만 있었다
                   ("노랑이 없다" 피드백). 사람 눈에 구분이 잘 되도록 빨강~주황~노랑 쪽은 촘촘하게,
                   초록~파랑 쪽은 넓게 골랐다 (빨강·주홍·주황·호박·노랑·연두·초록·청록·하늘·파랑·보라·분홍).
                 - 행(세로) = 톤. 맨 윗줄은 흰색→검정 회색 12단계, 그 아래는
                   아주 연한 파스텔 → 파스텔 → 밝은색 → 선명한 원색 → 진한색 → 어두운색 → 차분한(탁한) 색 순서.
                 - 열 수(12)는 widgets/diary-workspace.css 의 .diary-color-grid grid-template-columns 와 맞춰야 한다. */
              const gridHues = [0, 18, 32, 46, 57, 85, 130, 170, 200, 228, 268, 322];
              const gridTones: Array<[number, number]> = [
                [0.1, 1], [0.22, 1], [0.38, 1], [0.56, 1], [0.76, 1], [1, 1],
                [1, 0.84], [0.95, 0.66], [0.9, 0.48], [0.85, 0.32], [0.32, 0.78], [0.38, 0.52],
              ];
              const gridColors = [
                ...gridHues.map((_, column) => hsvToHex(0, 0, 1 - column / (gridHues.length - 1))),
                ...gridTones.flatMap(([toneSaturation, toneValue]) => gridHues.map((gridHue) => hsvToHex(gridHue, toneSaturation, toneValue))),
              ];
              /* 슬라이더(상태바) 세 개: 색상(H)·채도(S)·밝기(V) 를 자유롭게 고른다.
                 - 막대 바탕 그라데이션은 지금 고른 색에 따라 바뀌므로 여기서 계산해 --diary-slider-track 으로 넘기고,
                   실제로 칠하는 규칙은 themes/widgets/diary-workspace.css 의 .diary-color-slider input 에 있다.
                 - 색상 막대는 무지개 고정이라 테마 파일에서 직접 그린다 (.diary-color-slider[data-kind="hue"]). */
              const saturationTrack = `linear-gradient(90deg, ${hsvToHex(h, 0, v)}, ${hsvToHex(h, 1, v)})`;
              const valueTrack = `linear-gradient(90deg, #000000, ${hsvToHex(h, s, 1)})`;
              const pickAt = (event: ReactPointerEvent<HTMLDivElement>) => {
                const bounds = event.currentTarget.getBoundingClientRect();
                const saturation = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
                const value = 1 - Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
                setColorDraft(hsvToHex(h, saturation, value));
              };
              return <>
                <div className="diary-color-field" style={{ backgroundColor: `hsl(${h} 100% 50%)` }} onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pickAt(event);
                }} onPointerMove={(event) => { if (event.buttons !== 0) pickAt(event); }}><i style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%` }} /></div>
                <div className="diary-color-sliders">
                  <label className="diary-color-slider" data-kind="hue"><span>Hue</span><input aria-label="Hue" type="range" min="0" max="359" value={Math.round(h)} onChange={(event) => setColorDraft(hsvToHex(Number(event.target.value), s, v))} /></label>
                  <label className="diary-color-slider" data-kind="saturation" style={{ "--diary-slider-track": saturationTrack } as CSSProperties}><span>Sat</span><input aria-label="Saturation" type="range" min="0" max="100" value={Math.round(s * 100)} onChange={(event) => setColorDraft(hsvToHex(h, Number(event.target.value) / 100, v))} /></label>
                  <label className="diary-color-slider" data-kind="value" style={{ "--diary-slider-track": valueTrack } as CSSProperties}><span>Light</span><input aria-label="Brightness" type="range" min="0" max="100" value={Math.round(v * 100)} onChange={(event) => setColorDraft(hsvToHex(h, s, Number(event.target.value) / 100))} /></label>
                </div>
                <div className="diary-color-grid" role="group" aria-label="Color palette">
                  {gridColors.map((gridColor, index) => <button key={index} aria-label={`Color ${gridColor}`} aria-pressed={colorDraft.toLowerCase() === gridColor.toLowerCase()} style={{ "--diary-picker-color": gridColor } as CSSProperties} onClick={() => setColorDraft(gridColor)} />)}
                </div>
              </>;
            })()}
            <div className="diary-color-picker-actions"><button onClick={() => setPickerTarget(null)}>Cancel</button><button disabled={!/^#[\da-f]{6}$/i.test(colorDraft)} onClick={() => {
              if (!/^#[\da-f]{6}$/i.test(colorDraft)) return;
              if (pickerTarget === "current") {
                setActiveBrushColor(colorDraft);
              } else if (pickerTarget === "border") {
                updateCustomBrushSettings(pickerBrushStyle, { borderColor: colorDraft });
              } else if (pickerTarget === "fill") {
                updateCustomBrushSettings(pickerBrushStyle, { fillColor: colorDraft });
              } else {
                setSwatches((current) => current.map((value, index) => index === pickerTarget ? colorDraft : value));
                setSelectedSwatchIndex(pickerTarget);
                setActiveBrushColor(colorDraft);
              }
              setPickerTarget(null);
            }}>Apply</button></div>
          </div>}
        </div>, toolMounts[toolDock])}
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
            "Loading photo…"
          ) : error || storageError ? (
            "Check save status"
          ) : (
            <>
              <Check />
              Autosaved
            </>
          )}
        </span>
      </div>
      {active && !arrangeMode && (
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
          <button onClick={() => update({ locked: !active.locked })}>
            {active.locked ? "잠금 해제" : "위치 잠금"}
          </button>
          {active.kind === "habit" && activeHabit && (
            <div className="diary-habit-settings">
              <label>
                시작일
                <input
                  type="date"
                  value={activeHabit.startDate}
                  onChange={(event) =>
                    patchHabitRecord(active.id, {
                      startDate: event.target.value,
                    })
                  }
                />
              </label>
              <label>
                하루 목표 횟수
                <input
                  type="number"
                  min="1"
                  max="99"
                  value={activeHabit.dailyGoal}
                  onChange={(event) =>
                    patchHabitRecord(active.id, {
                      dailyGoal: Math.max(
                        1,
                        Math.min(99, Number(event.target.value) || 1),
                      ),
                    })
                  }
                />
              </label>
              <label>
                진행 기준
                <select
                  value={activeHabit.progressRule}
                  onChange={(event) =>
                    patchHabitRecord(active.id, {
                      progressRule: event.target.value as "goal" | "once",
                    })
                  }
                >
                  <option value="goal">하루 목표 달성</option>
                  <option value="once">1회 이상 실천</option>
                </select>
              </label>
              <label className="diary-habit-color">
                표시 색상
                <input
                  type="color"
                  value={activeHabit.color}
                  onChange={(event) =>
                    patchHabitRecord(active.id, { color: event.target.value })
                  }
                />
              </label>
              <button
                className="diary-habit-delete gd-hit-target"
                onClick={() => deleteHabit(active.id)}
              >
                습관 삭제
              </button>
            </div>
          )}
          <label>
            다른 날짜로 이동
            <input
              type="date"
              onChange={(e) => {
                if (!e.target.value || e.target.value === date) return;
                const target = e.target.value;
                const attachedInk = page.pieces.filter(
                  (piece) => piece.targetId === active.id,
                );
                setHistory((h) => [...h.slice(-29), makeSnapshot()]);
                setFuture([]);
                setBook((current) => ({
                  ...current,
                  [currentPageKey]: {
                    ...page,
                    pieces: page.pieces.filter(
                      (p) => p.id !== active.id && p.targetId !== active.id,
                    ),
                  },
                  [dailyPageKey(target, 0)]: {
                    ...(current[dailyPageKey(target, 0)] ?? blank()),
                    pieces: [
                      ...(current[dailyPageKey(target, 0)]?.pieces ?? []),
                      active,
                      ...attachedInk,
                    ],
                  },
                }));
                setSelected(null);
              }}
            />
          </label>
          {active.src && (
            <button onClick={() => setCropOpen(true)}>
              사진 자르기 / 스티커 만들기
            </button>
          )}
          {active.src && (
            <button
              onClick={() =>
                setStickers((current) => [...current, { ...active, id: uid() }])
              }
            >
              스티커 보관함에 저장
            </button>
          )}
          {active.kind === "dday" && (
            <label>
              목표 날짜
              <input
                type="date"
                value={active.detail}
                onChange={(e) => update({ detail: e.target.value })}
              />
            </label>
          )}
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
          {active.kind === "text" && (
            <button
              onClick={() => {
                if (handwritingTarget === active.id) {
                  setHandwritingTarget(null);
                  setTool("select");
                } else {
                  setHandwritingTarget(active.id);
                  setTool("pen");
                  setSelected(active.id);
                }
              }}
            >
              <Pencil />
              {handwritingTarget === active.id
                ? "손필기 완료"
                : "이 위젯에 손필기"}
            </button>
          )}
          {["music", "place", "video"].includes(active.kind) && (
            <label>
              {active.kind === "music"
                ? "노래 링크"
                : active.kind === "video"
                  ? "YouTube 링크"
                  : "지도 링크"}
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
                  ? ["handwriting", "roundfont", "sans", "serif"]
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
                        roundfont: "둥근 고딕",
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
                removePiece(active.id);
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
