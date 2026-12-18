import { createElement } from "react";
/**
 * Workspace tab icon shared by the desktop/Tauri and mobile-web navigation.
 * 데스크톱(Tauri)과 모바일 웹이 테마별 동일 아이콘 규칙을 사용하도록 연결합니다.
 *
 * Pixel Desk uses public pixel artwork, Mac Core and Pink Retro use emoji,
 * and the remaining themes use Lucide icons. This component changes no tab data.
 */
import {
  BookOpen,
  BriefcaseBusiness,
  FolderOpen,
  HeartPulse,
  House,
  NotebookPen,
} from "lucide-react";
import type { ThemeId } from "../../constants/themes";
import { resolveWorkspaceIconPath } from "../../constants/workspaceIconPaths";
import { getWorkspaceOutlineIcon } from "./workspaceOutlineIcons";

type WorkspaceTabIconProps = {
  tabId: string;
  /** Emoji stored on a custom workspace; known emoji reuse the themed built-in glyph. */
  icon?: string;
  theme: ThemeId;
  mobile?: boolean;
};

/** Persisted choice meaning that this workspace intentionally has no icon. */
export const NO_WORKSPACE_ICON = "__workspace_icon_none__";

const lucideIcons: Record<string, typeof House> = {
  home: House,
  career: BriefcaseBusiness,
  study: BookOpen,
  memo: NotebookPen,
  life: HeartPulse,
};

const macEmoji: Record<string, string> = {
  home: "🏠",
  career: "💼",
  study: "📚",
  memo: "📝",
  life: "🌿",
};

const macMobileEmoji: Record<string, string> = {
  home: "🏠",
  career: "💼",
  study: "📚",
  memo: "📝",
  life: "❤️",
};

const pinkDiaryIcons: Record<string, string> = {
  home: "/pink-icons/isolated/home.png",
  career: "/pink-icons/isolated/career.png",
  study: "/pink-icons/isolated/study.png",
  memo: "/pink-icons/isolated/diary.png",
  diary: "/pink-icons/isolated/diary.png",
  life: "/pink-icons/isolated/life.png",
  calendar: "/pink-icons/isolated/calendar.png",
};

/**
 * Pixel Desk keeps the five built-in workspaces on their matching Win95-style
 * PNGs. These image files are normalized to one transparent canvas so the
 * visible drawing stays centered even when the source art had uneven margins.
 */
const pixelTabIcons: Record<string, string> = {
  home: "/pixel-icons/home.png",
  career: "/pixel-icons/career.png",
  study: "/pixel-icons/study.png",
  memo: "/pixel-icons/diary.png",
  life: "/pixel-icons/life.png",
};

const iconTabIds: Record<string, string> = {
  "🏠": "home",
  "💼": "career",
  "📚": "study",
  "📔": "memo",
  "🌿": "life",
};

export const WorkspaceTabIcon = ({
  tabId,
  icon,
  theme,
  mobile = false,
}: WorkspaceTabIconProps) => {
  if (icon === NO_WORKSPACE_ICON) return null;

  const className = `workspace-theme-icon workspace-theme-icon-${theme}`;
  // Custom tabs select one of the same five icon identities used by built-in tabs.
  const resolvedTabId = lucideIcons[tabId]
    ? tabId
    : iconTabIds[icon ?? ""] ?? tabId;

  // A selected sticker is stored as its stable public asset path. Keep that
  // exact artwork on every theme instead of converting it back to a glyph.
  const artwork = icon ? resolveWorkspaceIconPath(icon) : null;
  if (artwork) {
    return (
      <img
        src={artwork}
        className="workspace-theme-icon workspace-custom-icon"
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    );
  }

  const OutlineIcon = getWorkspaceOutlineIcon(icon);
  if (OutlineIcon) {
    /* 고정된 아이콘 표에서 꺼낸 컴포넌트라 createElement 로 그린다 (렌더 중 새로 만드는 컴포넌트 아님) */
    return createElement(OutlineIcon, { className, "aria-hidden": true });
  }

  if (mobile && (theme === "glass-light" || theme === "milky-frosted" || theme === "glass-dark")) {
    const Icon = lucideIcons[resolvedTabId] ?? House;
    return <Icon className={`${className} workspace-theme-icon-filled`} aria-hidden="true" />;
  }

  /* Mac Core 데스크톱 사이드바: macOS Finder·메일 사이드바처럼 단색 선 아이콘(SF Symbols 대용으로
     Lucide)을 쓴다. 색은 themes/mac-core.css 의 .workspace-theme-icon-mac-core 가 강조색(파랑)으로
     칠한다. 예전에는 컬러 이모지(🏠💼📚)라 macOS 앱처럼 보이지 않았다.
     휴대폰(mobile)은 아래 iOS 이모지 분기를 그대로 쓴다. */
  if (theme === "mac-core" && !mobile) {
    const Icon = lucideIcons[resolvedTabId] ?? House;
    return <Icon className={className} aria-hidden="true" strokeWidth={1.75} />;
  }

  if (theme === "mac-core") {
    const emoji = mobile ? macMobileEmoji[resolvedTabId] : macEmoji[resolvedTabId];
    return (
      <span
        className={`${className}${mobile ? " workspace-theme-icon-ios-emoji" : ""}`}
        aria-hidden="true"
      >
        {emoji ?? "✨"}
      </span>
    );
  }

  if (theme === "retro") {
    return (
      <img
        src={pinkDiaryIcons[resolvedTabId] ?? pinkDiaryIcons.diary}
        className={`${className} pink-diary-tab-icon pink-diary-tab-icon-${resolvedTabId}`}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    );
  }

  if (theme === "pixel-desk") {
    return (
      <img
        src={pixelTabIcons[resolvedTabId] ?? pixelTabIcons.home}
        className={`${className} pixel-tab-icon`}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    );
  }

  const Icon = lucideIcons[resolvedTabId] ?? FolderOpen;
  return <Icon className={className} aria-hidden="true" />;
};
