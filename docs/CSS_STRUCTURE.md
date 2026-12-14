# Glassday TSX와 CSS 연결 지도

이 문서는 코드에서 화면 모양을 찾는 사람을 위한 짧은 길잡이입니다. 모바일 파일 전체 설명과 새 위젯 추가 절차는 [모바일 UI 파일 지도](mobile-ui-map.md), 앱/위젯 UI 코드 구조는 [UI Architecture](UI_ARCHITECTURE.md)에 있습니다. Figma 제작 순서는 [Figma Guide](FIGMA_GUIDE.md)를 봅니다.

## 먼저 알아둘 연결

```mermaid
flowchart LR
  MAIN[src/main.tsx] --> ENTRY[src/styles/index.css]
  APP[src/App.tsx] --> SHELL[화면 레이아웃 TSX]
  APP --> RENDER[WidgetRenderer.tsx]
  RENDER --> WIDGET[위젯 TSX]
  WIDGET --> FRAME[GlassCard.tsx 공통 바깥 틀]
  WIDGET --> CLASS[className 이름]
  CLASS --> WCSS[widgets/name.css]
  CLASS --> MCSS[mobile-name.css]
  ENTRY --> WCSS
  ENTRY --> MCSS
  THEME[themes/*.css] --> SURFACE[색/투명도/blur token]
  SURFACE --> FRAME
  SURFACE --> WIDGET
  LAYOUT[MobileDashboard / DashboardGrid] --> SLOT[WidgetSlot]
  SLOT --> WIDGET
```

- `TSX`는 화면 요소와 동작을 만듭니다. 버튼을 누르면 무엇이 바뀌는지, 어떤 데이터를 표시할지를 담당합니다.
- `className`은 TSX 요소의 이름표입니다. CSS는 이 이름표를 선택해 색, 크기, 간격, 배치를 정합니다.
- `src/styles/index.css`는 CSS 목차이자 실제 로딩 순서입니다. 개별 TSX가 같은 CSS를 중복 import하지 않습니다.
- 기준상 테마는 공통 surface token의 색/재질만 바꿔야 합니다. 현재 Mac Core/Pixel/Retro와
  일부 테마 파일에는 치수·배치 규칙도 남아 있습니다. 자세한 예외는 아래 적합도 표를 봅니다.
- 위젯 하나는 CSS 두 개로 나뉩니다: `widgets/<위젯>.css`(배치·크기·간격)와 `themes/widgets/<위젯>.css`(색·배경·테두리).
  두 파일 모두 맨 위에 목차가 있고, 섹션 번호와 이름이 서로 같습니다.

## 규칙: 위젯 규격은 한 곳에서만 (모든 테마 공통)

- 위젯의 기본 규격(바깥 틀의 길이·높이·안쪽 여백·제목줄 높이·카드 사이 간격·모서리 등)은
  모든 위젯·모든 테마를 통틀어 **`src/styles/widget-frame/`** (값은 `foundation/layout-tokens.css`)만 정한다.
  모바일 규격은 같은 폴더의 `widget-size-mobile.css`.
- `themes/*.css`, `themes/widgets/*.css`: 색·투명도·흐림·테두리 색·그림자만. 길이·여백·위치 선언 금지.
- `widgets/<위젯>.css`: 위젯 **안쪽 내용물**의 배치만. 바깥 틀(`.widget-frame`, `.glass-card`, 제목줄)의
  크기·여백을 다시 정하지 않는다. 본문이 틀을 채우게 하는 `height:100%`·`min-height:0`·`overflow` 정도만 허용.
- 정말 어쩔 수 없는 예외는 선언 바로 위 주석에 "예외: 이유"를 적고, 이 문서 적합도 표에 남긴다.
- 새 테마는 `themes/milky-frosted.css` 처럼 재질 토큰만 덮는 방식으로 만든다.

## 화면별 찾기

| 바꾸고 싶은 것 | 첫 번째로 열 파일 | 이어서 볼 파일 |
|---|---|---|
| 모바일 상단/스크롤/하단 탭 | `src/components/layout/MobileLayout.tsx` | `src/components/layout/MobileNavigation.tsx`, `src/styles/responsive/mobile-app-shell.css` |
| 모바일 위젯 순서/슬롯 | `src/components/mobile/MobileDashboard.tsx` | `WidgetSlot.tsx`, `widget-frame/widget-size-mobile.css` |
| 모든 데스크톱 위젯 제목/아이콘/안쪽 여백 | `src/styles/foundation/layout-tokens.css` | `src/styles/widget-frame/widget-size-and-spacing.css` |
| 카드 사이 바깥 간격 | `src/components/grid/DashboardGrid.tsx` | `src/styles/foundation/layout-tokens.css`의 `--gd-widget-outer-gap` |
| 특정 위젯의 내부 모습 | `src/components/widgets/[Name]Widget.tsx` | `src/styles/widgets/[name].css` |
| 특정 위젯의 모바일 배치 | 위젯 TSX에서 `className` 찾기 | `src/styles/responsive/mobile-app-shell.css` 또는 `widget-frame/widget-size-mobile.css` |
| 테마 색/투명도/blur | `src/styles/themes/[name].css` | `src/styles/themes/app/glass-blur-final-layer.css` |
| Desktop/Laptop 그리드 | `src/components/grid/DashboardGrid.tsx` | `gridDefaults.ts`, `app/dashboard-grid.css`, `fixes/late-fixes-layout-and-themes.css` |
| 새 위젯이 선택 목록에 안 나타남 | `src/constants/widgets.ts` | `WidgetRenderer.tsx`, `DashboardGrid.tsx`, `dashboardTabs.ts` |

## import 순서와 파일 책임

아래는 `src/styles/index.css`의 실제 순서다. 뒤쪽 파일은 같은 우선순위의 앞선 선언을 덮을 수 있으므로,
수정 전 같은 선택자를 `rg`로 검색해 뒤에서 재정의하는 파일도 함께 확인한다.

```text
1. foundation/layout-tokens.css → foundation/fonts.css → foundation/base.css
   공통 수치 → 글꼴 파일 → 전역 초기화/fallback
2. app/app-shell.css → app/layout-modes.css → workspace-appearance-picker.css → app/controls.css
   → app/dashboard-grid.css → app/floating-windows.css → app/command-palette.css
   앱 셸, 표시 모드, 공통 컨트롤, 그리드와 팝업
3. themes/{pastel,glass-light,glass-dark,aurora,mac-core,pixel,retro}.css
   → themes/app/*.css (설정 창·위젯 머리줄·blur) → themes/widgets/*.css (위젯별 색)
   각 테마 파일에서 palette와 semantic material을 정의하고, 앱·위젯별 색 파일이 뒤에서 적용
4. widgets/*.css
   위젯 본문 내부 구성
5. responsive/screen-size-breakpoints.css → fixes/late-fixes-layout-and-themes.css
   뷰포트 구조 전환 → 기존 호환/안전 보정
6. responsive/mobile-app-shell.css → themes/pink-diary.css → app/desktop-window.css
   모바일 화면 → Pink Diary 최종 덮어쓰기 → Tauri 창 호스트
7. widget-frame/widget-size-and-spacing.css → widget-frame/widget-size-mobile.css → app/motion-and-focus.css
   → themes/app/widget-header.css → widget-frame/widget-corner-radius.css
   → widget-frame/widget-stacking-mobile.css → themes/app/glass-blur-final-layer.css
   → themes/app/settings-dialog.css
   데스크톱 프레임 → 모바일 공통 규격 → 동작/표면 마감
```

### 파일별 역할과 현재 적합도

| 묶음 / 파일 | 맡아야 하는 역할 | 현재 적합도와 확인 사항 |
|---|---|---|
| `index.css` | CSS 파일 목록과 cascade 순서 | 적합. 실제 import 순서가 곧 우선순위 계약이다. |
| `foundation/layout-tokens.css` | 공통 spacing, frame typography, control 크기의 원본 값 | 대체로 적합. 앱 셸·모바일·위젯 토큰과 호환 alias가 한 파일에 있어 이름만 보면 범위가 덜 선명하다. |
| `foundation/fonts.css` | 로컬/CDN font-face 선언 | 적합. 크기·배치 토큰은 두지 않는다. |
| `foundation/base.css` | 기본 색/반경/글꼴 및 semantic surface fallback, 문서 reset, 앱 셸 fallback | 적합. theme별 surface 값은 각 `themes/*.css`가 덮어쓴다. |
| `app/app-shell.css` | Settings 창, sidebar, workspace tabs, Tauri layout | 부분 적합. 앱 셸과 Settings 구조가 함께 있어 책임 범위가 넓다. |
| `app/layout-modes.css` | Wide/Laptop 모드 차이 | 적합. |
| `workspace-appearance-picker.css` | workspace/icon appearance picker | 적합. |
| `app/controls.css` | 공통 버튼·입력·segmented-control 구조와 상태 | 대체로 적합. theme별 appearance는 다른 층에서 덮는다. |
| `app/dashboard-grid.css` | 그리드, drag/resize/edit interaction | 적합. 실제 카드 간격 값은 `DashboardGrid.tsx`와 `foundation/layout-tokens.css`가 연결한다. |
| `app/floating-windows.css` | 공통 floating window 구조/층위 | 적합. 표면 재질은 theme/final surface layer와 함께 결정된다. |
| `app/command-palette.css` | command palette, quick capture, sync indicator | 적합하지만 세 컴포넌트가 한 파일에 묶여 있다. |
| `responsive/screen-size-breakpoints.css` | viewport에 따른 앱 셸 전환 | 대체로 적합. widget container query는 widget CSS에 남아 있어야 한다. |
| `fixes/late-fixes-layout-and-themes.css` | 정말 필요한 cross-component 안전 보정 | 현재 가장 역할에서 벗어남. 3,500줄대이며 Career/Study/Widget별 배치·간격과 theme별 Mac/Pixel 보정까지 들어 있다. 파일 주석의 “theme 색/위젯 전용 spacing을 넣지 않는다”와 실제 내용이 맞지 않는다. |
| `responsive/mobile-app-shell.css` | 휴대폰 전용 레이아웃 | 방향은 맞지만 6,700줄대로 shell, 위젯별 배치, theme/mobile 예외가 한 파일에 몰려 있다. 모바일 스타일의 단일 책임 파일이라고 보기 어렵다. |
| `widget-frame/widget-size-mobile.css` | 모바일 공통 frame, touch, spacing | 부분 적합. 공통 geometry 외에 radius, memo 전용 surface/shape, 개별 widget selector도 포함하고 `responsive/mobile-app-shell.css`와 일부 규칙이 겹친다. |
| `widget-frame/widget-stacking-mobile.css` | 세로 카드 흐름과 자동 높이 슬롯 안전성 | 적합. 모바일 카드의 배치 계약만 담당한다. |
| `widget-frame/widget-size-and-spacing.css` | Desktop/Tauri 위젯 header/body/title/icon 공통 geometry와 frame 배경 연결 | 적합. theme의 semantic token을 모든 데스크톱 widget root에 연결한다. |
| `themes/app/widget-header.css` | 공통 header의 테마별 색/재질 | 적합. frame 크기는 바꾸지 않는다. |
| `widget-frame/widget-corner-radius.css` | 공통 radius scale 적용 | 부분 적합. 데스크톱과 모바일 규칙을 모았지만 모바일 radius 규칙 일부가 `widget-frame/widget-size-mobile.css`에도 남아 있다. |
| `themes/app/glass-blur-final-layer.css` | glass/floating layer의 최종 blur 적용 | 부분 적합. theme token을 쓰는 곳과 고정 blur 값을 직접 쓰는 곳이 함께 있다. |
| `app/motion-and-focus.css` | hover/focus/motion/reduced-motion | 적합. |
| `app/desktop-window.css` | Tauri host의 투명 배경, native window edge, host 전용 셸/본문 글자 밀도 | 대체로 적합. Tauri에서만 적용되는 표시 모드 규칙이 함께 있다. |
| `themes/pastel.css`, `aurora.css`, `glass-dark.css` | theme palette, 배경, 표면 재질 | 대부분 적합. scrollbar 같은 작은 control geometry는 예외로 섞여 있다. |
| `themes/glass-light.css` | Glass Light palette/material과 backdrop | 부분 적합. 표면 규칙 외에 scrollbar 크기 등 치수 선언이 있다. |
| `themes/mac-core.css` | Mac Core palette와 macOS appearance | 현재 기준 위반. title/header 높이, padding, font-size, 버튼/아이콘 크기 등 geometry까지 바꾼다. |
| `themes/pixel-desk.css`, `themes/retro.css` | Pixel/Retro palette와 Windows식 표면/모양 | 현재 기준 위반. 제목줄 높이, control 크기·간격, 위치를 직접 정한다. 사각 radius 예외와 별개로 sizing/spacing이 공통 프레임을 덮는다. |
| `themes/pink-diary.css` | Retro ID에 연결된 Pink Diary palette와 surface | 대체로 적합. 최종 theme layer이므로 적용 순서를 기억해야 한다. |
| `themes/widgets/career.css` | Career 카드/보드의 theme 재질 | 부분 적합. `@media`/`@container` 재배치 규칙도 들어 있다. |
| `themes/widgets/diary-workspace.css` | Diary canvas/note 색과 표면 | 적합도 높음. canvas geometry는 `widgets/diary-workspace.css` 소유다. |
| `themes/widgets/memo.css` | Memo 종이/목록/편집기 표면과 색 | 부분 적합. 여러 `@media`/`@container` 안에 배치 규칙도 들어 있다. |
| `themes/widgets/money.css` | Money 카드/컨트롤 표면과 색 | 부분 적합. `@container` 분기와 크기 기반 재배치가 들어 있다. |
| `themes/widgets/mood.css` | Mood row surface/accent | 대체로 적합. 다만 radius도 직접 선언해 공통 radius 파일과 경계가 겹친다. |
| `themes/app/settings-dialog.css` | Settings 창/미리보기 표면과 backdrop | 대체로 적합. Settings 구조와 분리된 마지막 표면 레이어다. |
| `themes/widgets/study.css` | Study panel/control 재질 토큰 연결 | 대체로 적합. 레이아웃은 `widgets/study.css`가 담당해야 한다. |
| `themes/widgets/timer.css` | Timer 카드 표면/색 | 부분 적합. radius와 border 같은 모양 규칙이 공통 frame appearance와 겹치는지 검토가 필요하다. |
| `widgets/today-focus.css` | Today Focus 본문 배치와 상태 | 적합. 공통 바깥 프레임은 공유한다. |
| `widgets/today-focus.css` | Today Tasks 스타일과 이전 Today Mini | 부분 적합. 현재 TSX에서 쓰지 않는다고 주석된 `.today-mini-*` legacy 규칙이 남아 있다. |
| `widgets/alert-center.css` | 알림 목록/행/심각도 상태 | 적합. |
| `widgets/calendar.css` | 날짜·주·월 보기, 달력 이벤트와 내부 팝오버 | 적합한 위젯 범위지만 3,500줄대로 규모가 크다. |
| `widgets/career.css` | Career 요약/필터/리스트/board/detail 내부 | 적합한 위젯 범위지만 3,300줄대로 규모가 크다. 공통 frame geometry를 여기서 다시 정의하면 안 된다. |
| `widgets/habit-tracker.css` | Habit Tracker 내부 rows와 density | 적합. container query는 카드 내부 반응형에 한정한다. |
| `widgets/journal.css` | Daily Journal 내부 날짜/요약/섹션/스크롤 | 적합. |
| `widgets/memo.css` | Memo list/workspace/editor 내부와 상태 | 적합. note별 글꼴/종이 데이터와 widget frame geometry는 구분해야 한다. |
| `widgets/money.css` | Money 화면/거래/상세 내부 | 적합. detail 내부 스크롤과 차트 색 데이터는 widget 책임이다. |
| `widgets/mood.css` | Mood metric rows와 편집 상태 | 적합. row 표면 토큰 값은 theme surface와 공유한다. |
| `app/settings-dialog.css` | Settings component 내부 구조/상태 | 부분 적합. Settings 바깥 창 구조는 `app/app-shell.css`와 `app/floating-windows.css`, 표면은 `themes/app/settings-dialog.css`에도 분산돼 있다. |
| `widgets/study.css` | Study planner/timeline/detail 내부 | 적합. `fixes/late-fixes-layout-and-themes.css`에 남은 Study spacing 보정과 겹치는 부분은 정리 대상이다. |
| `widgets/timer.css` | Timer 모드/시계/액션/내부 설정 | 적합. floating shell은 detached/overlay 계층을 따른다. |
| `widgets/diary-workspace.css` | Diary workspace canvas와 이동 가능한 note block | 적합. 좌표/resize는 grid engine 책임이다. |
| `app/widget-popout-window.css` | 분리 창 안의 공통 shell | 적합. 위젯 본문은 기존 위젯 CSS를 재사용한다. |

### 이 검토에서 확인된 우선 정리 항목

1. `fixes/late-fixes-layout-and-themes.css`에서 widget별 간격·치수는 원래 소유자인 token/widget CSS로 옮기고, 실제 safety rule만 남긴다.
2. `widget-frame/widget-size-mobile.css`와 `responsive/mobile-app-shell.css`의 radius/위젯별 예외를 분리해 공통 모바일 geometry 한 곳과 각 위젯 콘텐츠 파일로 귀속시킨다.
3. Mac Core/Pixel/Retro의 frame 치수·spacing·title typography를 공통 frame token으로 되돌리고, 테마에는 표면/색/테두리/그림자와 의도된 shape 차이만 남긴다.
4. (완료) 위젯 색은 `themes/widgets/<위젯>.css`, 배치는 `widgets/<위젯>.css`로 나눴고 `today.css`는 `today-focus.css`에 합쳤다.

이 표는 CSS selector 및 import 순서를 읽어 판단한 책임 검토다. 브라우저에서 모든 theme×widget 조합을 시각 비교한 결과를 뜻하지는 않는다.

## 새 위젯을 추가할 때

1. Figma에서 카드/제목/본문/반복 행/빈 상태와 편집 상태를 정의합니다.
2. `src/types/workspace.ts`의 위젯 ID 규약을 확인하고 `src/constants/widgets.ts`에 표시 이름/설명을 등록합니다.
3. `src/components/widgets/[Name]Widget.tsx`에서 UI와 상호작용을 만들고, 내부 요소에 읽을 수 있는 `className`을 부여합니다.
4. `src/components/widgets/WidgetRenderer.tsx`와 `src/components/grid/DashboardGrid.tsx`에서 실제 React component 연결을 추가합니다.
5. `src/components/grid/gridDefaults.ts`와 `src/constants/dashboardTabs.ts`에 기본 크기/표시 탭을 정합니다.
6. `src/styles/widgets/[name].css`에서 내부 스타일을 만들고, 모바일 조정은 기존 모바일 CSS 책임에 맞춰 넣습니다.
7. `src/styles/index.css`에 파일을 한 번만 연결하고, Figma/코드 파일 지도를 업데이트합니다.

위젯 ID, 저장 데이터, 모바일 예외까지 포함한 자세한 단계는 [모바일 UI 파일 지도](mobile-ui-map.md)의 “새 위젯을 실제 앱에 추가할 때”를 따릅니다. 사용자가 이미 저장한 ID를 바꾸면 기존 배치와 연결이 끊길 수 있으니 ID 변경에는 migration이 필요합니다.

## CSS 우선순위와 `!important` 사용 규칙

스타일 충돌은 이 순서로 해결합니다.

1. 모든 테마에서 같은 모양이어야 하는 구조·간격은 공통 컴포넌트 또는 공통 반응형 파일 한 곳에 둡니다.
2. 테마별 차이는 테마 파일에서 토큰을 바꾸거나, 해당 테마 아래의 좁은 선택자로 색·재질처럼 필요한 값만 덮어씁니다.
3. 위젯별 차이는 위젯 CSS에 둡니다. 모바일에서도 실제 차이가 필요한 속성만 모바일 파일에서 바꿉니다.
4. 충돌은 먼저 `src/styles/index.css`의 import 순서와 선택자 범위로 해결합니다. 선택자를 불필요하게 길게 만들거나 같은 규칙을 마지막 파일에 복사하지 않습니다.
5. `!important`는 일반 규칙과 import 순서로 해결할 수 없는 외부 라이브러리의 inline 스타일 또는 브라우저 제어처럼 구체적인 이유가 있을 때만 사용하고, 같은 규칙에 이유를 주석으로 남깁니다.

### 점검 현황

2026-11-30 현재 `src/styles`에는 CSS 53개가 있습니다. 이번 정리에서 역할이 겹치던 `responsive-widgets.css`와 `theme-surfaces.css`를 제거했습니다. 11월 25일 이전 점검은 49개 파일에서 `!important` 약 6,500곳을 기록했지만, 이번 검토에서는 전체 개수를 다시 세지 않았으므로 그 수치를 현재치로 보지 않습니다. 모바일 레이아웃, Retro/Pixel 스킨, Calendar/Career 보정에 규칙이 몰려 있다는 점과 중복 선택자가 남아 있다는 점은 현재 코드에서도 확인됩니다. 전체 선언을 한 번에 삭제하면 테마와 그리드 크기별 동작이 바뀔 수 있어, 아래 우선 항목처럼 원래 책임 위치로 옮기며 확인해야 합니다.

이번 정리에서는 공통 compact widget header의 반복 정의를 하나로 합쳤고, Journal 섹션 제목과 모바일 공통 위젯 제목의 중복 정렬 규칙을 제거했습니다. `!important` 전체 수를 줄이는 후속 정리에서는 파일별 선언을 공통 규칙·테마 예외·외부 라이브러리 보정으로 구분하고, 각각을 원래 소유 파일로 옮긴 뒤 화면 결과를 확인해야 합니다. 이 수치는 완료 기준이 아니라 추적용 기준점입니다.
