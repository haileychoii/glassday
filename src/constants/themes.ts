/**
 * ============================================================
 * [Theme Registry] Available Theme Variants + DOM Application
 * ============================================================
 *
 * 화면 연결:
 * - Theme chooser: src/components/settings/SettingsModal.tsx
 * - Root application: src/App.tsx 및 applyTheme 호출부
 * - CSS definitions: src/styles/themes/*.css
 *
 * 실제 Theme Variant:
 * - pastel, glass-light, milky-frosted, glass-dark, aurora, mac-core, pixel-desk, retro
 *
 * 적용 방식:
 * - html/body에 theme-{id} class와 data-theme={id}를 함께 적용한다.
 * - Widget CSS는 공통 token을 사용하고 Theme CSS/override가 값을 교체한다.
 * - glassday-theme-change event는 같은 탭의 theme consumer를 갱신한다.
 *
 * 수정 영향:
 * - ThemeId를 추가하면 option, CSS import, preview, theme-specific override를
 *   모두 함께 확인해야 한다.
 * ============================================================
 */
import {
  applyAppFont,
  getSavedAppFont,
} from "./fonts";

export type ThemeId =
  | "pastel"
  | "glass-light"
  | "milky-frosted"
  | "glass-dark"
  | "aurora"
  | "mac-core"
  | "pixel-desk"
  | "retro";

export type ThemeOption = {
  /** DOM class/data-theme 및 CSS selector와 일치하는 안정적인 theme key. */
  id: ThemeId;
  /** Settings의 Theme Card Primary Text. */
  label: string;
  /** Settings의 Theme Card Secondary Text. */
  description: string;
};

const THEME_STORAGE_KEY = "glassday.theme";

export const themeOptions: ThemeOption[] = [
  {
    id: "pastel",
    label: "Pastel",
    description: "Soft pastel glass dashboard",
  },
  {
    id: "glass-light",
    label: "Glass Light",
    description: "Transparent desktop glass, light mode",
  },
  {
    id: "milky-frosted",
    label: "Milky Frosted",
    description: "Heavy-blur milky frosted glass, light mode",
  },
  {
    id: "glass-dark",
    label: "Glass Dark",
    description: "Transparent desktop glass, dark mode",
  },
  {
    id: "aurora",
    label: "Aurora",
    description: "Deeper holographic night glass with aurora tint",
  },
  {
    id: "mac-core",
    label: "Mac Core",
    description: "Cupertino desktop-inspired interface",
  },
  {
    id: "pixel-desk",
    label: "Pixel Desk",
    description: "Hard pixel desktop style",
  },
  {
    id: "retro",
    label: "Pink Diary",
    description: "Soft pink stationery and kitty icons",
  },
];

export const isThemeId = (value: unknown): value is ThemeId => {
  return themeOptions.some((theme) => theme.id === value);
};

export const getCurrentTheme = (): ThemeId => {
  if (typeof window === "undefined") return "pastel";

  const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);

  // 기존 glass 저장값 호환
  if (savedTheme === "glass") {
    return "glass-light";
  }

  return isThemeId(savedTheme) ? savedTheme : "pastel";
};

export const applyTheme = (theme: ThemeId) => {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  const body = document.body;

  themeOptions.forEach((item) => {
    root.classList.remove(`theme-${item.id}`);
    body.classList.remove(`theme-${item.id}`);
  });

  // 예전 glass class 제거
  root.classList.remove("theme-glass");
  body.classList.remove("theme-glass");
  root.classList.remove("theme-glass-dark");
  body.classList.remove("theme-glass-dark");
  root.classList.remove("theme-glass-light");
  body.classList.remove("theme-glass-light");
  // Legacy pixel aliases
  // Old builds used these compatibility classes. If they stay on the root,
  // Pixel CSS can still match after selecting Mac Core. / 이전 Pixel alias가
  // 남으면 Mac Core에서도 파란 Pixel 타이틀바가 계속 보이므로 함께 제거한다.
  root.classList.remove("theme-pixel");
  body.classList.remove("theme-pixel");
  root.classList.remove("pixel-desk");
  body.classList.remove("pixel-desk");

  root.classList.add(`theme-${theme}`);
  body.classList.add(`theme-${theme}`);

  /* Aurora는 glass-dark의 Widget-level dark selector를 compatibility layer로
     재사용하고 src/styles/themes/aurora.css에서 surface palette를 덮어쓴다. */
  /* Milky Frosted 는 Glass Light 를 바탕으로 쓰고 src/styles/themes/milky-frosted.css 에서 재질만 덮는다. */
  if (theme === "milky-frosted") {
    root.classList.add("theme-glass-light");
    body.classList.add("theme-glass-light");
  }

  if (theme === "aurora") {
    root.classList.add("theme-glass-dark");
    body.classList.add("theme-glass-dark");
  }

  root.setAttribute("data-theme", theme);
  body.setAttribute("data-theme", theme);

  /* Reapply the active theme font after changing data-theme. Pixel Desk uses
     Mona12 even if another theme has a saved interface font; that saved choice
     returns when switching back. Memo has independent per-note font variables. */
  applyAppFont(getSavedAppFont(), { persist: false, markUserChoice: false });

  window.localStorage.setItem(THEME_STORAGE_KEY, theme);

  window.dispatchEvent(
    new CustomEvent<ThemeId>("glassday-theme-change", {
      detail: theme,
    })
  );
};
