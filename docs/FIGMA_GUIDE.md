# Glassday Figma Guide

이 문서는 기존 Figma Variables와 Components를 재사용해 Glassday의 대시보드 화면을 구성하는 초보자용 안내다. 화면 설계와 코드 구현은 자동 동기화되지 않으므로, 디자인 결과를 코드에 반영할 때는 연결된 TSX/CSS를 확인한다. 코드 파일의 전체 연결 관계는 [UI Architecture](UI_ARCHITECTURE.md)에서 확인한다.

제품 화면 이름은 크기와 쓰임을 기준으로 구분한다. `Compact Dashboard`는 원래 목표인 데스크톱 위젯 대시보드로, 여러 위젯을 한 화면에 담는 `720 × 540` 화면이다. 큰 비교 화면은 `Wide Dashboard`, 휴대폰 화면은 `Mobile Dashboard`라고 부른다. 코드의 기존 layout key `laptop`은 호환성을 위해 유지한다.

> 코드 기준일: 2026-12-04. 이 문서는 Figma 파일을 자동 생성하거나 코드와 양방향 동기화하지 않는다. WinUI/Tauri 실행 및 설치 방식은 [Windows 데스크톱 실행·설치·업데이트 안내](guides/windows-desktop-run-install-update.md)를 본다.

## 1. Figma 파일에 넣을 것

이미 만든 Variables와 Components를 새로 만들지 말고 먼저 재사용한다. 무료 플랜에서 페이지를 늘리기 어렵다면 기존 파일의 세 페이지 안에 아래처럼 Section을 둔다.

| Page                       | 여기 넣을 내용                                                    | 쉬운 설명                             |
| -------------------------- | ----------------------------------------------------------------- | ------------------------------------- |
| `01 Design System`       | 기존 Variables, Text/Effect Styles, 공통 버튼·입력·Widget Frame | 색, 글씨, 간격과 반복 요소의 기준     |
| `02 Widget Library`      | Calendar, Career, Memo 등 위젯 컴포넌트와 상태                    | 위젯 하나씩 조립 가능한 부품으로 정리 |
| `03 Screens + Prototype` | 테마별 실제 대시보드 화면, 크기별 화면, 클릭 연결, QA             | 완성 화면을 비교하고 눌러보는 곳      |

Figma Starter에서도 **Variable Collection과 Variable을 만들 수 있다.** 제한되는 것은 컬렉션 생성이 아니라, 한 변수에 여러 문맥 값을 두고 전환하는 **Variable Modes**다. 따라서 이미 만든 컬렉션은 그대로 사용하면 된다. Starter에서는 각 테마/화면 크기의 값을 별도 변수 이름으로 보관하고, 여러 값의 묶음은 Text Style 같은 Style로 만든다. 컬렉션에 자동으로 있는 기본 모드 하나만 보이는 것은 정상이며, 여러 모드가 없어도 컬렉션과 변수를 계속 만들고 적용할 수 있다. [Figma 페이지 안내](https://help.figma.com/hc/en-us/articles/360038511293-Create-and-manage-pages), [Variables 안내](https://help.figma.com/hc/en-us/articles/14506821864087-Overview-of-variables-collections-and-modes), [플랜 기능 비교](https://help.figma.com/hc/en-us/articles/360040328273-Compare-Figma-plans-and-features)

**용어 구분**: Collection은 변수를 담는 서랍, Variable은 색/숫자/문자 같은 재사용 값, Mode는 한 컬렉션 안에서 같은 변수의 값을 바꿔 끼우는 열이다. Collection을 만들 수 있는데 Mode 열을 추가할 수 없는 상황은 모순이 아니다.

## 2. 화면 크기와 이름

세 화면은 모두 **대시보드 전체**를 뜻한다. `Widget/Calendar`처럼 위젯 하나를 뜻하는 이름과 혼동하지 않도록 각 화면 이름에 `Dashboard`를 붙인다.

| Figma 표시 이름       |        기준 크기 | 용도                                                                                                            | 코드 연결                                                                                  |
| --------------------- | ---------------: | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `Compact Dashboard` |   `720 × 540` | 여러 위젯을 담는 원래 목표의 컴팩트 데스크톱 대시보드; 공통 위젯보다 글씨·컨트롤·간격을 한 단계 조밀하게 표시 | `AppShell` / `DashboardGrid`; layout key `laptop`; `compact-dashboard-density.css` |
| `Wide Dashboard`    | `1440 × 1024` | 넓은 브라우저 화면에서 비교·편집                                                                               | `AppShell` / `DashboardGrid`                                                           |
| `Mobile Dashboard`  |   `402 × 874` | iPhone 18 Pro / iPhone 17 크기의 세로 모바일 기준 화면                                                          | `MobileLayout` / `MobileDashboard`                                                     |

위 수치는 Figma와 QA용 **기준 프레임**이다. 데스크톱 웹이나 모바일 웹을 이 크기로 고정하지 않는다. iPhone 17/18 Pro의 화면 패널은 1206×2622 물리 픽셀이지만 웹 레이아웃 기준은 약 402×874 CSS px(3배율)이며, Safari 주소창과 safe area 때문에 실제 콘텐츠 높이는 달라질 수 있다. 출처: [Apple iPhone 17 사양](https://www.apple.com/iphone-17/specs/), [Apple iPhone 18 Pro 사양](https://support.apple.com/en-euro/148590), [CSS viewport 참고표](https://viewport.al/guides/iphone-viewport-sizes). Figma에서 각 화면으로 빠르게 이동할 수 있도록 Prototype에 `Compact`, `Wide`, `Mobile` 버튼을 연결한다. 이는 Figma 시안 안의 탐색용 연결이며, 앱에 새 UI 기능이 생긴다는 뜻은 아니다. 실제 Tauri 창은 좁아져도 모바일 셸로 자동 전환되지 않는다. 세로 모바일 웹만 `MobileLayout`을 사용한다.

## 3. 파일 정리 방식

컴포넌트 재사용이 쉬운 Widget Library는 **위젯별로** 모으고, 실제 제품 화면을 훑어보는 Screens는 **테마별로** 모은다. 같은 위젯을 테마마다 복제하지 않고, 화면을 구성할 때 현재 테마 스타일을 적용한다.

```text
01 Design System
  Collections / Theme Colors
  Collections / Layout
  Styles / Color
  Styles / Text
  Styles / Effect
  Styles / Layout Grid
02 Widget Library
  Widget / Calendar
    Viewport = Compact Dashboard | Wide Dashboard | Mobile Dashboard
    State = Default | Empty | Editing
  Widget / Career
  Widget / Memo
03 Screens + Prototype
  Theme / Pastel
    Compact Dashboard / 720x540
    Wide Dashboard / 1440x1024
    Mobile Dashboard / 402x874
  Theme / Glass Dark
    ...같은 세 화면 크기...
  Theme / Pink Diary
    ...같은 세 화면 크기...
```

여기서 `Widget / Calendar`는 캘린더 **위젯 부품**이고 `Compact Dashboard`는 여러 위젯을 배치한 **화면 전체**다. 따라서 화면 크기 변형을 위젯 자체 이름과 섞지 않는다. Diary는 일반 위젯 그리드가 아니라 `DiaryWorkspace.tsx` 전용 캔버스이므로 Screens 안에 별도 Section으로 둔다.

## 4. 이미 만든 Figma 자산으로 시작하기

1. 기존 파일에서 페이지와 Variables/Components가 있는 위치를 확인한다. 이미 있는 것은 다시 만들지 않는다.
2. 위 페이지 구조에 맞춰 기존 Page 안의 Section을 정리한다. 새 페이지가 꼭 필요할 때만 Starter 제한을 확인한다.
3. 현재 Variables 화면에서는 `Theme Colors` 컬렉션과 그룹을 그대로 둔다. `Theme Colors` 왼쪽의 `aurora` → `color` 그룹을 선택해 값이 CSS와 같은지 먼저 확인한다. 현재 캡처의 두 값은 서로 바뀌어 있으므로 `accent`를 `#EC699C` / Opacity `100%`, `widget-surface-start`를 `#161C31` / Opacity `10%`로 고친다.
4. 이미 있는 `Layout` 컬렉션은 새로 만들지 않는다. 왼쪽 목록에서 선택한 뒤 변수 표 우측 위 `+`를 눌러 Number 변수를 만든다. 먼저 `space/compact/widget/outer-gap = 8`, `space/compact/widget/frame-inset-x = 8`, `space/compact/widget/header-gap = 6`을 추가한다. 나중에 Wide/Mobile 화면을 그릴 때만 그 크기별 변수도 추가한다.
5. `Theme Colors`와 `Layout` Variables를 먼저 확인하고, Text/Effect/Layout Grid Styles를 정리한다. 글꼴과 글자 속성은 Text Style, 그림자/blur는 Effect Style, 실제 프레임 grid는 Layout Grid Style로 저장한다. 일반 여백 숫자를 담는 별도 Figma Style은 없으므로 `Layout` Number Variables를 사용한다.
6. `Compact Dashboard / 720x540` Frame을 먼저 만들고, 앱에서 실제로 쓰는 위젯 구성과 공통 여백을 배치한다.
7. 같은 화면을 복제해 Wide와 Mobile 크기로 바꾸되, 실제 코드에서 다른 셸을 쓰는 부분은 각각 따로 구성한다.
8. Screens에서 테마별 비교 Frame을 만든다. Starter에서는 테마 전환을 Mode로 표현하지 말고 기존 색상 변수를 적용한 정적 Frame으로 비교한다. Compact/Wide/Mobile도 각각의 화면 크기 변수를 사용한다.
9. Prototype 연결과 Description에 코드 파일 연결을 기록한다.

## 5. 이름 붙이는 규칙

Figma 이름에는 `/`를 사용해 Assets 패널에서 계층화한다. 화면 이름에는 대시보드 전체임을 나타내는 `Dashboard`를 붙이고, Description에는 실제 코드 연결을 적는다.

| Figma 자산 | 권장 이름 / 예시 | Description에 기록 |
|---|---|---|
| Color variable | `theme/{theme-id}/color/{role}` 예: `theme/mac-core/color/accent`, `theme/aurora/color/surface-widget` | Color HEX + Opacity, CSS token, Theme CSS 파일과 적용 selector |
| Spacing variable | `space/compact/widget/outer-gap`, `space/wide/widget/outer-gap`, `space/mobile/widget/gap` | `--gd-*` CSS variable, 실제 적용 component |
| Radius variable | `radius/app`, `radius/widget`, `radius/card`, `radius/control` | `--gd-radius-*`, Pixel Desk의 0px 예외 |
| Text style | `compact/widget/title/bold`, `wide/widget/title/bold`, `mobile/widget/title/bold`, `body/default/regular` | 글꼴·크기·이름 있는 굵기·행간을 지정하고 CSS token/파일을 기록 |
| Effect style | `glass/light/widget-surface`, `glass/dark/widget-surface`, `glass/light/app-shell`, `glass/dark/app-shell`, `mac-core/window/surface`, `mac-core/window/apple-drop-shadow` | Background Blur/Drop/Inner Shadow와 Theme CSS 또는 캡처 출처 |
| Layout Grid style | `grid/dashboard/compact-12col`, `grid/dashboard/wide-12col`, `grid/dashboard/mobile` | Frame size, columns, gutter, margin, 실제 grid 설정 파일 |
| Component        | `Widget/Frame`, `Widget/Calendar`, `Widget/Money`, `Control/Icon Button`, `Navigation/Workspace Item`                                          | TSX 경로와 CSS 경로                                 |
| Screen frame     | `Theme/Glass Dark/Wide Dashboard/1440x1024`, `Theme/Pink Diary/Mobile Dashboard/402x874`                                                             | 구현/제안 구분, 상태, 테스트 조건                   |

색상 이름은 `theme/{theme-id}/color/{semantic-role}`로 통일한다. 예: `theme/mac-core/color/accent`, `theme/glass-dark/color/text-primary`, `theme/pink-diary/color/surface-widget`. 기존 변수 이름이 있으면 그대로 연결한다. 임시 시안색은 `proposal/` 접두어를 붙인다.

## 6. 코드에 연결하며 정리하는 순서

이미 Foundations, Variables, Components를 만들었다면 다시 만들지 않는다. 아래는 기존 자산을 코드와 대조하고 화면을 조립하는 순서다.

1. 기존 Color Variables를 재사용하고 CSS token과 실제 사용 위치를 Description에 연결한다.
2. 기존 Spacing/Size Variables를 확인하고 코드 token 중 누락된 항목만 추가한다. Compact/Wide/Mobile 값이 실제로 다른 경우에만 분리한다.
3. Text Style은 화면/역할/굵기별로 만든다. 이름은 `compact/widget/title/bold`처럼 Compact부터 시작하고, 폰트 메뉴에서 `Light`, `Regular`, `Medium`, `SemiBold`, `Bold` 등 실제 표시되는 weight 이름을 선택한다.
4. Effect Style은 테마의 그림자와 blur를 저장한다. 아래 Effect 표에서 코드가 제공하는 앱 셸/위젯/패널 스타일을 만들고, 그림자의 Color HEX와 Opacity는 Figma 입력 필드에 각각 입력한다. 반투명 Fill은 `Theme Colors`의 Color Variable에서 별도로 적용한다.
5. Layout Grid Style은 프레임의 컬럼/행 grid 설정을 저장한다. 예: `grid/dashboard/compact-12col`, `grid/dashboard/wide-12col`. 이 스타일은 위젯 간격이나 내부 padding을 대신하지 않는다.
6. Pixel Desk처럼 폰트가 다르면 해당 Text Style의 font family에 직접 지정한다. 폰트가 Figma에 설치되지 않았다면 대체 폰트가 적용될 수 있으므로 Description에 적는다.
7. 기존 Text/Effect Styles를 코드값과 대조한다. blur/shadow 및 테마별 적용 위치에 더해, Theme CSS의 폰트와 적용 대상도 Description에 적는다.
8. 버튼, 입력, icon slot, badge, empty state 등 Base Components를 먼저 재사용한다.
9. 기존 `Widget / Frame`에 위젯 본문을 연결하고 누락된 상태 variant만 추가한다.
10. Screens에서 기존 component와 styles를 조립한다. 실제 테마 색상 값은 Theme CSS를 기준으로 한다.

## 7. 코드 연결 참고

```text
src/main.tsx
└─ src/App.tsx                         화면 모드와 앱 셸 선택
   ├─ components/layout/AppShell.tsx    데스크톱/Tauri 셸
   │  ├─ Sidebar.tsx + Topbar.tsx       작업공간/전역 명령
   │  └─ components/grid/DashboardGrid.tsx
   │     ├─ Diary workspace → DiaryWorkspace.tsx (전용 캔버스)
   │     └─ 일반 workspace → WidgetSlot → 기존 위젯 DOM
   └─ components/layout/MobileLayout.tsx
      └─ components/mobile/MobileDashboard.tsx
         └─ WidgetSlot → 같은 기존 위젯 DOM

WidgetRenderer.tsx → widget ID와 React 컴포넌트 연결
WidgetSlot.tsx + widgetHostContext.ts → 화면 간 같은 위젯 인스턴스 이동
GlassCard.tsx → 일반 위젯의 공통 Widget Frame
layout-tokens.css + widget-system.css → 공통 데스크톱 위젯 규격
mobile-shared-layout.css → 모바일 전용 공통 간격/헤더 규격
themes/*.css + *-surfaces.css → 테마 표면/색/재질 및 일부 테마 예외
styles/widgets/*.css → 각 위젯 내부 콘텐츠와 동작 상태
```

`WidgetRenderer`와 `WidgetSlot`은 Compact/Wide 화면과 모바일 전환 시 같은 React 위젯 DOM을 옮겨 편집 중 입력이나 열린 상태를 보존한다. Figma에서는 화면마다 다른 밀도와 배치를 허용하되 정보 구조와 상태 이름은 일관되게 유지한다.

### 위젯 이름과 코드 파일

실제 registry는 `src/constants/widgets.ts`, 화면 컴포넌트 연결은 `src/components/widgets/WidgetRenderer.tsx`, 기본 grid 좌표는 `src/components/grid/gridDefaults.ts`가 담당한다. Figma component 이름은 사용자에게 보이는 위젯 이름으로 쓰고, Description에 구현 경로를 기록한다.

| 위젯          | 주요 React 파일                               | 위젯 스타일                            |
| ------------- | --------------------------------------------- | -------------------------------------- |
| Today Focus   | `components/widgets/TodayFocusWidget.tsx`   | `styles/widgets/today-focus.css`     |
| Alert Center  | `components/widgets/AlertCenterWidget.tsx`  | `styles/widgets/alert-center.css`    |
| Calendar      | `components/widgets/CalendarWidget.tsx`     | `styles/widgets/calendar.css`        |
| Career        | `components/widgets/CareerWidget.tsx`       | `styles/widgets/career.css`          |
| Study         | `components/widgets/StudyWidget.tsx`        | `styles/widgets/study.css`           |
| Timer         | `components/widgets/TimerWidget.tsx`        | `styles/widgets/timer.css`           |
| Memo          | `components/widgets/MemoWidget.tsx`         | `styles/widgets/memo.css`            |
| Daily Journal | `components/widgets/DailyJournalWidget.tsx` | `styles/widgets/journal.css`         |
| Habit Tracker | `components/widgets/HabitTrackerWidget.tsx` | `styles/widgets/habit-tracker.css`   |
| Money         | `components/widgets/MoneyWidget.tsx`        | `styles/widgets/money.css`           |
| Mood          | `components/widgets/MoodWidget.tsx`         | `styles/widgets/mood.css`            |
| Diary canvas  | `components/widgets/DiaryWorkspace.tsx`     | `styles/widgets/diary-workspace.css` |

위 경로는 `src/` 아래 기준이다. 새 위젯을 설계할 때 registry, renderer, 기본 배치까지 함께 확인한다. Health 위젯은 현재 활성 목록에 없으므로 새 Figma 컴포넌트로 추가하지 않는다. 예전 저장 데이터 호환용 별칭 등 런타임 동작은 `widgets.ts`와 `WidgetRenderer.tsx`에서 따로 확인한다.

### Color 값 표기와 코드 연결

**Figma 색은 Color Variable로 관리한다.** `Theme Colors` 컬렉션에 코드의 테마별 색 토큰을 모두 정리하고, Color Style은 새로 만들지 않는다. 코드에 정의된 438개 색상 custom property의 이름·값·선택자·파일 출처 전체는 [Figma Color Reference](FIGMA_COLOR_REFERENCE.md)에 정리되어 있다. 이 목록은 디자인에 들어가는 모든 색 토큰을 빠뜨리지 않기 위한 원본 인벤토리다. CSS 변수의 단순 alias는 이미 동일한 Figma Variable이 있으면 새 변수를 복제하지 말고 기존 변수에 연결한다.

[Direct CSS Color Audit](FIGMA_DIRECT_COLORS.md)는 디자인용 팔레트가 아니라 CSS에 색이 직접 적힌 위치를 찾는 개발자용 조사표다. 그 안의 수천 줄은 변수 후보도, 전부 입력해야 하는 Figma 값도 아니다. 특정 위젯의 특정 상태가 코드와 다를 때만 해당 CSS 선택자와 적용 순서를 찾아보며, 일반적인 Figma 제작에서는 열지 않아도 된다.

Figma Color Variable 입력칸에는 **6자리 HEX `#RRGGBB`**, 옆 Opacity 칸에는 **`0–100%`**를 입력한다. 예: 흰색 15%는 Color `#FFFFFF`, Opacity `15%`. `#FFFFFF26`이나 `rgba(255, 255, 255, 0.15)`를 Figma 입력칸에 붙여넣지 않는다. CSS가 HSL/RGBA를 쓰면 원본값은 Description에만 기록하고, Figma 편집 필드에는 HEX와 Opacity를 분리 입력한다.

그라데이션은 정지점마다 Color Variable을 만들고, 각도와 정지점 위치는 Figma Fill의 Gradient 설정으로 조립한다. Gradient는 Effect Style이 아니다. CSS token, 정지점 순서/위치, 각도, 원본 선언은 Description에 적는다. 아래 HEX/RGBA는 코드값의 출처 표기이고, Figma 입력은 Color HEX와 Opacity 필드를 사용한다.

| Figma Variable 이름                             | CSS 원본/사용 위치                                                                                      | 역할                      | CSS 원본값                             | HEX (`#RRGGBB`) | HEX + alpha (`#RRGGBBAA`)    | RGBA (`rgba(R, G, B, A)`)                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------- | ----------------- | ------------------------------ | -------------------------------------------------------------- |
| `theme/pastel/color/accent`                   | `src/styles/base.css` `--primary`; 공통 활성 버튼/선택 상태                                         | 기본 파스텔 강조색        | `337 68% 58%` (HSL)                  | `#DD4B83`       | `#DD4B83FF`                  | `rgba(221, 75, 131, 1)`                                      |
| `theme/glass-light/color/accent`              | `src/styles/themes/glass-light.css` `--primary`; Glass Light의 공통 강조색                          | 밝은 유리 테마 강조색     | `337 68% 58%` (HSL)                  | `#DD4B83`       | `#DD4B83FF`                  | `rgba(221, 75, 131, 1)`                                      |
| `theme/glass-light/color/app-backdrop`        | `src/styles/themes/glass-light.css` `--gd-app-bg`; `.app-shell-surface` 재질 토큰                 | 앱 셸 유리의 흰색 tint    | `rgb(255 255 255 / 0.15)`            | `#FFFFFF`       | `#FFFFFF26`                  | `rgba(255, 255, 255, 0.15)`                                  |
| `theme/glass-light/color/widget-surface`      | 같은 파일 `--gd-surface-bg`; `widget-system.css`의 공통 위젯 프레임                                 | 위젯 표면의 유리 tint     | 흰색 gradient stops `0.12`, `0.06` | `#FFFFFF`       | `#FFFFFF1F` → `#FFFFFF0F` | `rgba(255, 255, 255, 0.12)` → `rgba(255, 255, 255, 0.06)` |
| `theme/glass-dark/color/accent`               | `src/styles/themes/glass-dark.css` `--primary`; 선택/활성 control                                   | 어두운 유리의 분홍 강조색 | `337 78% 67%` (HSL)                  | `#EC699C`       | `#EC699CFF`                  | `rgba(236, 105, 156, 1)`                                     |
| `theme/glass-dark/color/widget-surface-start` | 같은 파일 `--gd-surface-bg`; 공통 위젯 프레임 첫 gradient stop                                        | 어두운 유리 표면          | `rgb(40 47 65 / 0.58)`               | `#282F41`       | `#282F4194`                  | `rgba(40, 47, 65, 0.58)`                                     |
| `theme/glass-dark/color/widget-surface-end`   | 같은 파일 `--gd-surface-bg`; 공통 위젯 프레임 끝 gradient stop                                        | 어두운 유리 표면          | `rgb(10 14 25 / 0.48)`               | `#0A0E19`       | `#0A0E197A`                  | `rgba(10, 14, 25, 0.48)`                                     |
| `theme/aurora/color/accent`                   | `src/styles/themes/aurora.css` `--primary`; 공통 선택/활성 상태                                     | 오로라 강조색             | `337 78% 67%` (HSL)                  | `#EC699C`       | `#EC699CFF`                  | `rgba(236, 105, 156, 1)`                                     |
| `theme/aurora/color/widget-surface-start`     | 같은 파일 `--aurora-card-bg` → `--gd-surface-bg`; 공통 위젯 프레임                                 | 오로라 유리 표면          | `rgba(22, 28, 49, 0.10)`             | `#161C31`       | `#161C311A`                  | `rgba(22, 28, 49, 0.10)`                                     |
| `theme/mac-core/color/accent`                 | `src/styles/themes/mac-core.css` `--mac-blue`; icon/active/focus selectors                          | Apple system blue         | `#0a84ff`                            | `#0A84FF`       | `#0A84FFFF`                  | `rgba(10, 132, 255, 1)`                                      |
| `theme/mac-core/color/accent-soft`            | 같은 파일 `--mac-blue-soft`; icon and selected-control backing                                        | 포인트 컬러의 연한 배경   | `rgb(10 132 255 / 0.16)`             | `#0A84FF`       | `#0A84FF29`                  | `rgba(10, 132, 255, 0.16)`                                   |
| `theme/pixel-desk/color/desktop`              | `src/styles/themes/pixel.css` `--background`; 전체 데스크톱 바탕                                    | Windows 95 green          | `174 100% 25%` (HSL)                 | `#008073`       | `#008073FF`                  | `rgba(0, 128, 115, 1)`                                       |
| `theme/pixel-desk/color/panel`                | 같은 파일 `--card`; app/widget/control panel base                                                     | Windows gray panel        | `0 0% 78%` (HSL)                     | `#C7C7C7`       | `#C7C7C7FF`                  | `rgba(199, 199, 199, 1)`                                     |
| `theme/pink-diary/color/accent`               | `src/styles/themes/pink-diary.css` `--primary`; Pink Diary common selection state                   | Pink Diary 강조색         | `337 68% 58%` (HSL)                  | `#DD4B83`       | `#DD4B83FF`                  | `rgba(221, 75, 131, 1)`                                      |
| `theme/pink-diary/color/text-primary`         | `src/styles/themes/pink-diary.css` `--pd-ink`; Pink Diary 본문                                      | 기본 글자                 | `#3d3038`                            | `#3D3038`       | `#3D3038FF`                  | `rgba(61, 48, 56, 1)`                                        |
| `theme/pink-diary/color/text-muted`           | 같은 파일 `--pd-muted`; 보조 글자                                                                     | 보조 글자                 | `#756873`                            | `#756873`       | `#756873FF`                  | `rgba(117, 104, 115, 1)`                                     |
| `theme/pink-diary/color/surface-widget`       | 같은 파일 `--pd-surface`; Pink Diary 카드 표면                                                        | 위젯 표면                 | `#fffdfd`                            | `#FFFDFD`       | `#FFFDFDFF`                  | `rgba(255, 253, 253, 1)`                                     |
| `theme/pink-diary/color/border-default`       | 같은 파일 `--pd-border`; 위젯/컨트롤 테두리                                                           | 기본 테두리               | `#e7d8df`                            | `#E7D8DF`       | `#E7D8DFFF`                  | `rgba(231, 216, 223, 1)`                                     |
| `theme/mac-core/color/text-primary`           | `src/styles/themes/mac-core.css` `--mac-text`; Mac Core 본문                                        | 기본 글자                 | `#1d1d1f`                            | `#1D1D1F`       | `#1D1D1FFF`                  | `rgba(29, 29, 31, 1)`                                        |
| `theme/pink-diary/color/diary-accent`         | `src/styles/widgets/diary-workspace.css` `.diary-workspace --diary-accent`; Diary canvas tools only | Diary 전용 핑크           | `#d7839e`                            | `#D7839E`       | `#D7839EFF`                  | `rgba(215, 131, 158, 1)`                                     |

위 표의 “사용 위치”는 CSS token이 공통 surface system으로 연결되는 지점까지 추적한다. 예를 들어 Glass Dark `--gd-surface-bg`는 `src/styles/widget-system.css`의 `.glass-card.widget-frame`에 적용되고, 그 frame은 `src/components/glass/GlassCard.tsx`에서 생성된다. 따라서 Figma Description은 “위젯 표면”만 쓰지 말고 `Theme CSS token → widget-system selector → GlassCard component` 순서로 기록한다. 테마별 예외는 해당 위젯 전용 CSS selector까지 기록한다.

**색 외 스타일에도 같은 추적 형식을 사용한다.** Spacing은 Figma 이름 + CSS token + 사용하는 selector/component + px 또는 clamp 산출값, Typography는 Figma Text Style + CSS token + 적용 selector + font/weight/size/line-height, Radius/Effect도 변수명 + 소유 파일 + 적용 위치를 적는다. 코드에 없는 Figma 제안값은 `proposal/`로 분리한다.

## 8. 공통 Widget Frame

일반 위젯은 `src/components/glass/GlassCard.tsx`가 Figma의 `Widget / Frame`에 해당한다. 현재 DOM 구조는 다음과 같다.

```text
Widget Frame  (.glass-card.widget-frame)
├─ Header     (.widget-frame__header)
│  ├─ Title Group (.widget-frame__title-group)
│  │  ├─ Icon Slot (.widget-frame__icon, optional)
│  │  └─ Copy (.widget-frame__copy)
│  │     ├─ Title (.widget-frame__title)
│  │     └─ Subtitle (.widget-frame__subtitle, optional)
│  └─ Actions (.widget-frame__actions, optional)
└─ Body       (.widget-frame__body)
   └─ Widget-specific content
```

Figma에서는 Root를 세로 Auto Layout, Header를 좌우 정렬 가로 Auto Layout, Body를 남은 공간 채움으로 만든다. 아이콘/부제목/액션은 실제 컴포넌트에 있을 때만 표시하고, 없는 요소를 빈 장식 상자로 남기지 않는다. 제목이 길면 ellipsis 또는 줄바꿈이 실제 해당 화면에서 어떻게 처리되는지 구현과 대조한다.

**공통으로 유지할 것**: 기본 위젯 제목·부제목 계층, 헤더 정렬, frame inset, body 시작선, 기본 위젯 간격. 위젯 콘텐츠의 행 간격이나 그래프 비율까지 같게 만들지는 않는다. 작은 전용 summary card, mobile compact card, floating/detached window, Diary 캔버스는 별도 variant/component로 문서화한다. 특히 Calendar/Career의 모바일 전용 카드가 일반 `GlassCard`와 완전히 같은 DOM이라고 가정하지 않는다.

## 9. Figma Variables와 현재 토큰

코드 custom property를 Variable Description에 그대로 적는다. 아래 값은 2026-12-04 현재 CSS에서 확인한 값이다. `clamp()` 값은 기준 Frame 폭에서 실제 계산값을 확인하고, 기준 프레임 폭과 계산 근거를 Description에 남긴다. Color는 `Theme Colors` Variables, 간격/크기/반경은 `Layout` Number Variables로 관리한다. Text, Effect, Layout Grid만 Figma Styles로 관리한다. Figma에는 범용 Spacing Style이 없으므로 실제 프레임 grid는 Layout Grid Style, 위젯 padding/gap은 `Layout` Number Variable로 둔다.

| Collection | 넣을 변수 | 모드 없이 테마/화면 구분하기 |
|---|---|---|
| `Theme Colors` | 테마별 배경, 표면, 글자, 테두리, 강조색 Color Variables | `theme/glass-light/color/accent`, `theme/glass-dark/color/accent`처럼 테마 ID를 이름에 포함 |
| `Layout` | 간격, inset, 크기, 터치 영역, 반경 Number Variables | `space/compact/...`, `space/wide/...`, `space/mobile/...`, `radius/widget`처럼 역할과 화면을 이름에 포함 |

컬렉션에 기본 Mode 하나가 보이는 건 정상이다. 추가 Mode 열이 없다는 이유로 컬렉션이 잘못 만들어진 게 아니다. Starter에서는 Mode 대신 각 변수 이름으로 컨텍스트를 표시한다. 나중에 여러 Mode를 쓸 수 있게 되더라도 현재 변수와 Styles를 지우고 다시 만들 필요는 없다.

### Figma Styles 만들기

1. `Text styles`: 우선 Compact 기준부터 `compact/widget/title/bold`, `compact/widget/subtitle/medium`, `compact/section/title/bold`, `compact/control/regular` 순으로 만든다. 아래 표의 family/size/이름 있는 weight/line-height를 지정해 실제 Text Layer에 적용하고 Compact 화면에서 먼저 확인한다.
2. Compact 스타일을 확인한 다음 Wide Text Styles(`wide/...`), 마지막으로 Mobile Text Styles(`mobile/...`)를 만든다. 각 화면의 표 값을 사용하고 Compact와 값이 다른 항목만 별도 스타일로 둔다.
3. `Effect styles`: 아래 테마별 Effect 목록의 현재 코드 스타일을 저장한다. 하나의 Effect Style에 shadow가 여러 겹이면 Figma `Effects`에서 레이어를 각각 만들고, color와 opacity를 분리 입력한다. Background Blur도 동일한 Effect Style 안에 포함한다. 제안 스타일은 실제 코드 효과와 분리해 `proposal/` 이름을 사용한다.
4. `Layout grid styles`: 먼저 `grid/dashboard/compact-12col`, 다음 `grid/dashboard/wide-12col`, 마지막 `grid/dashboard/mobile`을 만든다. 각 프레임에 맞는 grid type, columns/rows, gutter, margin을 설정한다. 이 스타일은 캔버스의 정렬 기준선이며 위젯 사이 여백을 설정하는 기능은 아니다.
5. `Theme Colors` Variables: 테마별 semantic color와 표면/상태 token을 `theme/{theme-id}/color/{role}` 이름으로 만든다. Color Style은 만들지 않는다. 같은 CSS 값의 alias는 기존 Variable에 연결하고, CSS gradient stop은 각각 별도 Color Variable로 보관한다.
6. 일반 간격, padding, radius는 Layout Grid Style에 넣지 않는다. `Layout` Collection의 Number Variable로 기록하고 실제 컴포넌트의 Auto Layout padding/gap에 적용한다.

Figma 공식 안내: [Variables를 글꼴 속성에 적용](https://help.figma.com/hc/en-us/articles/15343107263511-Apply-variables-to-designs), [Variables와 Styles 차이](https://help.figma.com/hc/en-us/articles/15871097384471-The-difference-between-variables-and-styles), [플랜별 Modes](https://help.figma.com/hc/en-us/articles/360040328273-Compare-Figma-plans-and-features).

각 행은 **Number Variable 하나와 Value 하나**를 뜻한다. 여기서 `변수 그룹`은 실제 Collection이 아니라 분류명이며, 표의 모든 변수는 기존 `Layout` Collection 안에 만든다. Text Style의 속성은 아래 Text Style 표를 참고한다.

| 변수 그룹 | Figma 변수 이름 | Number Value | CSS token / 출처 | 조정 대상 |
|---|---|---:|---|---|
| Compact spacing | `space/compact/widget/row-gap` | `8` | `GRID_SETTINGS.laptop.widgetGap` / `DashboardGrid.tsx` | Compact 위젯 행 간격 |
| Compact spacing | `space/compact/widget/column-gap` | `8` | `GRID_SETTINGS.laptop.columnGutter` / `DashboardGrid.tsx` | Compact 위젯 열 간격 |
| Compact sizing | `size/compact/grid/row-height` | `40` | `GRID_SETTINGS.laptop.rowHeight` / `DashboardGrid.tsx` | Compact grid 한 행 높이 |
| Compact spacing | `space/compact/widget/frame-inset-x` | `8` | `--gd-widget-shell-pad-x` / `compact-dashboard-density.css` | 위젯 body 좌우 inset |
| Compact spacing | `space/compact/widget/header-pad-top` | `4` | `--gd-widget-header-pad-top` / `compact-dashboard-density.css` | 위젯 header 위쪽 |
| Compact spacing | `space/compact/widget/header-pad-bottom` | `4` | `--gd-widget-header-pad-bottom` / `compact-dashboard-density.css` | 위젯 header 아래쪽 |
| Compact spacing | `space/compact/widget/header-gap` | `6` | `--gd-widget-header-gap` / `compact-dashboard-density.css` | header icon과 제목 사이 |
| Compact spacing | `space/compact/widget/copy-gap` | `2` | `--gd-widget-copy-gap` / `compact-dashboard-density.css` | 제목과 부제목 사이 |
| Wide spacing | `space/wide/widget/row-gap` | `12` | `--gd-widget-outer-gap` / `layout-tokens.css` | Wide 위젯 행 간격 |
| Wide spacing | `space/wide/widget/column-gap` | `24` | `DashboardGrid.tsx` `columnGutter` fallback | Wide 위젯 열 간격, 1440px 기준 |
| Wide spacing | `space/wide/widget/frame-inset-x` | `12.24` | `--gd-widget-desktop-pad-x` / `layout-tokens.css` | 위젯 body 좌우 inset, 1440px 기준 |
| Wide spacing | `space/wide/widget/header-pad-top` | `8` | `--gd-widget-desktop-header-top` / `layout-tokens.css` | 위젯 header 위쪽, 1440px 기준 |
| Wide spacing | `space/wide/widget/header-pad-bottom` | `8` | `--gd-widget-desktop-header-bottom` / `layout-tokens.css` | 위젯 header 아래쪽, 1440px 기준 |
| Wide spacing | `space/wide/widget/content-start` | `4` | `--gd-widget-desktop-content-top` (`--gd-ratio-1`) / `layout-tokens.css` | Header 다음 body 시작선 |
| Wide spacing | `space/wide/widget/header-gap` | `8` | `--gd-widget-header-gap` / `layout-tokens.css` | header icon과 제목 사이 |
| Wide spacing | `space/wide/widget/copy-gap` | `4` | `--gd-widget-copy-gap` / `layout-tokens.css` | 제목과 부제목 사이 |
| Wide sizing | `size/wide/widget/icon-slot` | `24` | `--gd-widget-header-icon-size` / `layout-tokens.css` | Wide 위젯 제목 아이콘, 1440px 기준 |
| Mobile spacing | `space/mobile/widget/gap` | `8` | `--gd-mobile-widget-gap` / `layout-tokens.css` | 세로 위젯 사이 간격 |
| Mobile spacing | `space/mobile/widget/inset` | `12.06` | `--gd-mobile-widget-inset` / `layout-tokens.css` | 위젯 안쪽 여백, 402px 기준 |
| Mobile spacing | `space/mobile/page/gutter` | `16` | `--gd-mobile-page-gutter` / `layout-tokens.css` | 페이지 좌우 여백, 402px 기준 |
| Mobile sizing | `size/mobile/widget/icon-slot` | `24.12` | `--gd-mobile-widget-icon-size` / `layout-tokens.css` | 모바일 제목 아이콘, 402px 기준 |
| Mobile sizing | `size/mobile/action-target` | `44.22` | `--gd-mobile-action-size` / `layout-tokens.css` | 모바일 action 터치 영역, 402px 기준 |
| Shared radius | `radius/app` | `20` | `--gd-radius-app` / `layout-tokens.css` | 앱 외곽 radius |
| Shared radius | `radius/widget` | `16` | `--gd-radius-widget` / `layout-tokens.css` | 위젯 외곽 radius |
| Shared radius | `radius/card` | `10` | `--gd-radius-card` / `layout-tokens.css` | 위젯 안쪽 카드 radius |
| Shared radius | `radius/control` | `8` | `--gd-radius-control` / `layout-tokens.css` | 버튼·입력 radius |

각 행은 변수 하나와 숫자값 하나다. 표의 Spacing/Size/Radius 변수는 모두 기존 `Layout` Collection에 만든다. Collection을 선택하고 변수 표 오른쪽 위 `+` → `Number`를 선택한 뒤 변수 이름과 Value를 입력한다. Value에는 숫자만 넣고 `px`는 붙이지 않는다. `Compact spacing` 같은 첫 열은 분류 이름이지 Collection 이름이 아니다. 글자 속성은 Number Variable로 만들지 말고 Text Style 표를 따른다.

`clamp()` 수식은 CSS에서 반응형 값을 만드는 원본 설명이지 Figma 변수의 값이 아니다. 표에는 1440px/402px 기준으로 계산한 숫자 하나만 적었다. 다른 폭 시안은 그 폭에서 다시 계산해 별도 변수 이름(예: `space/wide-1024/widget/frame-inset-x`)으로 둔다. 변수는 Figma 시안 안의 값이며 CSS/React 코드를 자동으로 바꾸지는 않는다.

Spacing primitive는 `--gd-space-*` 및 `--gd-ratio-*`이고, 모바일은 별도 `--gd-mobile-space-*` 축을 쓴다. Wide 기본값은 `src/styles/layout-tokens.css`, Compact 재정의는 `src/styles/compact-dashboard-density.css`, 모바일 공통값은 `src/styles/mobile-shared-layout.css`가 소비한다. 실제 그리드 간격은 `src/components/grid/DashboardGrid.tsx`의 `GRID_SETTINGS`에서 Compact에 `8px`을 지정하고, Wide는 CSS 토큰을 읽는다. CSS 토큰만 바꾸면 React Grid Layout의 숫자 간격이 자동으로 바뀌지 않는다.

### 공통 Text Style 입력값

색상은 위의 [전체 색상 입력표](FIGMA_COLOR_REFERENCE.md)에서 각 테마의 `foreground`, `muted-foreground`, `primary`와 표면용 토큰을 사용한다. 아래는 **크기·굵기·행간**의 공통 기준이며, 위젯별 특수 제목이나 사용자가 Memo에서 직접 고른 폰트는 별도 상태다.

| Figma Text Style 이름 | 적용 화면 | 기본 폰트 | Size | Figma weight 이름 | Line height | 코드 출처 |
|---|---|---|---:|---:|---:|---|
| `compact/widget/title/bold` | Compact | 테마의 앱 폰트 | `13px` | `Bold` | `1.2` | `compact-dashboard-density.css` size/line-height; `layout-tokens.css` weight |
| `compact/widget/subtitle/medium` | Compact | 테마의 앱 폰트 | `10.5px` | `Medium` | `1.25` | 같은 파일의 subtitle size; `layout-tokens.css` weight |
| `compact/section/title/bold` | Compact | 테마의 앱 폰트 | `11px` | `Bold` | `1.2` | `compact-dashboard-density.css` section size; `layout-tokens.css` weight |
| `compact/control/regular` | Compact 위젯 | 테마의 앱 폰트 | `11px` | `Regular` (기본 상속) | `1.2` | `compact-dashboard-density.css`의 위젯 button/input/select 규칙 |
| `wide/widget/title/bold` | Wide | 테마의 앱 폰트 | `14px` | `Bold` | `1.25` | `layout-tokens.css` → `widget-system.css`; 1440px 기준 |
| `wide/widget/subtitle/medium` | Wide | 테마의 앱 폰트 | `12px` | `Medium` | `1.35` | `layout-tokens.css` → `widget-system.css`; 1440px 기준 |
| `wide/section/title/bold` | Wide | 테마의 앱 폰트 | `13px` | `Bold` | `1.3` | `layout-tokens.css`의 `--gd-section-title-*` |
| `mobile/widget/title/bold` | Mobile | 테마의 앱 폰트 | `14.87px` | `Bold` | 아이콘 높이 | `layout-tokens.css` → `mobile-shared-layout.css`; 402px 기준 |
| `mobile/widget/subtitle/regular` | Mobile | 테마의 앱 폰트 | `12px` | `Regular` (기본 상속) | `1.3` | `layout-tokens.css` → `mobile-shared-layout.css`; 402px 기준 |

### Theme Effect Styles: 현재 코드

아래 표는 theme CSS의 공통 앱 셸, 위젯 표면, 내부 패널 재질을 Figma Effect Style로 옮기는 목록이다. 행의 `Drop`/`Inner`는 Figma Effects에서 각각 별도 effect row로 만든다. Glass/Aurora/Mac/Pastel은 backdrop blur가 있는 코드값을 적었고, Pink Diary/Pixel Desk/Retro는 실제 코드처럼 blur 없이 그림자나 bevel을 쓴다.

| Effect Style 이름 | Figma 입력값 | 코드 출처 / 사용처 |
|---|---|---|
| `pastel/app-shell` | Background Blur `28`; Drop `X 0, Y 22, Blur 56, Spread -42, Color #3D3762, Opacity 28%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 78%` | `themes/pastel.css` `--gd-app-filter`, `--gd-app-shadow` |
| `pastel/widget-surface` | Background Blur `16`; Drop `X 0, Y 14, Blur 36, Spread -30, Color #39335B, Opacity 30%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 78%` | `pastel.css` `--gd-surface-filter`, `--gd-surface-shadow` |
| `pastel/inner-panel` | Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 68%`; no drop shadow | `pastel.css` `--gd-widget-panel-shadow` |
| `glass/light/app-shell` | Background Blur `40`; Drop `X 0, Y 34, Blur 110, Spread -72, Color #000000, Opacity 42%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 46%` | `themes/glass-light.css` `--gd-app-filter`, `--gd-app-shadow` |
| `glass/light/widget-surface` | Background Blur `28`; Drop `X 0, Y 18, Blur 48, Spread 0, Color #141828, Opacity 14%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 48%` | `glass-light.css` `--gd-surface-filter`, `--gd-surface-shadow` |
| `glass/light/app-shell/tauri` | Background Blur `30`; Drop `X 0, Y 18, Blur 46, Spread 0, Color #2C3656, Opacity 7%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 12%` | `glass-light.css` `html.desktop-transparent[data-theme="glass-light"] .app-shell-surface`; Tauri laptop shell override. `saturate(150%)`/`brightness(1.06)`은 Description에 기록 |
| `glass/dark/app-shell` | Background Blur `40`; Drop `X 0, Y 44, Blur 130, Spread -72, Color #000000, Opacity 72%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 18%` | `themes/glass-dark.css` `--gd-app-filter`, `--gd-app-shadow` |
| `glass/dark/widget-surface` | Background Blur `28`; Drop `X 0, Y 24, Blur 68, Spread 0, Color #000000, Opacity 36%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 18%` | `glass-dark.css` `--gd-surface-filter`, `--gd-surface-shadow` |
| `glass/dark/app-shell/tauri` | Background Blur `46`; Drop `X 0, Y 28, Blur 80, Spread 0, Color #000000, Opacity 24%`; Inner 1 `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 16%`; Inner 2 `X 0, Y 0, Blur 0, Spread 1, Color #FFFFFF, Opacity 4%` | `glass-dark.css` `desktop-transparent` override; native transparent shell |
| `aurora/app-shell` | Background Blur `40`; Drop `X 0, Y 28, Blur 82, Spread 0, Color #02040C, Opacity 34%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 12%` | `themes/aurora.css` `--aurora-shell-shadow`, `--gd-app-filter` |
| `aurora/widget-surface` | Background Blur `28`; Drop `X 0, Y 20, Blur 56, Spread 0, Color #02040C, Opacity 26%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 10%` | `aurora.css` `--aurora-card-shadow`, `--gd-surface-filter` |
| `aurora/inner-panel` | Drop `X 0, Y 16, Blur 40, Spread -30, Color #000000, Opacity 38%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 8%` | `aurora.css` `--aurora-panel-shadow`; no separate panel backdrop blur token |
| `mac-core/window/surface` | Drop 1 `X 0, Y 34, Blur 88, Spread -58, Color #161820, Opacity 36%`; Drop 2 `X 0, Y 12, Blur 30, Spread -24, Color #161820, Opacity 18%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 94%`; Background Blur `34` | `themes/mac-core.css` `--mac-window-shadow`, `--gd-app-filter` |
| `mac-core/widget/surface` | Drop 1 `X 0, Y 10, Blur 24, Spread -20, Color #161820, Opacity 20%`; Drop 2 `X 0, Y 1, Blur 2, Spread 0, Color #161820, Opacity 6%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 90%`; Background Blur `18` | `mac-core.css` `--mac-widget-shadow`, `--gd-surface-filter` |
| `mac-core/inner-panel` | Drop `X 0, Y 4, Blur 12, Spread -12, Color #161820, Opacity 16%`; Inner `X 0, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 90%`; Background Blur `14` | `mac-core.css` `--mac-inner-shadow`, `--gd-widget-inner-filter` |
| `mac-core/window/apple-drop-shadow` | Drop `X 1.25, Y 0, Blur 0, Spread -0.75, Color #D0D0D0, Opacity 100%` | 사용자 제공 Apple/Figma 캡처의 선택된 그림자 1개. 나머지 세 그림자는 설정값이 보이지 않아 미기재 |
| `pink-diary/widget-soft-shadow` | Drop `X 0, Y 4, Blur 14, Spread 0, Color #3E2632, Opacity 6%`; no blur | `themes/pink-diary.css` `--pd-shadow`; 위젯/팝업의 부드러운 종이 그림자 |
| `pixel-desk/surface-raised` | Inner 1 `X -2, Y -2, Blur 0, Spread 0, Color #000000, Opacity 100%`; Inner 2 `X 2, Y 2, Blur 0, Spread 0, Color #FFFFFF, Opacity 100%`; Inner 3 `X -4, Y -4, Blur 0, Spread 0, Color #808080, Opacity 100%`; Inner 4 `X 4, Y 4, Blur 0, Spread 0, Color #DEDEDE, Opacity 100%`; no blur | `themes/pixel.css` `--w95-shadow-raised`; square Windows bevel |
| `pixel-desk/surface-pressed` | Inner 1 `X -2, Y -2, Blur 0, Spread 0, Color #FFFFFF, Opacity 100%`; Inner 2 `X 2, Y 2, Blur 0, Spread 0, Color #000000, Opacity 100%`; Inner 3 `X -4, Y -4, Blur 0, Spread 0, Color #DEDEDE, Opacity 100%`; Inner 4 `X 4, Y 4, Blur 0, Spread 0, Color #808080, Opacity 100%` | `pixel.css` `--w95-shadow-pressed`; pressed surface |
| `pink-diary/legacy/raised-bevel` | Inner `X 1, Y 1, Blur 0, Spread 0, Color #FFFFFF, Opacity 100%`; Inner `X -1, Y -1, Blur 0, Spread 0, Color #D29AAA, Opacity 100%`; no blur | `themes/retro.css` `--retro-raised-border`; legacy Retro relief. Pink Diary의 현재 widget soft shadow와 별도 |

**Effect 색 입력은 모두 Figma 필드 기준이다.** 각 effect row의 색상칸에는 `#RRGGBB`, 바로 옆 Opacity 칸에는 `%`를 따로 입력한다. `rgba()`와 8자리 HEX는 CSS 원본 확인용일 뿐 Figma 입력값으로 쓰지 않는다. Effect Style을 만들 때 표에 적힌 Drop/Inner/Background Blur를 한 스타일 안에 각각 추가한다. `Layer Blur`는 배경이 아니라 도형과 내부 콘텐츠를 흐리므로 backdrop 효과 대신 쓰지 않는다. `saturate()`/`brightness()`는 Figma Effect에 대응 필드가 없으므로 Description에 원본 token으로 기록한다. 반투명 표면 Fill과 gradient는 Color Variables와 Fill로 별도 구성한다.

이 목록은 여러 화면에서 재사용되는 앱 셸·위젯·패널의 테마 표면 효과와 명시적으로 요청된 참고 효과를 정리한다. `career-surfaces.css`, `settings-surfaces.css` 등 컴포넌트 전용 CSS에만 있는 hover/focus/개별 배지 그림자는 각 컴포넌트의 상태 Variant에 연결한다. 매 선택자마다 Effect Style을 복제하지 말고, 서로 다른 실제 값과 재사용 목적이 있을 때만 별도 Style로 분리한다.

#### 추가 제안 Effect Styles (현재 코드 미적용)

아래 두 스타일은 코드에서 그대로 추출한 값이 아니라 Figma 목업에서 사용할 수 있는 제안이다. 실제 제품 코드에 구현된 효과로 설명하거나 기존 theme Effect와 섞지 않는다. 시안에서 채택한 뒤 별도 요청이 있을 때 CSS token과 구현을 추가한다.

| Effect Style 이름 | Figma 입력값 | 구분 / 적용 후보 |
|---|---|---|
| `proposal/effect/popover/elevation` | Drop `X 0, Y 8, Blur 24, Spread -8, Color #000000, Opacity 18%` | 제안값. 작은 메뉴·도구 설명 팝오버를 바탕 surface에서 구분할 때 |
| `proposal/effect/focus/keyboard` | Drop `X 0, Y 0, Blur 0, Spread 2, Color #0A84FF, Opacity 55%` | 제안값. 키보드 focus 상태를 표시할 때. 실제 접근성 색상은 테마 대비 확인 후 구현 |

### Layout Grid Styles and Guides

Effect Style은 그림자/blur 같은 시각 효과를 저장하고, Layout Grid Style은 Figma 프레임 위에 놓는 정렬 기준선을 저장한다. 위젯 간격과 안쪽 여백은 Grid Style로 설정하지 않는다. 그 값은 기존 `Layout` Number Variables에 둔다. 테마 간 화면 구조와 spacing은 공통 기준을 쓰고, 테마별 차이는 코드에서 확인되는 색·표면·효과 예외로 관리한다.

| Layout Grid Style 이름 | Figma Layout Grid 설정 | 기준 화면 / 코드 연결 |
|---|---|---|
| `grid/dashboard/compact-12col` | Columns, `12`, `Stretch`, gutter `8px`; 행 측정 단위 `40px`는 Figma grid가 아닌 참고용 Number Variable | `Compact Dashboard 720×540`; `src/components/grid/DashboardGrid.tsx`의 `GRID_COLUMNS`, `GRID_SETTINGS.laptop` |
| `grid/dashboard/wide-12col` | Columns, `12`, `Stretch`, gutter `24px`; 행 간격 `12px`는 Figma grid가 아닌 참고용 Number Variable | `Wide Dashboard 1440×1024`; `DashboardGrid.tsx`의 `GRID_COLUMNS`와 column-gutter 계산, `src/styles/layout-tokens.css`의 `--gd-dashboard-gutter-x-*`, `--gd-widget-outer-gap` |
| `grid/dashboard/mobile` | 화면 프레임에서 필요한 정렬용 Columns grid를 직접 적용한다. 열 수·gutter는 현재 코드에서 공통 고정값으로 정의하지 않으므로 프로젝트의 실제 모바일 화면 배치에 맞춰 설정하고 Description에 기록한다. | `Mobile Dashboard 402×874`; `src/components/layout/MobileLayout.tsx`, `src/styles/mobile-shared-layout.css` |

Figma에서 만드는 순서: 기준 Frame을 선택하고 오른쪽 `Layout grid`의 `+`를 누른다. grid 종류를 `Columns`로 바꾸고 위 표의 수와 `Stretch`를 입력한 다음, Layout grid 스타일 메뉴에서 `Create style`을 선택해 표의 이름으로 저장한다. 이름은 `grid/dashboard/...`로 통일한다. 행 단위나 카드 사이 간격을 표시하고 싶다면 별도의 `Rows` grid를 추가하되, 이를 실제 CSS spacing으로 오해하지 않도록 스타일 설명에 `visual guide only`라고 적는다. 실제 여백·padding은 `Layout` Collection의 Number Variable과 위젯 Auto Layout에 적용한다.

Weight는 숫자 대신 Figma Pretendard 폰트 메뉴에 표시되는 이름으로 선택한다. 코드 weight `700`은 `Bold`에 대응한다. 코드의 `550`은 정적 폰트에 정확한 명칭/굵기가 없을 수 있으므로 설치된 Pretendard에서 `Medium`을 우선 선택해 시각적으로 확인한다. 이때 Figma 스타일 이름과 선택값은 `Medium`으로 두고, 코드 출처는 Description의 CSS token으로 추적한다.

기본 앱 폰트는 `src/styles/base.css`의 `Pretendard → Apple SD Gothic Neo → Noto Sans KR → Malgun Gothic → sans-serif`다. Mac Core는 `src/styles/themes/mac-core.css`의 Apple SD Gothic Neo/SF 계열 스택, Pixel Desk는 `src/styles/themes/pixel.css`의 `Mona12 → MonaS12 → RoundedFixedsys → NeoDunggeunmo → ...` 스택을 기본으로 쓴다. 설정에서 사용자가 앱 폰트를 바꾸면 해당 선택값이 우선할 수 있다. Figma에 해당 폰트가 설치되지 않았다면 대체 폰트임을 Description에 적는다.

### 이미 만든 Variables와 테마 비교

이미 만든 Variables와 Components를 Glassday의 단일 기준으로 사용한다. 같은 역할의 변수가 있으면 새 사본을 만들지 말고 기존 변수의 Description에 CSS token·원본 파일·사용 selector를 연결한다. 테마별 색상은 기존 컬렉션 구조를 우선하며, 필요할 때 `theme/{theme-id}/color/{role}` 규칙으로 이름을 정리한다. Spacing/Size/Radius는 Compact/Wide와 Mobile 값이 실제로 다를 때만 별도 변수로 둔다. 모드나 컬렉션의 추가/분리는 현재 파일에서 실제 지원되고 기존 작업과 충돌하지 않는지 확인한 뒤에만 한다.

공통 spacing/typography를 테마마다 복사하지 않는다. 단, 실제 theme CSS가 특정 화면/위젯의 geometry를 override할 수 있으므로 “모든 테마는 색만 다르다”고 단정하지 않는다. 시안에서 공통값과 검증된 예외값을 분리해 기록하고, 예외가 발견되면 소유 CSS selector와 함께 handoff한다.

### Theme Colors Variable 전체 구조

기존 `Theme Colors` Collection 안에서 아래 semantic role을 각 테마별로 만든다. Figma에는 이름, Color HEX, Opacity를 입력하고 Description에는 CSS 원본 token, 소유 파일, 실제 적용 selector를 적는다. 실제 값과 중복 alias의 연결은 [전체 색상 인벤토리](FIGMA_COLOR_REFERENCE.md)에서 각 theme 파일을 확인한다.

| Variable group | Figma 이름 예시 | 대응할 코드 역할 |
|---|---|---|
| Shared | `shared/base/color/background`, `shared/base/color/foreground`, `shared/base/color/card`, `shared/base/color/border` | `src/styles/base.css`의 공통 fallback semantic colors |
| Text | `theme/{id}/color/text-primary`, `text-secondary`, `text-muted`, `text-on-accent` | `--foreground`, `--card-foreground`, `--muted-foreground`, `--primary-foreground` 및 테마 전용 text token |
| Accent/state | `theme/{id}/color/accent`, `accent-hover`, `accent-active`, `focus-ring`, `danger`, `success`, `warning` | `--primary`, `--accent`, `--ring`, 상태별 CSS token. 코드에 없는 role은 임의로 구현값 취급하지 말고 proposal로 분리 |
| Surface | `theme/{id}/color/surface-app`, `surface-widget`, `surface-panel`, `surface-control`, `surface-popover` | `--gd-app-bg`, `--gd-surface-bg`, `--gd-inner-bg`, `--gd-control-bg`, popover/dialog surface tokens |
| Border | `theme/{id}/color/border-app`, `border-widget`, `border-panel`, `border-control` | `--gd-app-border`, `--gd-surface-border`, `--gd-inner-border`, `--gd-control-border` |
| Scrollbar | `theme/{id}/color/scrollbar-track`, `scrollbar-thumb`, `scrollbar-thumb-hover` | `--gd-scrollbar-*`; 테마에서 선언되지 않은 역할은 투명/브라우저 기본값인지 CSS cascade로 확인 |
| Gradient stops | `theme/{id}/color/{surface-role}-stop-1`, `...-stop-2` | CSS gradient의 각 색과 opacity. Gradient angle/position은 Figma Fill에 설정하고 변수에 문자열로 넣지 않음 |

테마별 코드 연결은 다음과 같다. 위의 각 역할을 이 소유 파일에서 찾아 Theme Colors에 기록하고, 실제로 선언되지 않은 optional role은 만들지 않는다.

| Theme group | Theme ID | Color Variable의 코드 출처 |
|---|---|---|
| Pastel | `pastel` | `src/styles/themes/pastel.css`, 공통 fallback은 `base.css` |
| Glass Light | `glass-light` | `src/styles/themes/glass-light.css` |
| Glass Dark | `glass-dark` | `src/styles/themes/glass-dark.css`; `desktop-transparent` Tauri override도 별도 변수 path로 기록 |
| Aurora | `aurora` | `src/styles/themes/aurora.css`; wallpaper URL은 색 변수가 아니라 별도 이미지/Fill asset |
| Mac Core | `mac-core` | `src/styles/themes/mac-core.css`; `--mac-blue`는 Apple system blue로 유지 |
| Pixel Desk | `pixel-desk` | `src/styles/themes/pixel.css`; 각진 surface와 Win95 bevel palette |
| Pink Diary | `retro` | `src/styles/themes/pink-diary.css`와 legacy `retro.css`; Diary canvas의 accent는 `src/styles/widgets/diary-workspace.css`에 한정 |

## 10. Theme color sets

테마 ID와 Settings 표시는 `src/constants/themes.ts`, 실제 표면과 스타일은 `src/styles/themes/` 및 `*-surfaces.css`에 있다. 아래 변수 이름은 현재 Figma 파일에 있는 naming convention과 실제 코드 연결을 맞추기 위한 예시다.

| Figma Theme Board / variable prefix | 코드 ID         | 실제 테마 CSS                                                                 | Figma 표현과 확인점                                                                  |
| ----------------------------------- | --------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Pastel                              | `pastel`      | `src/styles/themes/pastel.css` + fallback `src/styles/base.css`           | 밝은 파스텔 표면, `theme/pastel/color/...`                                         |
| Glass Light                         | `glass-light` | `src/styles/themes/glass-light.css`                                         | 밝은 유리, wallpaper/blur, `theme/glass-light/color/...`                           |
| Glass Dark                          | `glass-dark`  | `src/styles/themes/glass-dark.css`                                          | 어두운 유리와 스크롤바 대비, `theme/glass-dark/color/...`                          |
| Aurora                              | `aurora`      | `src/styles/themes/aurora.css`                                              | 몽환적 gradient와 유리 표면, `theme/aurora/color/...`                              |
| Mac Core                            | `mac-core`    | `src/styles/themes/mac-core.css`                                            | Apple system blue `--mac-blue`; Diary 핑크를 전역으로 적용하지 않음                |
| Pixel Desk                          | `pixel-desk`  | `src/styles/themes/pixel.css`                                               | 픽셀 팔레트와 각진 창; 공통 radius token은 `0px`                                   |
| Pink Diary                          | `retro`       | `src/styles/themes/pink-diary.css` + legacy `src/styles/themes/retro.css` | 핑크 stationery/emoji; Diary canvas 전용 accent는 `diary-workspace.css`에서만 관리 |

Pixel Desk만 radius 0인 테마 예외다. Pink Diary는 레트로라는 ID를 쓰지만 각진 Pixel 모드가 아니므로 사각형으로 그리지 않는다. 공통 radius는 앱 `20px`, 위젯 `16px`, 내부 카드 `10px`, 컨트롤 `8px`이며, 실제 테마 override가 있는 요소는 CSS를 확인한다.

Glass/Aurora 시안은 불투명 단색 박스를 올리는 방식으로 표현하지 않는다. 뒤 배경 이미지/gradient, glass surface의 투명도, blur/effect, 글자 대비를 한 화면에서 함께 확인한다. 다만 Figma blur가 Tauri/WebView에서 똑같이 재현된다는 뜻은 아니다. 구현 검증 항목으로 남긴다.

테마 CSS 파일은 항상 색만 담당한다고 전제하지 않는다. 일부 파일에는 별도 표면/geometry 보정이 남아 있다. 공통 geometry는 토큰을 우선하고, 발견된 override는 현재 코드와 비교한 뒤 디자인 설명에 기재한다.

## 11. Widget library와 상태

각 위젯은 공통 frame 위에 콘텐츠를 얹는다. Figma variant는 적어도 실제 구현에 있는 기본 상태와 대표적인 상호작용을 구분한다. 모든 위젯이 아래 상태를 전부 가진다고 가정하지 말고 해당 TSX에서 지원 여부를 확인한다.

| 상태                       | Figma에서 확인할 내용                                          |
| -------------------------- | -------------------------------------------------------------- |
| Default                    | 실제 데이터가 있을 때 밀도와 콘텐츠 hierarchy                  |
| Empty                      | 비어 있는 안내가 과하게 높이를 차지하거나 프레임을 밀지 않는지 |
| Hover / Focus              | 작은 툴팁, hover 색, 키보드 포커스가 콘텐츠를 가리지 않는지    |
| Editing                    | 저장/취소, 편집 도구와 본문이 겹치지 않는지                    |
| Overflow                   | 위젯 내부 스크롤과 전체 앱 스크롤의 경계                       |
| Compact / Floating         | 지원되는 위젯의 작은 배치, detached window, 고정 상태          |
| Disabled / Loading / Error | 실제 데이터 연결/네트워크 상태가 지원되는 경우만               |

Figma 위젯 Section에서 같은 Theme set, Viewport, 콘텐츠 샘플을 재사용해 비교한다. Calendar의 Day/Week/Month 및 빈 all-day 영역, Career 상태 selector/URL 액션, Memo 편집, Diary 날짜/이미지 블록처럼 기능상 중요한 상태는 별도 component variant로 정리한다. 색상 칩이나 사용자 선택 색은 theme color와 다른 semantic role로 표시한다.

## 12. Diary canvas는 별도 설계

현재 Diary workspace는 일반 DashboardGrid의 위젯 카드 목록이 아니라 `DiaryWorkspace.tsx`의 전용 캔버스다. 따라서 `Widget / Frame`에 억지로 끼워 넣지 말고 별도 Page 또는 section으로 만든다.

**Figma 제안 구성**: `Diary Canvas` root → 상단 날짜/도구 영역 → 작업 캔버스 → 이동 가능한 콘텐츠 블록(텍스트, 이미지, 스티커 등 실제 구현 항목) → 선택/편집 도구. 자유 배치와 모바일 흐름을 각각 표현한다. 코드의 저장 형식과 실제 지원 블록은 `DiaryWorkspace.tsx`, `DiaryImageEditor.tsx`, `src/styles/widgets/diary-workspace.css`를 확인해 일치시킨다. 드래그 가능한 것처럼 보이게 그렸다면 실제 구현 여부도 handoff에서 명시한다.

## 13. Auto Layout과 반응형 설계

- Compact/Wide는 `DashboardGrid.tsx`와 `gridDefaults.ts`의 12-column 기반 배치를 확인한다. 좌표/높이는 저장된 사용자 배치가 기본값보다 우선할 수 있다.
- Compact/Wide에서는 위젯을 같은 크기로 강제하지 않는다. 공통 frame 규격은 통일하되, 그리드 셀의 폭·높이와 콘텐츠 배치는 사용자 목적과 위젯 성격에 따라 달라진다.
- 모바일은 `MobileLayout` 안에서 세로 흐름을 우선한다. 데스크톱 spacing을 그대로 복사하지 않고 `--gd-mobile-*` 변수를 사용한다.
- 최소폭에서 title/actions가 충돌할 때의 줄바꿈, 줄임표, action 우선순위를 Figma에서 검토한다. 코드는 `GlassCard.tsx` 및 각 위젯의 실제 DOM/CSS와 대조한다.
- 넘치는 목록/달력/편집기만 해당 내부 영역에서 스크롤하도록 설계한다. 빈 콘텐츠 때문에 긴 빈 공간을 만들지 않는다.
- 터치 화면은 action target의 실제 모바일 토큰을 사용한다. hover 전용 정보는 모바일에서 접근 가능한 대체 행동이 있는지 확인한다.
- Figma Auto Layout은 유연한 제약을 보여주는 도구다. React Grid Layout의 저장 좌표와 CSS clamp를 자동 생성하지 않으므로, 최종 구현값은 handoff에 별도로 기록한다.

## 14. 화면에서 코드로 넘기기

아래는 **현재 구현값으로 채운 예시**다. Figma 프레임 Description에는 이처럼 값과 출처를 같이 적는다. 개인 데이터/사용자 저장 배치 좌표는 고정 디자인 값이 아니므로 포함하지 않는다.

```text
Feature / 위젯: Compact Dashboard의 Calendar 프레임
Figma page + frame: 02 Widget Library / Widget/Calendar / Compact Dashboard / Default
Implementation status: 현재 구현된 공통 프레임 치수. 사용자별 일정 내용은 예시 데이터로만 표현.
Theme set + dashboard size: Glass Dark / 720 x 540
Component state: Default (일정 있음); Empty는 별도 variant
Shared frame: Widget/Frame = GlassCard의 .glass-card.widget-frame
Widget title Text Style: compact/widget/title/bold
Widget title: 13px, Pretendard Bold, line-height 1.2
Widget subtitle Text Style: compact/widget/subtitle/medium
Widget subtitle: 10.5px, Pretendard Medium, line-height 1.25
Header icon size: 21px
Header icon-title gap: 6px
Header top padding: 4px
Header bottom padding: 4px
Body left inset: 8px
Body right inset: 8px
Widget row gap: 8px
Widget column gap: 8px
Color: accent #EC699C; widget gradient #282F41 58% -> #0A0E19 48%
Radius: widget 16px; Pixel Desk variant만 0px
Scroll owner: 일정 목록이 넘칠 때 widget body
Source / 출처: src/components/glass/GlassCard.tsx;
  src/styles/compact-dashboard-density.css (--gd-widget-*);
  src/components/grid/DashboardGrid.tsx (GRID_SETTINGS.laptop);
  src/styles/themes/glass-dark.css (--primary, --gd-surface-bg);
  src/styles/widget-radius-rules.css (--gd-radius-widget)
```

구현 전에 다음 순서로 코드를 확인한다.

1. 셸과 Diary 분기 확인: `src/App.tsx`, `AppShell.tsx`, `MobileLayout.tsx`, `DashboardGrid.tsx`.
2. 일반 frame 확인: `src/components/glass/GlassCard.tsx` 및 `src/styles/widget-system.css`.
3. 위젯 ID/컴포넌트/기본 배치 확인: `src/constants/widgets.ts`, `WidgetRenderer.tsx`, `gridDefaults.ts`.
4. 간격/타이포/모서리 확인: `layout-tokens.css`, `mobile-shared-layout.css`, `widget-radius-rules.css`.
5. 테마/전용 surface 및 콘텐츠 확인: `src/styles/themes/`, `src/styles/widgets/`, 해당 TSX.
6. 시안에서 달라진 값이 공통 규격인지 예외인지 정한다. 공통 값은 token 소유 파일, 위젯 콘텐츠는 해당 위젯 CSS에 둔다.
7. `npm.cmd run build`와 `npm.cmd run lint` 등 프로젝트 검증을 수행하고, 같은 viewport/theme/state의 화면으로 Figma와 비교한다.

CSS 적용 순서를 확인해야 할 때는 `src/styles/index.css`를 본다. 새 스타일 파일을 추가하거나 import 순서를 바꾸는 것은 시안 반영과 별개의 구현 변경으로 handoff에 표시한다.

## 15. 검수 체크리스트

- [ ] Compact Dashboard (Tauri/WinUI), Wide Dashboard, Mobile Dashboard를 각각 올바른 셸에 연결했다.
- [ ] Diary 캔버스를 일반 widget grid로 잘못 표현하지 않았다.
- [ ] 공통 Widget Frame과 선택적 icon/subtitle/actions를 실제 `GlassCard` 구조와 맞췄다.
- [ ] 공통 간격/제목/아이콘은 CSS token을 연결하고, 임의의 가짜 token을 만들지 않았다.
- [ ] Compact/Wide와 Mobile의 코드 토큰을 구분하고, 공통 역할과 화면별 크기를 혼동하지 않았다.
- [ ] Pixel Desk는 각지고, Pink Diary는 둥근 테마로 구분했다.
- [ ] Glass 계열은 배경과 반투명 표면/blur를 함께 검토하고 텍스트 대비를 확인했다.
- [ ] 테마 간 차이를 “색만 다름”으로 단정하지 않고 CSS의 실제 override를 확인했다.
- [ ] 모든 위젯의 콘텐츠 비율을 강제로 같게 만들지 않고, 공통 frame과 개별 body 규칙을 구분했다.
- [ ] 편집/빈 상태/hover/focus/overflow 등 Figma 상태가 실제 코드 지원 범위와 일치한다.
- [ ] Figma 제안과 현재 구현이 구분되어 있고, 코드 경로/미결 사항이 handoff에 기록됐다.

## 관련 문서

- [UI Architecture](UI_ARCHITECTURE.md): 파일 연결과 위젯별 구조
- [CSS Structure](CSS_STRUCTURE.md): 스타일 파일 책임과 적용 순서
- [Mobile UI File Map](mobile-ui-map.md): 모바일 컴포넌트/스타일 경로
