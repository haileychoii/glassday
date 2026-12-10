# Glassday Design System

The rules every widget and theme follows. All the values live in
`src/styles/foundation/design-tokens.css`. This document explains when to use each one.

It's based on Apple's Human Interface Guidelines (HIG), adapted for a dense
dashboard of widgets.

> One rule above the rest: **don't write a new px value.** If no token fits,
> add one to `foundation/design-tokens.css` first, then use it.

---

## 0. Where each style lives

| What | File |
|---|---|
| Colour, background, border, shadow, blur | `src/styles/themes/widgets/<widget>.css` (same file name as `widgets/<widget>.css`); theme palettes in `src/styles/themes/<theme>.css` |
| Widget frame: outer padding, header, title size | Shared: `widget-frame/widget-frame.css` + `foundation/layout-tokens.css` (desktop), `widget-frame/mobile-widget-frame.css` (phone) |
| Widget contents: layout of what's inside the frame | `src/styles/widgets/<widget>.css` |

A widget CSS file should never set a colour or its own frame padding.
Every widget follows this rule now.

Both widget files (`widgets/<w>.css` and `themes/widgets/<w>.css`) open with the
same header: what the widget is, which TSX renders it, and a numbered table of
contents. The section numbers match between the two files, so "4. 지원 목록 행"
is the same part of the screen in both. A "※" note marks rules that must stay
behind an earlier rule for the cascade to give the same result.

---

## 1. Spacing — 4pt grid

| Token | Value | Use it for |
|---|---|---|
| `--gd-sp-half` | 2px | Fine alignment, the gap between a badge and its text |
| `--gd-sp-1` | 4px | Gap between title and meta text, inner gaps |
| `--gd-sp-2` | 8px | Gap between list items, gap between icon and text |
| `--gd-sp-3` | 12px | Row padding (left/right), gap between sections |
| `--gd-sp-4` | 16px | Widget padding, gap between cards |
| `--gd-sp-5` | 20px | Large sections |
| `--gd-sp-6` | 24px | Page margins |
| `--gd-sp-8` | 32px | Empty-state spacing |

- Only use these for `padding`, `margin` and `gap`. Borders stay at 1px or 2px.
- The older `--gd-space-xs` (6px) and `--gd-space-md` (10px) are half steps.
  New code doesn't use them; they'll be replaced one at a time (see "Migration
  status" below).

## 2. Typography — widget text levels

Widgets don't pick a font size themselves. They use one of nine **widget text
levels** from `foundation/layout-tokens.css`, so the same kind of text is the same
size in every widget. Each level points at an Apple HIG text style (table below).

| Widget level | HIG style | Size | Use it for |
|---|---|---|---|
| `--gd-widget-text-caption` | caption2 | 11 | Smallest label, badge, axis tick |
| `--gd-widget-text-meta` | caption | 12 | Time, date, count, secondary line |
| `--gd-widget-text-item` | footnote | 13 | List row title, button label |
| `--gd-widget-text-heading` | footnote | 13 | Section title inside a widget |
| `--gd-widget-text-copy` | subheadline | 15 | Longer text, notes |
| `--gd-widget-text-input` | callout | 16 | Text fields (no zoom on iOS) |
| `--gd-widget-text-title` | headline | 17 | Card title, dialog title |
| `--gd-widget-text-hero` | title3 | 20 | Widget hero sentence |
| `--gd-widget-text-display` | title1 | 28 | Big number |

To change how big "row titles" are in every widget, change one line in
`layout-tokens.css`. The HIG tokens below are the values these levels point at;
widget CSS shouldn't use them directly.

| Token | Size | Use it for |
|---|---|---|
| `--gd-font-title1` | 28 | The most important number in a hero area |
| `--gd-font-title2` | 22 | The key sentence in a large widget |
| `--gd-font-title3` | 20 | Widget hero sentence (Today Focus "3 things need attention") |
| `--gd-font-headline` | 17 semibold | Emphasised card title |
| `--gd-font-body` | 17 | Body text |
| `--gd-font-callout` | 16 | **Mobile text fields** (iOS zooms the screen on focus below 16px) |
| `--gd-font-subheadline` | 15 | Secondary headings |
| `--gd-font-footnote` | 13 | List item titles, button labels, section titles |
| `--gd-font-caption` | 12 | Time, date, badge, meta information |
| `--gd-font-caption2` | 11 | **Smallest size.** Never go below this. |

- HIG's minimum size is 11pt. The 8px, 9px and 10px text used before is not allowed.
- **Pixel Desk** uses the Mona12 bitmap font, which is only crisp on a 12px grid.
  The token file moves caption2, caption and footnote to 12px for that theme.
- Font families are set per theme and aren't touched here (Pixel Desk = Mona12,
  Mac Core = Apple SD Gothic Neo, everything else = Pretendard).
- Weights come in four steps: `--gd-weight-regular` / `medium` / `semibold` / `bold`.

## 3. Colour — emphasis levels

The theme's `--foreground` sets the hue. Emphasis is shown by opacity, in three steps.

```css
color: hsl(var(--foreground) / var(--gd-label-primary));   /* titles, body */
color: hsl(var(--foreground) / var(--gd-label-secondary)); /* time, meta */
color: hsl(var(--foreground) / var(--gd-label-tertiary));  /* placeholders, disabled */
```

- Use colour for meaning: event colour, danger (D-Day), selected state. Don't use it for decoration.
- Red is only for things that really need attention, like a deadline today or tomorrow.

## 4. Touch targets — at least 44×44pt

- Small icon buttons (complete, delete, navigation) add `className="gd-hit-target"`.
- On touch devices only, a transparent 44px area is added around the button.
  What you see and the layout stay the same.

## 5. Motion

| Token | Value | Use it for |
|---|---|---|
| `--gd-duration-instant` | 100ms | Press feedback |
| `--gd-duration-quick` | 200ms | Colour/opacity changes, a toast appearing or disappearing |
| `--gd-duration-standard` | 300ms | Opening and closing panels |
| `--gd-ease-decelerate` | — | Entering the screen |
| `--gd-ease-accelerate` | — | Leaving the screen |
| `--gd-ease-standard` | — | Changing state in place |

- If the OS "Reduce Motion" setting is on, every animation drops to 0.01ms
  (`app/motion-and-focus.css`).
- Animation has to have a purpose: show a state change or where something came from. No decorative motion.

## 6. Icons

- Use Lucide icons only (`lucide-react`). Sizes come in three steps: `--gd-icon-sm` / `md` / `lg`.
- **Don't put an icon next to text that already says the same thing.**
  An icon earns its place when it stands alone and still makes sense (delete,
  close, navigation), or when it carries the widget's identity in a header.
- Workspace (tab) icons are the user's own choice and follow different rules.

## 7. Theme differences

Themes only change token *values*. They don't rewrite component rules.

| | Pixel Desk | Mac Core | Other themes |
|---|---|---|---|
| Corners | 0 everywhere | Rounded | Rounded |
| Font | Mona12 | Apple SD Gothic Neo | Pretendard |
| Small text | 12px | HIG sizes | HIG sizes |

---

## Migration status

| Area | Status |
|---|---|
| Token file, this document | ✅ |
| Today Focus widget | ✅ Type, spacing, hit targets, icons |
| Calendar widget (Day / Week / Month) | ✅ Type, spacing, hit targets |
| Sync indicator (Saved/Local) | ✅ Motion tokens |
| Career widget + detail window | ✅ Type, spacing, label levels, hit targets; colours in `themes/widgets/career.css` |
| Money widget + pop-out | ✅ Type, spacing, label levels, hit targets; colours in `themes/widgets/money.css` |
| Memo widget | ✅ Type, spacing, label levels; colours in `themes/widgets/memo.css` |
| Study / Journal / Habit / Timer / Mood / Alert / Diary | ✅ Widget text levels; colours in `themes/widgets/<w>.css`. ⏳ 4pt spacing, label levels, hit targets |
| All widget CSS files | ✅ Header + numbered sections, same numbers in layout and colour file |
| Global `--gd-space-xs/md` half steps | ⏳ Snap to the 4pt grid once all widgets are migrated |
