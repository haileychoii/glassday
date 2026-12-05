import fs from "node:fs";
import path from "node:path";

/*
 * KO: Figma 가이드의 색상/효과/텍스트/그리드 표를 실행 도구용 JSON으로 만든다.
 *     같은 실제 속성은 합치고, 모든 CSS 원본 연결 정보는 설명에 남긴다.
 *     FIGMA_COLOR_REFERENCE.md는 CSS 색상 연결의 출처이고 FIGMA_GUIDE.md는
 *     Text/Effect/Layout Grid 값의 기준이다. 결과 styles.json은 Figma UI로 전달된다.
 * EN: Export documented Color, Effect, Text, and Layout Grid styles for Figma.
 *     FIGMA_COLOR_REFERENCE.md supplies CSS color provenance; FIGMA_GUIDE.md
 *     supplies Text/Effect/Layout Grid values. The generated JSON is read by the Figma UI.
 */
const root = path.resolve(import.meta.dirname, "..");
const guide = fs.readFileSync(path.join(root, "docs/FIGMA_GUIDE.md"), "utf8");
const colors = fs.readFileSync(path.join(root, "docs/FIGMA_COLOR_REFERENCE.md"), "utf8");
const output = path.join(root, "tools/figma-style-importer/styles.json");
const skipped = [];

const unmark = (value) => value.replaceAll("\\|", "|").replaceAll("\x60", "").trim();
const digest = (value) => {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).slice(0, 6);
};
const sectionRows = (text, heading, next) => {
  const from = text.indexOf(heading);
  const to = next ? text.indexOf(next, from + heading.length) : text.length;
  return text.slice(from, to < 0 ? text.length : to).split(/\r?\n/);
};
const colorValue = (hex, opacity) => {
  const n = hex.slice(1);
  return { r: parseInt(n.slice(0, 2), 16) / 255, g: parseInt(n.slice(2, 4), 16) / 255,
    b: parseInt(n.slice(4, 6), 16) / 255, a: Number(opacity) / 100 };
};

function parseColorPaints(spec) {
  const solid = spec.match(/^Solid Fill: Color (#[\da-f]{6}) \/ Opacity ([\d.]+)%$/i);
  if (solid) {
    const c = colorValue(solid[1], solid[2]);
    return [{ type: "SOLID", color: { r: c.r, g: c.g, b: c.b }, opacity: c.a }];
  }
  const linear = spec.match(/^One Color Style Fill: Linear \(([\d.]+)deg\): (.+)$/i);
  if (!linear || /Layer \d+|Radial|;/.test(spec)) return null;
  const stops = [...linear[2].matchAll(/(\d+(?:\.\d+)?)%\s+(#[\da-f]{6})\s+\/\s+([\d.]+)%/gi)]
    .map((m) => ({ position: Number(m[1]) / 100, color: colorValue(m[2], m[3]) }));
  if (stops.length < 2) return null;
  // CSS 0deg points upward; Figma handles use normalized shape coordinates.
  const angle = (Number(linear[1]) - 90) * Math.PI / 180;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const extent = 0.5 / Math.max(Math.abs(dx), Math.abs(dy));
  const start = { x: 0.5 - dx * extent, y: 0.5 - dy * extent };
  const end = { x: 0.5 + dx * extent, y: 0.5 + dy * extent };
  return [{ type: "GRADIENT_LINEAR", gradientStops: stops, gradientTransform: [
    [end.x - start.x, -(end.y - start.y), start.x],
    [end.y - start.y, end.x - start.x, start.y],
  ] }];
}

function collectColors() {
  const groups = new Map();
  for (const line of colors.split(/\r?\n/)) {
    const m = line.match(/^\| \x60([^\x60]+)\x60 \| \x60([^\x60]*)\x60 \| (.*?) \| \x60([^\x60]*)\x60 \| \x60([^\x60]*)\x60 · \[(\d+)\]\(([^)]+)\) \|$/);
    if (!m) continue;
    const [, name, token, rawSpec, original, selector, lineNo, sourcePath] = m;
    const spec = unmark(rawSpec);
    if (!/^(Solid Fill:|One Color Style Fill:)/.test(spec)) {
      if (spec.startsWith("Complex Fill:")) skipped.push({ group: "color", name, reason: spec });
      continue;
    }
    const paints = parseColorPaints(spec);
    if (!paints) { skipped.push({ group: "color", name, reason: spec }); continue; }
    const key = JSON.stringify(paints);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ name, paints, source:
      "CSS token " + unmark(token) + "; " + unmark(original) + "; " + unmark(selector) + "; line " + lineNo + "; " + sourcePath });
  }

  const usedNames = new Map();
  const styles = [];
  for (const [key, entries] of groups) {
    const names = [...new Set(entries.map((x) => x.name))].sort();
    const baseNames = names.filter((x) => x.startsWith("base/"));
    const baseRank = ["foreground", "background", "primary", "muted", "accent", "border", "input", "card"];
    const base = baseNames.sort((a, b) => {
      const roleA = a.slice(5);
      const roleB = b.slice(5);
      const rankA = baseRank.indexOf(roleA);
      const rankB = baseRank.indexOf(roleB);
      return (rankA < 0 ? baseRank.length : rankA) - (rankB < 0 ? baseRank.length : rankB)
        || a.localeCompare(b);
    })[0];
    const roles = names.map((x) => x.split("/").filter((part) => part !== "scope-override").at(-1));
    const prefixes = new Set(names.map((x) => x.split("/")[0]));
    let name = base ?? (prefixes.size > 1
      ? "base/" + (roles.every((x) => x === roles[0]) ? roles[0] : roles.sort()[0])
      : names[0]);
    if (usedNames.has(name) && usedNames.get(name) !== key) name += "/variant-" + digest(key);
    usedNames.set(name, key);
    styles.push({ name, paints: entries[0].paints,
      description: "Source references: " + [...new Set(entries.map((x) => x.source))].join(" | ") });
  }
  return styles;
}

function parseRgba(hex, opacity) {
  const c = colorValue(hex, opacity);
  return { r: c.r, g: c.g, b: c.b, a: c.a };
}

function collectEffects() {
  const groups = new Map();
  for (const line of sectionRows(guide, "### Theme Effect Styles: 현재 코드", "Figma에서 만드는 순서:")) {
    const m = line.match(/^\| \x60([^\x60]+)\x60 \| (.*?) \| (.*?) \|$/);
    if (!m || !/(Background Blur|Drop|Inner)/.test(m[2])) continue;
    const [, name, spec, source] = m;
    const effects = [];
    for (const blur of spec.matchAll(/Background Blur \x60([\d.]+)\x60/g))
      effects.push({ type: "BACKGROUND_BLUR", radius: Number(blur[1]), visible: true });
    for (const shadow of spec.matchAll(/(Drop|Inner)(?:\s+\d+)? \x60X\s*(-?[\d.]+), Y\s*(-?[\d.]+), Blur\s*([\d.]+), Spread\s*(-?[\d.]+), Color (#[\da-f]{6}), Opacity ([\d.]+)%\x60/gi)) {
      effects.push({ type: shadow[1].toLowerCase() === "inner" ? "INNER_SHADOW" : "DROP_SHADOW",
        color: parseRgba(shadow[6], shadow[7]), offset: { x: Number(shadow[2]), y: Number(shadow[3]) },
        radius: Number(shadow[4]), spread: Number(shadow[5]), visible: true, blendMode: "NORMAL" });
    }
    if (!effects.length) { skipped.push({ group: "effect", name, reason: "Unrecognized effect notation" }); continue; }
    const key = JSON.stringify(effects);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ name, effects, description: unmark(source) });
  }
  return [...groups].map(([key, entries]) => {
    const names = [...new Set(entries.map((item) => item.name))].sort();
    const prefixes = new Set(names.map((item) => item.split("/")[0]));
    const roles = names.map((item) => item.split("/").at(-1));
    const name = names.length > 1 && prefixes.size > 1
      ? "base/" + (roles.every((item) => item === roles[0]) ? roles[0] : "surface-effect-" + digest(key))
      : names[0];
    return { name, effects: entries[0].effects,
      description: [...new Set(entries.map((item) => item.description))].join(" | ") };
  });
}

function collectTextStyles() {
  const styles = [];
  for (const line of sectionRows(guide, "### 공통 Text Style 입력값", "### Theme Effect Styles")) {
    const cells = line.split("|");
    if (cells.length < 9 || !cells[1].includes("\x60")) continue;
    const [rawName, viewport, , sizeCell, weightCell, heightCell, source] = cells.slice(1, 8).map(unmark);
    const fontSize = sizeCell.match(/([\d.]+)px/)?.[1];
    const rawWeight = weightCell;
    const lineHeight = heightCell;
    if (!fontSize) continue;
    const name = rawName.startsWith("base/") ? rawName : "base/" + rawName;
    const weight = rawWeight.match(/Bold|Medium|Regular/)?.[0] ?? "Regular";
    const ratio = Number(lineHeight);
    styles.push({ name, fontFamily: "Pretendard", fontStyle: weight, fontSize: Number(fontSize),
      lineHeight: Number.isFinite(ratio) ? { unit: "PERCENT", value: ratio * 100 } : { unit: "AUTO" },
      description: unmark(viewport) + "; " + unmark(source) + ". Shared baseline; theme-specific font families are noted in FIGMA_GUIDE.md." });
  }
  const unique = new Map();
  for (const style of styles) {
    const key = JSON.stringify([style.fontFamily, style.fontStyle, style.fontSize, style.lineHeight]);
    if (!unique.has(key)) unique.set(key, style);
  }
  return [...unique.values()];
}

function collectLayoutStyles() {
  const styles = [];
  for (const line of sectionRows(guide, "### Layout Grid Styles and Guides", "Figma에서 만드는 순서:")) {
    const m = line.match(/^\| \x60([^\x60]+)\x60 \| (.*?) \| (.*?) \|$/);
    if (!m) continue;
    const [, rawName, spec, source] = m;
    const columns = spec.match(/Columns, \x60?(\d+)\x60?, \x60?(Stretch|Center|Left)\x60?, gutter \x60?([\d.]+)px\x60?/i);
    if (!columns) { skipped.push({ group: "layout", name: rawName, reason: "No fixed grid dimensions in source guide" }); continue; }
    const name = rawName.startsWith("base/") ? rawName : "base/" + rawName;
    styles.push({ name, layoutGrids: [{ pattern: "COLUMNS", alignment: columns[2].toUpperCase(),
      gutterSize: Number(columns[3]), count: Number(columns[1]), offset: 0, sectionSize: 0,
      visible: true, color: { r: 0.36, g: 0.45, b: 0.62, a: 0.18 } }],
      description: unmark(source) + "; visual grid only, not widget spacing." });
  }
  return styles;
}

const payload = {
  source: ["docs/FIGMA_COLOR_REFERENCE.md", "docs/FIGMA_GUIDE.md"],
  colorStyles: collectColors(),
  effectStyles: collectEffects(),
  textStyles: collectTextStyles(),
  layoutStyles: collectLayoutStyles(),
  skipped,
};
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(payload, null, 2) + "\n");
console.log("Figma style counts: " + Object.entries(payload).filter(([key]) => key.endsWith("Styles"))
  .map(([key, value]) => key + "=" + value.length).join(", "));
console.log("Excluded entries: " + skipped.length + ". Output: " + path.relative(root, output));
