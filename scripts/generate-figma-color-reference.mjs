import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";

/*
 * KO: 테마 CSS의 색상 토큰을 Figma 입력표로 옮긴다. FIGMA_GUIDE.md의
 *      대표값 표와 달리 선언별 출처/선택자를 남겨 덮어쓰기까지 추적한다.
 * EN: Generate a source-linked color inventory from base.css and theme CSS.
 *     This is documentation only; it never changes runtime styles.
 */
const root = path.resolve(import.meta.dirname, "..");
const themeDir = path.join(root, "src/styles/themes");
const files = ["src/styles/base.css", ...fs.readdirSync(themeDir)
  .filter((name) => name.endsWith(".css"))
  .map((name) => `src/styles/themes/${name}`),
  ...fs.readdirSync(path.join(root, "src/styles/widgets"))
    .filter((name) => name.endsWith(".css"))
    .map((name) => `src/styles/widgets/${name}`)];
const output = path.join(root, "docs/FIGMA_COLOR_REFERENCE.md");
const directOutput = path.join(root, "docs/FIGMA_DIRECT_COLORS.md");

const semantic = new Set([
  "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
  "primary", "primary-foreground", "secondary", "secondary-foreground", "muted",
  "muted-foreground", "accent", "accent-foreground", "destructive",
  "destructive-foreground", "border", "input", "ring",
]);
const colorName = /(?:color|colour|bg|background|foreground|text|ink|muted|border|accent|primary|secondary|surface|panel|window|control|field|ring|blue|pink|rose|white|cream|yellow|client|title|wallpaper)/i;
const colorValue = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|linear-gradient|radial-gradient|conic-gradient|color-mix)\s*\(/i;
const bareHsl = /^\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%(?:\s*\/\s*[\d.]+)?$/;
const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
const hexByte = (n) => clampByte(n).toString(16).padStart(2, "0").toUpperCase();
const cssHsl = (h, s, l, a = 1) => {
  const sat = s / 100;
  const light = l / 100;
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => light - sat * Math.min(light, 1 - light)
    * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255, a];
};
const formatColor = ([r, g, b, a]) => {
  const rgb = [clampByte(r), clampByte(g), clampByte(b)];
  const hex = `#${rgb.map(hexByte).join("")}`;
  return `${hex} · ${hex}${hexByte(a * 255)} · rgba(${rgb.join(", ")}, ${Math.round(a * 1000) / 1000})`;
};
const convert = (value) => {
  const raw = value.trim();
  const hex = raw.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map((x) => x + x).join("");
    if (digits.length === 6) digits += "FF";
    if (digits.length === 8) return formatColor([
      parseInt(digits.slice(0, 2), 16), parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16), parseInt(digits.slice(6, 8), 16) / 255,
    ]);
  }
  const hsl = raw.match(/^(?:hsl\()?\s*(\d+(?:\.\d+)?)\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*([\d.]+))?\s*\)?$/i);
  if (hsl) return formatColor(cssHsl(...hsl.slice(1).map((x, i) => i === 3 ? Number(x ?? 1) : Number(x))));
  const rgb = raw.match(/^rgba?\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
  if (rgb) return formatColor([Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)]);
  const stops = [...raw.matchAll(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\([^()]*\)/gi)]
    .map((match) => convert(match[0]))
    .filter((result) => !result.startsWith("복합값"));
  return stops.length ? stops.join(" → ") : "복합값: CSS 원본의 참조값 사용";
};
const escapeCell = (value) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ").replace(/\s+/g, " ").trim();
const groups = new Map();
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const css = postcss.parse(source, { from: file });
  const entries = [];
  const allDecls = [];
  css.walkDecls((decl) => { if (decl.prop.startsWith("--")) allDecls.push(decl); });
  const resolveAlias = (decl, seen = new Set()) => {
    const match = decl.value.trim().match(/^var\(--([\w-]+)\)$/);
    if (!match || seen.has(match[1])) return decl.value.trim();
    const candidates = allDecls.filter((item) => item.prop === `--${match[1]}`);
    const sameRule = candidates.find((item) => item.parent === decl.parent);
    const prior = candidates.filter((item) => item.source.start.line <= decl.source.start.line).at(-1);
    const target = sameRule ?? prior ?? candidates[0];
    if (!target) return decl.value.trim();
    return resolveAlias(target, new Set([...seen, match[1]]));
  };
  css.walkDecls((decl) => {
    if (!decl.prop.startsWith("--")) return;
    const name = decl.prop.slice(2);
    const value = decl.value.trim();
    const isSemantic = semantic.has(name);
    const hasColor = colorValue.test(value) || bareHsl.test(value);
    if (!hasColor && !(colorName.test(name) && /^var\(--/.test(value))) return;
    if (/\b(?:shadow|filter|font|height|width|radius|gap|size|duration)\b/i.test(name)) return;
    const selector = decl.parent?.selector ?? ":root";
    const category = file.includes("/widgets/") ? "widget" : file.endsWith("/base.css") ? "shared" : "theme";
    const resolved = value.startsWith("var(--") ? resolveAlias(decl) : value;
    entries.push({ name, value, selector, line: decl.source.start.line,
      figma: `${category}/${path.basename(file, ".css")}/color/${name}`,
      representation: convert(resolved) });
  });
  if (entries.length) groups.set(file, entries);
}

const lines = [
  "# Figma Color Reference",
  "",
  "CSS에서 생성한 색상 토큰 목록이다. Figma에서 색을 만들 때 **테마 → 역할 → 값** 순서로 보고, 출처 열에서 실제 선택자를 확인한다. 기존 Variables가 있다면 같은 역할의 변수를 중복 생성하지 않는다.",
  "",
  "- 단색 표기: `#RRGGBB · #RRGGBBAA · rgba(R, G, B, A)`. 알파는 8자리 HEX의 마지막 두 자리와 Figma Opacity에 해당한다.",
  "- 그라데이션은 각 정지점의 색을 화살표 순서로 적었다. 각도/위치/이미지/`var()` 참조는 CSS 원본 열에 남겼다. Figma에서는 정지점 색을 입력하고 Gradient/Effect Style에서 합친다.",
  "- 같은 변수명이 여러 줄에 있으면 **선택자와 CSS 적용 순서**에 따라 달라진다. 이 표는 선언 목록이지 브라우저의 최종 computed style을 보증하지 않는다.",
  "- 범위: `base.css`, `themes/*.css`, `widgets/*.css`의 **색상 관련 CSS custom property 선언 전체**. 선택자에 직접 적힌 `color:`/`background:` 리터럴이나 사용자 데이터별 동적 색은 Figma 공통 변수로 묶지 않았다. 런타임 최종색은 CSS cascade와 사용자 데이터에 따라 달라질 수 있다.",
  "",
  "## 색상 선언",
  "",
];
for (const [file, entries] of groups) {
  lines.push(`### ${file}`, "", "| Figma 이름 | CSS 토큰 | Figma 입력값 | CSS 원본값 | 적용 선택자·출처 |", "|---|---|---|---|---|");
  for (const entry of entries) {
    const link = `../${file.replaceAll("\\", "/")}#L${entry.line}`;
    lines.push(`| \`${entry.figma}\` | \`--${entry.name}\` | ${escapeCell(entry.representation)} | \`${escapeCell(entry.value)}\` | \`${escapeCell(entry.selector)}\` · [${entry.line}](${link}) |`);
  }
  lines.push("");
}
lines.push("## 출처와 갱신", "", "`npm.cmd run figma:colors`를 실행하면 CSS의 현재 선언으로 이 파일을 다시 만든다. 생성기는 `scripts/generate-figma-color-reference.mjs`이고, 런타임 색상 자체는 변경하지 않는다.", "");
fs.writeFileSync(output, `${lines.join("\n").trimEnd()}\n`);
console.log(`Wrote ${path.relative(root, output)} (${[...groups.values()].reduce((n, rows) => n + rows.length, 0)} color declarations).`);

/*
 * KO: 변수 밖에 직접 적힌 색도 누락하지 않도록 별도 검색표를 만든다.
 *     이 값들은 컴포넌트 상태/선택자에 종속되므로 Figma Variable로 일괄
 *     등록하지 않고, 해당 화면을 그릴 때의 출처표로만 사용한다.
 * EN: Keep literal selector colors searchable without conflating them with
 *     reusable theme tokens in FIGMA_COLOR_REFERENCE.md.
 */
const cssFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
  const name = path.join(dir, item.name);
  return item.isDirectory() ? cssFiles(name) : name.endsWith(".css") ? [name] : [];
}).sort();
const directLines = [
  "# Figma Direct Colors",
  "",
  "CSS 선택자에 **변수 없이 직접 지정한 색**의 전체 검색표다. 공통 Figma Variables는 [Color Reference](FIGMA_COLOR_REFERENCE.md)를 먼저 사용한다. 이 표는 위젯별 상태를 재현할 때 확인하는 예외 목록이며, 모든 행을 새 변수로 만들지 않는다.",
  "",
  "각 행에 CSS 원본 색과 Figma 입력용 `#RRGGBB · #RRGGBBAA · rgba(...)`를 함께 적었다. 여러 색은 그라데이션/그림자의 색상 순서이며 각도·위치·그림자 거리 등은 원본값을 따른다. 같은 선택자의 뒤쪽 선언이나 다른 CSS 파일이 덮어쓸 수 있으므로 최종 computed color와는 구별한다.",
  "",
];
let directCount = 0;
for (const absolute of cssFiles(path.join(root, "src/styles"))) {
  const file = path.relative(root, absolute).replaceAll("\\", "/");
  const css = postcss.parse(fs.readFileSync(absolute, "utf8"), { from: file });
  const rows = [];
  css.walkDecls((decl) => {
    if (decl.prop.startsWith("--") || !/(?:color|background|border|shadow|fill|stroke)/i.test(decl.prop)
      || !colorValue.test(decl.value)) return;
    rows.push(decl);
  });
  if (!rows.length) continue;
  directCount += rows.length;
  directLines.push(`## ${file} (${rows.length})`, "", "| CSS 속성 | Figma 입력색 | CSS 원본값 | 적용 선택자·출처 |", "|---|---|---|---|");
  for (const decl of rows) {
    const line = decl.source.start.line;
    directLines.push(`| \`${escapeCell(decl.prop)}\` | ${escapeCell(convert(decl.value))} | \`${escapeCell(decl.value)}\` | \`${escapeCell(decl.parent?.selector ?? "@rule")}\` · [${line}](../${file}#L${line}) |`);
  }
  directLines.push("");
}
fs.writeFileSync(directOutput, `${directLines.join("\n").trimEnd()}\n`);
console.log(`Wrote ${path.relative(root, directOutput)} (${directCount} direct color declarations).`);
