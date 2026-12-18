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
| Every size of the widget frame (padding, header, icon, title, actions, where content starts) and every text level | **One file:** `foundation/layout-tokens.css`. `widget-frame/widget-size-and-spacing.css` (desktop) and `widget-frame/widget-size-mobile.css` (phone) only *read* those tokens |
| Corner radius | `widget-frame/widget-corner-radius.css` (one ladder, Pixel Desk sets it to 0) |
| Widget contents: layout of what's inside the frame | `src/styles/widgets/<widget>.css` |

A widget CSS file never sets a colour, a border colour, a shadow or its own
frame size. A theme file never sets a size: every theme uses exactly the same
spec (same paddings, header height, text sizes), and only paints it.
Every widget and theme follows this rule now.

Both widget files (`widgets/<w>.css` and `themes/widgets/<w>.css`) open with the
same header: what the widget is, which TSX renders it, and a numbered table of
contents. The section numbers match between the two files, so "4. 지원 목록 행"
is the same part of the screen in both. A "※" note marks rules that must stay
behind an earlier rule for the cascade to give the same result.

---

## 0.1 Widget frame spec (same for every widget and every theme)

```
┌───────────────────────────── widget ─────────────────────────────┐
│ ↕ header-pad-top                                                  │
│ [icon]  ↔ header-gap  Title        (title-size)      [+] [⤢]      │
│                       Subtitle     (subtitle-size)   action-size  │
│ ↕ header-pad-bottom                                               │
│ ─────────────── hairline (inset shadow, takes no space) ───────── │
│ ↕ content-gap-top                                                 │
│ ↔ pad-x   content …                                    pad-x ↔    │
│ ↕ pad-y                                                           │
└───────────────────────────────────────────────────────────────────┘
```

| Token (`--gd-widget-…`) | Desktop | Laptop mode | Phone (`--gd-mobile-widget-…`) |
|---|---|---|---|
| `pad-x` / `pad-y` (outer padding) | 16 / 16 | 8 / 8 | inset 16 |
| `header-pad-top` / `-bottom` | 12 / 8 | 4 / 4 | `header-pad-y` 8 / 8 |
| `header-icon-size` | 28 | 20 | 24 (glyph 16) |
| `header-gap` (icon ↔ title) | 8 | 4 | 8 |
| `copy-gap` (title ↕ subtitle) | 4 | 2 | 4 |
| `title-size` / `subtitle-size` | 15 / 12 | 13 / 11 | 16 / 12 |
| `action-size` (header buttons) / glyph | 32 / 16 | 24 | 44 (touch) / 16 |
| `content-gap-top` (where content starts) | 4 | 2 | 4 |
| Header height | min = icon + pad-top + pad-bottom = 48; with title + subtitle ≈ 59 | min 28 | 60 |
| Phone top bar | — | — | 60, page title 16 |

- Separators under the widget header and the phone top bar are drawn with an
  `inset` box-shadow, never a border, so they never change the height.
- To change any of these, change one line in `layout-tokens.css` section 2/7/9.
  Nothing else in the codebase sets these sizes.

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
- The older `--gd-space-*` names now resolve to grid values too
  (2xs 4, xs/sm/md 8, lg 12, xl 16, 2xl 20). Off-grid values were snapped to the
  nearest 4px (6/10/14 went to the 8pt multiple).

### One value per gap

The space between two blocks comes from **one** property, so a Figma auto-layout
"spacing" maps to one number:

- Parent is flex/grid → the parent's `gap`. The children have no margin.
- Parent is normal block flow → the upper block's `margin-bottom` only.
- Never `gap` + `margin` together, never a negative margin to cancel padding,
  never `top`/`position` nudges for spacing.
- `margin-top: auto` is allowed: it only pushes a row to the bottom and adds no space.

Content spacing words (in `layout-tokens.css` §3):

| Token | Value | Use it for |
|---|---|---|
| `--gd-widget-inline-gap` | 8 | Items on one line |
| `--gd-widget-section-gap-tight` | 4 | Two lines that belong together |
| `--gd-widget-section-gap` | 8 | Between list rows / cards |
| `--gd-widget-stack-gap` | 8 | Between big blocks in a widget |
| `--gd-widget-panel-pad` | 8 | Padding inside an inner panel |
| `--gd-widget-item-copy-gap` | 4 | Row title ↕ its time/meta line |
| `--gd-section-title-space` | 8 (laptop 4) | Section title ↕ section content |

## 1.1 Corner radius

| Token | Value | Use it for |
|---|---|---|
| `--gd-radius-app` | 24 | App window |
| `--gd-radius-widget` | 20 | Widget frame |
| `--gd-radius-card` | 16 | Inner panels, rows, cards |
| `--gd-radius-control` | 12 | Buttons, inputs, selects |
| `--gd-radius-pill` | 999 | Badges, chips, pills, segmented tracks |
| `--gd-radius-circle` | 50% | Avatars, dots, check circles |

Every theme is rounded with these values. **Pixel Desk is the only exception:
all of them are 0.** Text elements never get a radius (it clips glyphs).

How `widget-frame/widget-corner-radius.css` picks a step: by the end of the class name.
`-card`, `-item`, `-row`, `-panel` … get the card step; buttons and fields get
the control step; small colour markers ending in `-color`, `-dot`, `-mark` or
`-progress` (span/div only) get the pill step. The widget frame itself
(`.widget-frame`) and its wrapper (`.widget-instance-root`) are excluded from the
card step, because their class names also contain `-card` / `-item`.

## 1.2 App topbar

One spec for every theme, from `foundation/layout-tokens.css`:
72px tall with a 24px title in wide mode, 46px / 20px in laptop mode.
Theme files may colour the bar but must not set its height, padding or title
size. Draw edges with an inset shadow or a background line, not a border, so
the edge doesn't add to the height. (Mac Core's titlebar strip and traffic
lights follow `--gd-topbar-min-height`.)

## 1.3 Minimum text size

No text is smaller than 11px (HIG caption2), including the desktop app (Tauri)
and phone settings. Pixel Desk's bitmap font sizes are the only exception.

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
| Sizes / spacing | Shared spec | Shared spec | Shared spec |

### Mac Core = Apple's own look

Mac Core should look like Apple made it (macOS window on desktop, iOS app on
the phone). Its colours are Apple's light-mode system values, as tokens in
`themes/mac-core.css`:

| Token | Value | HIG name |
|---|---|---|
| `--mac-blue` | #007AFF | systemBlue (light) |
| `--mac-separator` | rgb(60 60 67 / 0.18) | separator |
| `--mac-fill-primary` … `quaternary` | rgb(120 120 128 / 0.20 → 0.08) | systemFill … quaternarySystemFill |

- Inner panels and rows: grouped style, quaternary fill, **no border, no shadow**.
- Header actions (+, expand): borderless blue glyphs; hover = quaternary fill,
  pressed = tertiary fill (macOS toolbar / iOS nav bar buttons).
- Segmented controls: tertiary-fill track, white selected segment, small shadow.
- Selected sidebar row and default buttons: flat systemBlue, white text, no glow.
- Push buttons: one white layer, faint edge (`--mac-control-*`), 0.5px shadow.
  No gradient, no inner highlight. Pressed = darker fill in place (no 1px drop).
- Toolbar buttons (Edit, Settings): no border; hover = quaternary fill.
- Text fields: white, faint edge, no inset shadow. Focus = systemBlue edge +
  3px focus ring (`--mac-focus-ring`). Keyboard focus on buttons = 3px blue
  outline, 1px away.
- Icon-only buttons inside widgets (delete, tools): plain glyphs, grey on hover.
- Status badges (D-3, application status): grey capsule, secondary text, no border.
- Primary action (Start): tinted — light systemBlue fill, blue text.
  Secondary actions: grey fill.
- Filter pills: grey capsule; selected = flat systemBlue. Tab rows that act
  as one control (Money sections, Career List/Board) use the segmented style.
- Section 11 of the file holds the iPhone colours (iOS surfaces, nav bar,
  settings sheet); the matching sizes stay in `responsive/mobile-app-shell.css`.
- Section 12 holds the colours for widget-specific classes (Career, Money,
  Memo, Journal, Study, Timer, Calendar week grid). Nothing Mac Core-specific
  about colour lives in `fixes/` any more.

## 8. Language

The interface is English only: labels, tooltips, aria labels, placeholders,
errors and date formats (`en-US`). Korean appears in code only where the app
reads what the user types (Korean hashtags, merchant names, the 원 amount
pattern); those places are commented.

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
| Study / Journal / Habit / Timer / Mood / Alert / Diary | ✅ Widget text levels, 4pt spacing, one value per gap, label levels, hit targets; colours in `themes/widgets/<w>.css` |
| Widget frame | ✅ One spec in `layout-tokens.css` for every theme (desktop, laptop, phone) |
| Corner radius | ✅ One ladder; everything rounded except Pixel Desk |
| Mac Core | ✅ Apple system colours, grouped panels, toolbar-style actions, flat push buttons and fields, tinted primary actions |
| Topbar | ✅ One 72px / 24px spec for every theme |
| Text size floor | ✅ Nothing below 11px |
| Laptop mode | ✅ `widget-size-compact-laptop.css` holds only shared rules; Calendar's own rules live in `widgets/calendar.css` |
| English UI | ✅ All widgets, settings, pickers, mobile |
| All widget CSS files | ✅ Header + numbered sections, same numbers in layout and colour file |
| Global `--gd-space-xs/md` half steps | ✅ Snapped to the 4pt grid |
