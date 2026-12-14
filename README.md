# Glassday · Laptop UI

**`laptop-ui`** is Glassday's desktop dashboard for laptop, Tauri, and the Windows WebView2 shell. It
keeps the same personal widgets and saved data as the mobile experience, with a resizable desktop
canvas, shared widget frames, and theme-specific surfaces.

On the production web URL, portrait phones use the separate mobile layout; rotating to landscape
switches to the horizontal AppShell used by Laptop/Wide. Desktop and Tauri always use AppShell.

> On GitHub, switch the branch selector to **`laptop-ui`** to view this branch's overview and visual
> handoff. The root `README.md` is intentionally written for this branch.

## Find a file quickly

| I want to change... | Start here |
|---|---|
| A widget's behavior or content | `src/components/widgets/` and its matching `src/styles/widgets/` file |
| Widget frame, Compact density, or grid placement | `src/components/glass/GlassCard.tsx`, `src/styles/widget-frame/widget-size-compact-laptop.css`, `src/components/grid/DashboardGrid.tsx` |
| A theme's colors and glass material | `src/styles/themes/`; CSS loading order is in `src/styles/index.css` |
| Phone layout/navigation | `src/components/mobile/`, `src/components/layout/MobileLayout.tsx`, `src/styles/mobile-*.css` |
| Desktop host window | `src-tauri/` (Tauri) or `native-shell/Glassday.WinUI/` (WinUI) |
| Login/sync database | `src/context/`, `src/lib/`, `supabase/schema.sql` and `supabase/migrations/` |
| Icons, fonts, backgrounds | `public/`; editable/source icon sheets live in `public/workspace-icon-sources/` |
| Run/install/update instructions | [Windows desktop guide](docs/guides/windows-desktop-run-install-update.md) |
| UI files and design handoff | [UI architecture](docs/UI_ARCHITECTURE.md), [CSS structure](docs/CSS_STRUCTURE.md), [Figma guide](docs/FIGMA_GUIDE.md), [color tokens](docs/FIGMA_COLOR_REFERENCE.md), [direct CSS color audit (advanced; not a token list)](docs/FIGMA_DIRECT_COLORS.md) |

Mobile QA captures are grouped in `docs/assets/mobile-qa/`; design diagrams are in `docs/assets/`. Generated `dist/`, `node_modules/`, `src-tauri/target/`, local logs and `test-results/` are not source-code entry points.

## Laptop dashboard wireframe

The frame below shows the intended hierarchy: app shell, workspace navigation, top bar, and a grid of
widgets. Each widget shares one header and body frame; only the content inside the body varies.

![Glassday laptop dashboard wireframe](docs/assets/laptop-ui-wireframe.svg)

## Figma design system

The Figma handoff keeps common spacing, typography, and widget structure together. Theme variables
describe each palette and surface/material; the guide documents how to model themes without variable
modes on Starter and how to organize typography variables and reusable text styles.

- **Figma design system, token mapping, and component specification:** [Figma Guide](docs/FIGMA_GUIDE.md)
- **UI, TSX and CSS map:** [UI Architecture](docs/UI_ARCHITECTURE.md)

### Shared widget tokens

| Token group | Laptop baseline | Responsibility |
|---|---:|---|
| Card-to-card gap | 8px in Compact; 12px row gap in Wide | Space outside each grid widget |
| Frame inset | 8px in Compact; 12–16px responsive in Wide | Shared header/body padding |
| Title / subtitle | 13px / 10.5px in Compact | Shared frame typography, with density per viewport |
| App / widget / inner card / control radius | 20px / 16px / 10px / 8px | Shared shape ladder; only Pixel Desk is square |
| Theme surface | Per theme | Color, translucency/blur, border, and shadow |

Figma token names map to CSS variables in `src/styles/foundation/layout-tokens.css`,
`src/styles/widget-frame/widget-size-and-spacing.css`, and `src/styles/themes/*.css`. The handoff guide includes the full variable table, frame
construction, component variants, and review checklist.

![Glassday widget design system map](docs/assets/laptop-ui-system-map.svg)

## Theme preview board

The same widget frame is reused in each theme. Glass themes use a visible backdrop and translucent,
blurred widget surfaces. Pixel Desk keeps Windows 95 square corners; Pink Diary stays rounded.
Compact density changes spacing and type across themes without changing their colors.

![Glassday laptop theme preview board](docs/assets/laptop-ui-theme-board.svg)

## What is in this branch

- React + TypeScript desktop dashboard, shared by the Tauri shell and WinUI WebView2 shell.
- Draggable and resizable workspace grid with separate saved layouts for Wide and Laptop modes.
- Shared widget frame and typography tokens, with theme-controlled visual surfaces.
- Widgets for today focus, alerts, calendar, career, study, timer, memo, journal, habit tracking,
  money, and mood.
- Mobile-facing improvements that also apply to shared widgets, including the Habit Tracker editing
  flow and shared widget title surfaces.

## Run locally

```bash
npm install
npm run dev
```

### Laptop phone preview

The always-available laptop preview is served by a separate Vercel project and follows the main
`laptop-ui` branch:

**https://glassday-mobile-preview.vercel.app/mobile-preview.html**

Open that page on the laptop to see the latest `laptop-ui` deployment inside an iPhone 17-sized frame.
The **Production** tab loads `https://glassday.vercel.app/` at the same 402 × 874 viewport, so it shows
the actual mobile layout. The default address deliberately has no `layout=laptop` override. Every push
to `laptop-ui` updates the branch view; use **미리보기 새로고침** after Vercel finishes deploying.
Turn on **Hover CSS class** in Branch preview to see an element's tag and classes. Production's
cross-origin frame cannot expose its DOM to the inspector.

For live local changes before pushing, run:

```bash
npm run dev:mobile-preview
```

Open `http://127.0.0.1:5180/tools/mobile-preview.html` on the laptop. This local page uses the live
Vite app at a 402 × 874 CSS-pixel viewport, so changes appear without a deploy.

Useful project checks:

```bash
npm run lint
npm run build
```

## Where to make changes

| Change | Start here |
|---|---|
| Common widget spacing and typography | `src/styles/foundation/layout-tokens.css` → `src/styles/widget-frame/widget-size-and-spacing.css`; Compact override: `src/styles/widget-frame/widget-size-compact-laptop.css` |
| Desktop grid and the gap between widgets | `src/components/grid/DashboardGrid.tsx` (`GRID_SETTINGS`); Wide fallback: `--gd-widget-outer-gap` |
| Shared widget frame markup | `src/components/glass/GlassCard.tsx` |
| One widget's inner content | `src/components/widgets/` and `src/styles/widgets/` |
| Theme colors, surfaces, borders, shadows | `src/styles/themes/[name].css` |
| Mobile frame and responsive behavior | `src/styles/widget-frame/widget-size-mobile.css`, `src/styles/mobile-*.css` |
| CSS import order | `src/styles/index.css` |

See [docs](docs/) for component maps, token mappings, and design handoff notes.
