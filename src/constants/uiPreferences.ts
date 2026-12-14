/**
 * ============================================================
 * [UI Preference] Display Preferences
 * ============================================================
 *
 * 화면 연결:
 * - Toggle UI: src/components/settings/SettingsModal.tsx
 * - CSS selector: .glassday-scrollbars-hidden가 선언된 공통 style 파일
 *
 * 역할:
 * - Widget의 실제 scroll 기능/overflow는 유지하고 시각적인 scrollbar만 숨긴다.
 * - 한 Widget의 설정이 아니라 document 전체에 적용되는 browser display preference다.
 *
 * Figma에서는 Scroll Container 구조와 별개인 Presentation Variant로 다룬다.
 * 하단 모바일 탭 글자 표시 설정도 같은 Display 탭에서 보관/적용한다.
 * ============================================================
 */

export const SCROLLBAR_VISIBILITY_STORAGE_KEY =
  "glassday.ui.scrollbarsVisible.v1";

/** Labels are visible by default to make navigation discoverable.
 * 모바일 작업공간 이름은 기본 표시하고 기존 사용자가 직접 저장한 선택을 존중합니다. */
export const MOBILE_TAB_LABELS_VISIBILITY_STORAGE_KEY =
  "glassday.ui.mobileTabLabelsVisible.v1";

const SCROLLBARS_HIDDEN_CLASS = "glassday-scrollbars-hidden";
const MOBILE_TAB_LABELS_VISIBLE_CLASS = "glassday-mobile-tab-labels-visible";

export const getSavedScrollbarVisibility = () => {
  if (typeof window === "undefined") return true;

  return window.localStorage.getItem(SCROLLBAR_VISIBILITY_STORAGE_KEY) !== "false";
};

export const applyScrollbarVisibility = (visible: boolean) => {
  if (typeof document === "undefined") return;

  document.documentElement.classList.toggle(
    SCROLLBARS_HIDDEN_CLASS,
    !visible
  );
  document.body?.classList.toggle(SCROLLBARS_HIDDEN_CLASS, !visible);
};

export const saveScrollbarVisibility = (visible: boolean) => {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(
    SCROLLBAR_VISIBILITY_STORAGE_KEY,
    String(visible)
  );
  applyScrollbarVisibility(visible);
};

export const getSavedMobileTabLabelsVisibility = () => {
  if (typeof window === "undefined") return true;

  return window.localStorage.getItem(
    MOBILE_TAB_LABELS_VISIBILITY_STORAGE_KEY
  ) !== "false";
};

export const applyMobileTabLabelsVisibility = (visible: boolean) => {
  if (typeof document === "undefined") return;

  document.documentElement.classList.toggle(
    MOBILE_TAB_LABELS_VISIBLE_CLASS,
    visible
  );
  document.body?.classList.toggle(MOBILE_TAB_LABELS_VISIBLE_CLASS, visible);
};

export const saveMobileTabLabelsVisibility = (visible: boolean) => {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(
    MOBILE_TAB_LABELS_VISIBILITY_STORAGE_KEY,
    String(visible)
  );
  applyMobileTabLabelsVisibility(visible);
};

/* ============================================================
 * Glass 재질 선택 (Glass-light / Glass-dark 테마 전용)
 * ------------------------------------------------------------
 * 사용자가 보낸 비교 이미지의 세 가지 유리 방식:
 *   - frosted : 서리 유리. 배경이 중간 정도로 흐리고 옅은 흰빛이 낀다 (기본값).
 *   - milky   : 우유빛 서리 유리. 배경이 크게 흐리고 흰빛이 두껍게 낀다.
 *   - clear   : iOS 투명 유리. 거의 흐리지 않아 뒤가 또렷이 비치고, 가장자리 빛만 강하다.
 *   - blur    : One UI 흐림. 아주 크게 흐려 색만 남고, 흰빛 없이 배경 색 그대로.
 * 적용: <html>/<body> 의 data-glass-style 속성.
 * 실제 재질 값: src/styles/themes/glass-styles.css (테마 파일 = 색·재질 담당).
 * 설정 화면: src/components/settings/SettingsModal.tsx "Glass style" 줄.
 * 앱 시작 때 적용: src/App.tsx (탭 글자 설정과 같은 자리).
 * ============================================================ */
export type GlassStyle = "frosted" | "clear" | "blur" | "milky";
export const GLASS_STYLE_STORAGE_KEY = "glassday.ui.glassStyle.v1";
export const glassStyleOptions: { id: GlassStyle; label: string; hint: string }[] = [
  { id: "frosted", label: "Frosted", hint: "Soft frosted glass" },
  { id: "clear", label: "Clear", hint: "See-through, like iOS" },
  { id: "blur", label: "Blur", hint: "Heavy blur, like One UI" },
  { id: "milky", label: "Milky", hint: "Milky frosted glass" },
];

export const getSavedGlassStyle = (): GlassStyle => {
  if (typeof window === "undefined") return "frosted";
  const saved = window.localStorage.getItem(GLASS_STYLE_STORAGE_KEY);
  return saved === "clear" || saved === "blur" || saved === "milky" ? saved : "frosted";
};

export const applyGlassStyle = (style: GlassStyle) => {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.glassStyle = style;
  if (document.body) document.body.dataset.glassStyle = style;
};

export const saveGlassStyle = (style: GlassStyle) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(GLASS_STYLE_STORAGE_KEY, style);
  applyGlassStyle(style);
};
