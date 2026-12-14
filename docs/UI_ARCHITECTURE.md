# Glassday UI Architecture

이 문서는 현재 저장소의 실제 import, component usage, className, Context, storage 연결을
기준으로 작성한 UI 구조 지도다. 화면을 잘 모르는 사람도 화면에서 TSX, CSS, 데이터
파일까지 따라가며 각 파일의 책임과 연결 관계를 이해할 수 있도록 한다.

> 모바일 화면의 세부 파일 지도와 처음부터 위젯을 추가하는 단계는
> [모바일 UI 파일 지도](mobile-ui-map.md)를 함께 참고한다. 이 문서는 현재 연결 구조를
> 기록하며 실제 기능/시각 설계는 Figma 시안과 제품 요구사항에서 결정한다.
>
> Figma 파일에 넣을 화면과 컴포넌트 구성은 [Figma Guide](FIGMA_GUIDE.md)를 참고한다.

## 1. 전체 UI 구조

```text
src/main.tsx
└─ App
   ├─ CloudSyncProvider
   │  └─ DashboardDataProvider
   │     ├─ AppShell
   │     │  ├─ Wide Mode: App Shell Surface
   │     │  │  ├─ Sidebar
   │     │  │  │  └─ WorkspaceTabsNav
   │     │  │  ├─ Topbar
   │     │  │  │  ├─ Wide/Laptop Mode Toggle
   │     │  │  │  ├─ Settings Action
   │     │  │  │  └─ Edit Action
   │     │  │  └─ DashboardGrid
   │     │  │     └─ React Grid Layout / Widget instances
   │     │  └─ Compact Mode: 720x540 WinUI/Tauri target (layout key: laptop)
   │     │     ├─ Laptop Chrome
   │     │     └─ 동일한 Sidebar + Topbar + DashboardGrid shellContent
   │     └─ SettingsModal Portal
   └─ 전역 CSS import: src/styles/index.css
```

`AppShell`은 Wide와 Laptop에서 기능이 다른 두 앱을 만들지 않는다. 같은 `shellContent`를
Wide surface 또는 movable Laptop preview 안에 배치한다. Widget 데이터는 공유하고 Grid
layout만 `DashboardLayoutMode`별로 따로 저장한다.

### Portal / Floating Layer

```text
document.body
├─ FloatingWindow Portal
│  ├─ Calendar Event Window
│  ├─ Memo Window
│  ├─ Money Detail Window
│  ├─ Study Detail Window
│  └─ Timer Window
├─ CareerWidget custom Portal
│  └─ Career Detail Window
└─ SettingsModal custom Portal
   └─ Settings Window
```

공통 `FloatingWindow`는 이동, resize, rect persistence, title bar/body 구조를 제공한다.
Career와 Settings는 현재 각 파일 안의 custom portal/drag 구현을 사용한다. 모든 floating
layer가 같은 구현이라고 가정하면 안 된다.

## 2. Widget이 Dashboard에 나타나는 과정

1. `src/types/workspace.ts`는 Widget ID에 붙이는 타입 이름(`WidgetId`, 현재 `string` 별칭)을 제공한다. 실제 사용하는 ID 목록은 다음 Registry에 있다.
2. `src/constants/widgets.ts`의 `widgetRegistry`가 label, category, default size metadata를 연결한다.
3. `src/components/grid/DashboardGrid.tsx`의 `widgetMap`이 `WidgetId`를 실제 React component로 변환한다.
4. `src/components/grid/gridDefaults.ts`가 Wide/Laptop 및 `lg/md/sm`의 초기 16-column 좌표를 제공한다.
5. `src/constants/dashboardTabs.ts`가 Workspace별 Widget 목록과 초기 layout 사본을 만든다.
6. `src/hooks/useDashboardTabs.ts`가 사용자 tab/layout을 저장하고 신규 default Widget을 병합한다.
7. `DashboardGrid`가 active tab의 `widgetIds`와 현재 mode layout을 `react-grid-layout`에 전달한다.

### 반드시 일치해야 하는 key

```text
WidgetId
= widgetRegistry key
= DashboardGrid.widgetMap key
= GridLayoutItem.i
= DashboardTab.widgetIds item
```

`money`의 이전 호환 이름인 `wealth`는 `DashboardGrid`에서만 alias로 처리된다. 새 layout에는
현재 registry key인 `money`를 사용한다.

### Grid 기준

- 내부 breakpoint: `lg = 980`, `md = 620`, `sm = 0`
- 모든 breakpoint column: `16`
- Laptop: `rowHeight = 46`, `margin = 10`
- Wide: `rowHeight = 52`, `margin = 14`
- 실제 값: `src/components/grid/DashboardGrid.tsx`
- 초기 좌표: `src/components/grid/gridDefaults.ts`
- 저장된 사용자 좌표: `glassday.dashboard.tabs.v1`

## 3. 파일 연결표

| UI 영역 | React 파일 | CSS 파일 | Data / Context | Type | Theme 연결 | Grid 등록 |
|---|---|---|---|---|---|---|
| Root | `src/App.tsx` | `foundation/base.css`, `responsive/screen-size-breakpoints.css` | CloudSyncContext, DashboardDataContext | `workspace.ts` | `constants/themes.ts` | - |
| App Shell | `components/layout/AppShell.tsx` | `app/layout-modes.css`, `foundation/base.css` | local UI state | `DashboardLayoutMode` | 모든 Theme CSS | - |
| Sidebar | `components/layout/Sidebar.tsx` | `foundation/base.css`, `responsive/screen-size-breakpoints.css`, Theme CSS | useDashboardTabs | DashboardTab | Theme별 sidebar override | - |
| Topbar | `components/layout/Topbar.tsx` | `app/controls.css`, `responsive/screen-size-breakpoints.css`, Theme CSS | layout/edit/settings callback | `DashboardLayoutMode` | Theme별 topbar override | - |
| Workspace Tabs | `components/layout/WorkspaceTabsNav.tsx` | `responsive/screen-size-breakpoints.css`, Theme CSS | useDashboardTabs | DashboardTab | icon/theme event | - |
| Dashboard Grid | `components/grid/DashboardGrid.tsx` | `app/dashboard-grid.css`, `fixes/late-fixes-layout-and-themes.css` | useDashboardTabs | GridLayoutItem, WidgetId | 공통 surface token | Renderer |
| Floating Window | `components/common/FloatingWindow.tsx` | `app/floating-windows.css` | rect localStorage | FloatingWindowProps | Theme/Widget overrides | - |
| Glass Card | `components/glass/GlassCard.tsx` | `foundation/layout-tokens.css`, `widget-frame/widget-size-and-spacing.css` | props | GlassCardProps | themes/*.css | 모든 Widget |
| Settings | `components/settings/SettingsModal.tsx` | `app/app-shell.css`, `app/settings-dialog.css` | CloudSyncContext, backup/fonts/themes | ThemeId | 모든 Theme preview/override | - |
| Today Focus | `components/widgets/TodayFocusWidget.tsx` | `widgets/today-focus.css` | DashboardDataContext, local tasks, Memo preview | local types | Theme surface | `today` |
| Alert Center | `components/widgets/AlertCenterWidget.tsx` | `widgets/alert-center.css` | localStorage readers, studyUtils | local AlertItem | tone + Theme | `alerts` |
| Calendar | `components/widgets/CalendarWidget.tsx` | `widgets/calendar.css` | DashboardDataContext | `dashboard.ts` | event color + Theme | `calendar` |
| Career | `components/widgets/CareerWidget.tsx` | `widgets/career.css` | DashboardDataContext | `dashboard.ts` | Theme surface | `career` |
| Study | `components/widgets/StudyWidget.tsx` | `widgets/study.css` | useLocalStorage, studyUtils | `study.ts` | subject color + Theme | `study` |
| Timer | `components/widgets/TimerWidget.tsx` | `widgets/timer.css` | usePomodoroTimer | `study.ts` | semantic accent | `timer` |
| Memo | `components/widgets/MemoWidget.tsx` | `widgets/memo.css` | useLocalStorage, fonts/themes | local MemoNote | paper palette + Theme | `memo` |
| Daily Journal | `components/widgets/DailyJournalWidget.tsx` | `widgets/journal.css` | journalUtils | `journal.ts` | inner surface token | `journal` |
| Habit Tracker | `components/widgets/HabitTrackerWidget.tsx` | `widgets/habit-tracker.css` | useLocalStorage | local Habit[] | shared surface tokens | `habitTracker` |
| Money | `components/widgets/MoneyWidget.tsx` | `widgets/money.css` | useLocalStorage, moneyUtils | `money.ts` | category color + Theme | `money` |
| Mood | `components/widgets/MoodWidget.tsx` | `widgets/mood.css` | useLocalStorage | local MoodValues | metric accent + Theme | `mood` |

## 4. Theme Map

### 활성 Theme

| ThemeId | CSS 파일 | 적용 selector |
|---|---|---|
| `pastel` | `styles/themes/pastel.css` | `.theme-pastel` |
| `glass-light` | `styles/themes/glass-light.css` | `[data-theme="glass-light"]`, `.theme-glass-light` |
| `glass-dark` | `styles/themes/glass-dark.css` | `[data-theme="glass-dark"]`, `.theme-glass-dark` |
| `aurora` | `styles/themes/aurora.css` | `[data-theme="aurora"]`, `.theme-aurora` |
| `mac-core` | `styles/themes/mac-core.css` | `[data-theme="mac-core"]`, `.theme-mac-core` |
| `pixel-desk` | `styles/themes/pixel-desk.css` | `[data-theme="pixel-desk"]`, `.theme-pixel-desk` |
| `retro` | `styles/themes/retro.css` | `[data-theme="retro"]`, `.theme-retro` |

저장된 과거 `glass` 테마 값은 `constants/themes.ts`에서 `glass-light`로 migration된다.

### Theme 적용 경로

```text
SettingsModal Theme Card
→ applyTheme(themeId)
→ html/body: theme-{id} class + data-theme={id}
→ base token override + Theme-specific selector
→ GlassPanel / GlassCard / Controls / Widget inner surface / Floating Window
```

Aurora는 `applyTheme()`에서 `.theme-glass-dark` compatibility class도 받아 기존 dark Widget
selector를 재사용한 뒤 `aurora.css`에서 surface를 재정의한다.

### 주요 Token 그룹

- Base color: `--background`, `--foreground`, `--card`, `--card-foreground`
- Semantic: `--primary`, `--primary-foreground`, `--muted`, `--muted-foreground`
- Control: `--border`, `--input`, `--ring`
- Radius: `--gd-radius-app`, `--gd-radius-panel`, `--gd-radius-widget`, `--gd-radius-card`
- App surface: `--gd-app-bg`, `--gd-app-border`, `--gd-app-shadow`, `--gd-app-filter`
- Widget surface: `--gd-surface-bg`, `--gd-surface-border`, `--gd-surface-shadow`, `--gd-surface-filter`
- Inner/control surface: `--gd-inner-bg`, `--gd-inner-border`, `--gd-control-*`
- Spacing: `--gd-space-*`, Widget Frame aliases in `foundation/layout-tokens.css`

Theme 색을 바꿀 때 layout CSS의 `padding`, `gap`, Grid 좌표를 함께 수정하지 않는다.

## 5. Data Flow

### 공통 local persistence

```text
User Interaction
→ Widget handler
→ useLocalStorage setter
→ window.localStorage.setItem
→ patched GLASSDAY_STORAGE_EVENT
→ 같은 탭의 Hook state update
→ Widget re-render
```

다른 브라우저 탭은 native `storage` event를 사용한다. Supabase snapshot 적용은 bulk custom
event를 발생시켜 열린 Widget을 다시 읽게 한다.

### Calendar / Career shared flow

```text
Calendar 또는 Career interaction
→ useDashboardData action
→ DashboardDataContext
→ useLocalStorage
→ calendar/career key 저장
→ Career date ↔ Calendar projection sync
→ 두 Widget re-render
```

Context key:

- `glassday.calendar.events.v1`
- `glassday.career.applications.v2`

`activeCareerDetailId`만 임시 React state이며 새로고침 persistence 대상이 아니다.

### 주요 Widget storage

| Widget / 기능 | Source of Truth | localStorage key |
|---|---|---|
| Dashboard tabs/layout | useDashboardTabs | `glassday.dashboard.tabs.v1` |
| Active Workspace | useDashboardTabs | `glassday.dashboard.activeTab.v1` |
| Layout mode | App | `glassday.dashboard.layoutMode.v1` |
| Study | StudyWidget | `glassday.study.planner.v2` |
| Pomodoro | usePomodoroTimer | `glassday.study.pomodoro.v1` |
| Journal | journalUtils | `glassday.journal.entries.v1` |
| Memo | MemoWidget | `glassday.memo.notes.v2` 및 selection/list/width key |
| Money | MoneyWidget | `glassday.money` |
| Mood | MoodWidget | `glassday.mood` |
| Habit Tracker | HabitTrackerWidget | `glassday.habits.tracker.v1` |
| Today Focus tasks | TodayFocusWidget | `glassday.todayFocus.tasks.v1` |
| Theme | themes.ts | `glassday.theme` |
| Interface font | fonts.ts | `glassday.ui.font.v1` |

### Supabase flow

```text
Local durable data change
→ glassdayStorage allowed-prefix snapshot
→ CloudSyncContext debounce/upload
→ Supabase user_storage_snapshots (user_id당 한 row)
→ 다른 기기 로그인/hydrate
→ compatible snapshot apply
→ GLASSDAY_STORAGE_EVENT bulk
→ Widget re-render
```

Wide/Laptop mode, active tab, Grid layout, theme은 cloud restore 대상에서 제외된 local UI shell이다.
이 경계는 로그인 후 오래된 화면 layout으로 돌아가는 문제를 막는다.

## 6. CSS 연결과 읽는 순서

`src/styles/index.css`의 import 순서는 다음과 같다.

1. `foundation/layout-tokens.css`, `foundation/fonts.css`, `foundation/base.css`
2. `app/app-shell.css`, `app/layout-modes.css`, `app/controls.css`, `app/dashboard-grid.css`, `app/floating-windows.css`
3. 활성 Theme CSS + `themes/*.css`
4. Widget CSS
5. `responsive/screen-size-breakpoints.css`, `fixes/late-fixes-layout-and-themes.css`

### CSS 책임 경계

- `foundation/layout-tokens.css`: 공통 spacing/geometry CSS custom properties
- `foundation/base.css`: global reset and fallback app-shell surface
- `widget-frame/widget-size-and-spacing.css`: one shared desktop Widget Frame geometry and typography layer
- `app/layout-modes.css`: Wide/Laptop shell density
- `app/dashboard-grid.css`: drag/resize/edit state
- `app/floating-windows.css`: 공통 Floating Window layer/shell
- `themes/*.css`: color, material, shadow, blur, theme-specific shape
- `widgets/*.css`: 각 Widget 본문 내부 구성과 container query
- `responsive/screen-size-breakpoints.css`: viewport 기준 App shell/mobile 구조
- `fixes/late-fixes-layout-and-themes.css`: 마지막 safety guard; 신규 디자인을 두는 파일이 아님

## 7. 영향 범위 가이드

### Widget 색상을 바꿀 때

1. 해당 `widgets/*.css`가 semantic token을 쓰는지 확인한다.
2. Theme 공통 변경이면 `themes/*.css` token을 수정한다.
3. 특정 Theme만 바꾸면 해당 `themes/*.css` selector만 수정한다.
4. Calendar/Money/Study의 data palette인지 Theme surface인지 먼저 구분한다.

### Theme를 추가할 때

1. `constants/themes.ts`의 `ThemeId`와 `themeOptions`
2. 새 Theme CSS와 `styles/index.css` import
3. Settings Theme preview selector
4. Sidebar/Topbar/Widget/Floating/Scrollbar override 확인
5. `applyTheme()`의 class/data-theme 적용 및 compatibility 요구 확인

### Widget 기본 크기를 바꿀 때

1. `components/grid/gridDefaults.ts`
2. `constants/dashboardTabs.ts`가 해당 default를 선택하는지 확인
3. `DashboardGrid.tsx`의 min/max size contract 확인
4. 기존 사용자 저장 layout은 자동 교체되지 않는다는 점 확인

### 새 Widget을 등록할 때

1. `types/workspace.ts`의 `WidgetId` 규약을 확인한다. 현재는 `string` 별칭이므로 별도 ID 목록에 값을 추가하지 않지만, 타입을 제한된 목록으로 바꾸는 설계라면 새 값도 등록한다.
2. `constants/widgets.ts` metadata
3. `DashboardGrid.tsx` widgetMap
4. `gridDefaults.ts`의 Wide/Laptop 및 lg/md/sm 좌표
5. `dashboardTabs.ts`의 대상 Workspace widgetIds
6. Widget TSX/CSS와 storage cloud scope

### Floating Window 스타일을 바꿀 때

1. 공통 shell이면 `common/FloatingWindow.tsx` + `app/floating-windows.css`
2. Widget body면 해당 Widget CSS
3. Career/Settings는 custom portal 구현인지 별도 확인
4. Theme별 background/blur/border override 확인
5. z-index와 pointer-events가 Dashboard drag를 막지 않는지 확인

### Widget 데이터를 추가할 때

1. 활성 Type 파일과 normalize/migration helper
2. Context 또는 Widget의 실제 Source of Truth
3. 기존 localStorage key 호환
4. `glassdayStorage.ts`의 cloud allowed prefix 포함 여부
5. backup/import/reset 범위
6. 위젯의 text/badge/form field와 Empty State

### 모바일/App shell을 변경할 때

1. `responsive/screen-size-breakpoints.css`의 viewport breakpoint
2. `app/layout-modes.css`의 Laptop frame token과 혼동하지 않는다.
3. Sidebar/Topbar/WorkspaceTabsNav DOM 구조
4. Widget 내부 변화는 해당 container query에서 처리한다.

## 8. 변경 전 체크리스트

- 지금 수정하는 값이 Theme, Layout, Grid, Widget 내부, Data 중 어느 layer인지 구분했는가?
- WidgetId와 Grid item `i`를 함께 확인했는가?
- viewport media query와 Widget container query를 혼동하지 않았는가?
- `min-width: 0` / `min-height: 0`이 내부 scroll을 위한 제약인지 확인했는가?
- Floating Window가 공통 구현인지 Career/Settings custom portal인지 확인했는가?
- 저장 key/type을 바꿀 때 migration과 Supabase snapshot을 확인했는가?
- legacy/inactive 파일이 아니라 실제 render tree를 수정하고 있는가?

