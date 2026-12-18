/**
 * 투명 배경 테마(Glass Light / Glass Dark)용 사용자 배경 이미지.
 * - 테마별로 localStorage 에 data URL(JPEG, 긴 변 1920px 이하)로 저장한다.
 * - <style id="gd-custom-wallpaper"> 로 --gd-theme-wallpaper 를 해당 테마에서만 덮는다.
 */
export const WALLPAPER_THEMES = ["glass-light", "milky-frosted", "glass-dark"] as const;
export type WallpaperTheme = (typeof WALLPAPER_THEMES)[number];

const key = (theme: WallpaperTheme) => `glassday.wallpaper.${theme}`;

export const isWallpaperTheme = (theme: string): theme is WallpaperTheme =>
  (WALLPAPER_THEMES as readonly string[]).includes(theme);

export const getCustomWallpaper = (theme: WallpaperTheme) => {
  try {
    return window.localStorage.getItem(key(theme));
  } catch {
    return null;
  }
};

export const applyCustomWallpapers = () => {
  const rules = WALLPAPER_THEMES.map((theme) => {
    const url = getCustomWallpaper(theme);
    if (!url) return "";
    const scope = `:is(html, body)[data-theme="${theme}"]`;
    return `${scope}, ${scope} * { --gd-theme-wallpaper: url("${url}") !important; }`;
  }).join("\n");

  let style = document.getElementById("gd-custom-wallpaper");
  if (!style) {
    style = document.createElement("style");
    style.id = "gd-custom-wallpaper";
    document.head.appendChild(style);
  }
  style.textContent = rules;
};

const resizeToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("이미지를 읽을 수 없어요."));
      img.onload = () => {
        const scale = Math.min(1, 1920 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

export const setCustomWallpaper = async (theme: WallpaperTheme, file: File) => {
  const dataUrl = await resizeToDataUrl(file);
  window.localStorage.setItem(key(theme), dataUrl);
  applyCustomWallpapers();
};

export const clearCustomWallpaper = (theme: WallpaperTheme) => {
  window.localStorage.removeItem(key(theme));
  applyCustomWallpapers();
};
