# Glassday Figma Guide

이 문서는 기존 Figma Variables와 Components를 재사용해 Glassday의 대시보드 화면을 구성하는 초보자용 안내다. 화면 설계와 코드 구현은 자동 동기화되지 않으므로, 디자인 결과를 코드에 반영할 때는 연결된 TSX/CSS를 확인한다. 코드 파일의 전체 연결 관계는 [UI Architecture](UI_ARCHITECTURE.md)에서 확인한다.

제품 화면 이름은 크기와 쓰임을 기준으로 구분한다. `Compact Dashboard`는 원래 목표인 데스크톱 위젯 대시보드로, 여러 위젯을 한 화면에 담는 `720 × 540` 화면이다. 큰 비교 화면은 `Wide Dashboard`, 휴대폰 화면은 `Mobile Dashboard`라고 부른다. 코드의 기존 layout key `laptop`은 호환성을 위해 유지한다.

> 코드 기준일: 2026-12-03. 이 문서는 Figma 파일을 자동 생성하거나 코드와 양방향 동기화하지 않는다. WinUI/Tauri 실행 및 설치 방식은 [Windows 데스크톱 실행·설치·업데이트 안내](guides/windows-desktop-run-install-update.md)를 본다.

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
  Collections / Typography
  Styles / Text / Effects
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
5. 왼쪽 Collections 옆 `+`로 `Typography` 컬렉션을 하나 만든다. 이 안에 String `font/family/default = Pretendard`, Number `type/compact/widget/title/size = 13`, Number `type/compact/widget/title/weight = 700`을 만든다. 컬렉션 안 표 우측 위 `+`에서 변수 타입을 선택한다. Starter에서도 이 순서대로 진행할 수 있다.
6. `Compact Dashboard / 720x540` Frame을 먼저 만들고, 앱에서 실제로 쓰는 위젯 구성과 공통 여백을 배치한다.
7. 같은 화면을 복제해 Wide와 Mobile 크기로 바꾸되, 실제 코드에서 다른 셸을 쓰는 부분은 각각 따로 구성한다.
8. Screens에서 테마별 비교 Frame을 만든다. Starter에서는 테마 전환을 Mode로 표현하지 말고 기존 색상 변수를 적용한 정적 Frame으로 비교한다. Compact/Wide/Mobile도 각각의 화면 크기 변수를 사용한다.
9. Prototype 연결과 Description에 코드 파일 연결을 기록한다.

## 5. 이름 붙이는 규칙

Figma 이름에는 `/`를 사용해 Assets 패널에서 계층화한다. 화면 이름에는 대시보드 전체임을 나타내는 `Dashboard`를 붙이고, Description에는 실제 코드 연결을 적는다.

| Figma 자산 | 권장 이름 / 예시 | Description에 기록 |
|---|---|---|
| Color variable | `theme/pastel/color/surface-widget`, `theme/glass-dark/color/text-primary`, `theme/aurora/color/border-default`, `theme/pixel-desk/color/accent` | Theme CSS 파일, CSS token, 적용 selector, HEX/RGBA |
| Font family variable (String) | `font/family/default`, `font/family/mac-core`, `font/family/pixel-desk` | 실제 Figma 폰트 이름, CSS font stack, 대체 폰트 여부 |
| Font property variable (Number) | `type/compact/widget/title/size`, `type/compact/widget/title/weight`, `type/compact/widget/title/line-height` | 크기/굵기/행간, 화면 밀도, CSS token |
| Spacing variable | `space/compact/widget/outer-gap`, `space/wide/widget/outer-gap`, `space/mobile/widget/gap` | `--gd-*` CSS variable, 실제 적용 component |
| Radius variable | `radius/app`, `radius/widget`, `radius/card`, `radius/control` | `--gd-radius-*`, Pixel Desk의 0px 예외 |
| Text style | `type/compact/widget/title`, `type/wide/widget/title`, `type/mobile/widget/title`, `type/body/default` | 변수로 연결한 폰트 속성 묶음과 코드 token |
| Effect style | `effect/glass/light`, `effect/glass/dark`, `effect/shadow/widget` | blur/opacity/shadow와 theme CSS |
| Component        | `Widget/Frame`, `Widget/Calendar`, `Widget/Money`, `Control/Icon Button`, `Navigation/Workspace Item`                                          | TSX 경로와 CSS 경로                                 |
| Screen frame     | `Theme/Glass Dark/Wide Dashboard/1440x1024`, `Theme/Pink Diary/Mobile Dashboard/402x874`                                                             | 구현/제안 구분, 상태, 테스트 조건                   |

색상 이름은 `theme/{theme-id}/color/{semantic-role}`로 통일한다. 예: `theme/mac-core/color/accent`, `theme/glass-dark/color/text-primary`, `theme/pink-diary/color/surface-widget`. 기존 변수 이름이 있으면 그대로 연결한다. 임시 시안색은 `proposal/` 접두어를 붙인다.

## 6. 코드에 연결하며 정리하는 순서

이미 Foundations, Variables, Components를 만들었다면 다시 만들지 않는다. 아래는 기존 자산을 코드와 대조하고 화면을 조립하는 순서다.

1. 기존 Color Variables를 재사용하고 CSS token과 실제 사용 위치를 Description에 연결한다.
2. 기존 Spacing/Size Variables를 확인하고 코드 token 중 누락된 항목만 추가한다. Compact/Wide/Mobile 값이 실제로 다른 경우에만 분리한다.
3. `Typography` 컬렉션에는 원자값을 둔다. String 변수는 폰트 family와 style/weight 이름에, Number 변수는 크기·숫자 weight·행간에 쓴다. 이름은 `type/{viewport}/{role}/{property}`로 짓는다.
4. Text Style은 family, 크기, 굵기, 행간을 함께 적용하는 완성된 조합이다. 가능한 속성은 Variables에 연결하고, 나머지 고정 속성도 Text Style에 저장한다. Variable이 재료라면 Text Style은 한 번에 적용하는 레시피다.
5. Compact/Wide/Mobile은 각각의 값 변수를 사용한다. Pixel Desk 같은 폰트 예외는 별도 family 변수와 Text Style로 둔다. 폰트가 Figma에 설치되지 않았다면 다른 폰트로 대체될 수 있으므로 Description에 적는다.
6. 기존 Text/Effect Styles를 코드값과 대조한다. blur/shadow 및 테마별 적용 위치에 더해, Theme CSS의 폰트와 적용 대상도 Description에 적는다.
7. 버튼, 입력, icon slot, badge, empty state 등 Base Components를 먼저 재사용한다.
8. 기존 `Widget / Frame`에 위젯 본문을 연결하고 누락된 상태 variant만 추가한다.
9. Screens에서 기존 component와 styles를 조립한다. 실제 테마 색상 값은 Theme CSS를 기준으로 한다.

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

**Figma에 넣을 색의 출처:** [Figma Color Reference](FIGMA_COLOR_REFERENCE.md)는 코드에 정의된 테마/공통 색상 token의 검색표다. 438개를 전부 변수로 만들라는 뜻이 아니다. 지금 만드는 화면에서 실제 쓰는 의미 역할(accent, text, surface, border 등)만 선택하고, 같은 역할의 기존 변수가 있으면 재사용한다.

[Direct CSS Color Audit](FIGMA_DIRECT_COLORS.md)는 디자인용 팔레트가 아니라 CSS에 색이 직접 적힌 위치를 찾는 개발자용 조사표다. 그 안의 수천 줄은 변수 후보도, 전부 입력해야 하는 Figma 값도 아니다. 특정 위젯의 특정 상태가 코드와 다를 때만 해당 CSS 선택자와 적용 순서를 찾아보며, 일반적인 Figma 제작에서는 열지 않아도 된다.

색상 variable 한 개마다 코드 연결과 표현값을 같이 기록한다. 불투명 색상은 **6자리 HEX `#RRGGBB`**, 투명도가 있으면 **8자리 HEX `#RRGGBBAA`**와 CSS **`rgba(R, G, B, A)`**를 함께 적는다. `AA`는 알파를 16진수 바이트로 표기한 값이고, `A`는 `0`(완전 투명)부터 `1`(불투명)까지의 소수다. 예: 흰색 15% 불투명은 `#FFFFFF` + Figma Opacity `15%`, `#FFFFFF26`, `rgba(255, 255, 255, 0.15)`. Figma variable은 HEX와 Opacity field로 입력하고 Description에는 CSS RGBA도 남긴다.

그라데이션처럼 색 정지점이 여러 개면 각 정지점을 별도 행/변수로 기록한다. 색 변수에는 단색과 알파만 넣고, 그라데이션 각도·정지점 위치·blur는 Effect/Gradient style과 Description으로 구분한다. CSS가 HSL로 정의한 값은 원본 HSL도 함께 남긴다. 아래 HEX/RGBA는 해당 HSL을 sRGB로 환산한 표기이며, 구현값은 CSS 원본을 기준으로 한다.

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

코드 custom property를 Variable Description에 그대로 적는다. 아래 값은 2026-12-03 현재 CSS에서 확인한 값이다. `clamp()` 값은 기준 Frame 폭에서 실제 계산값을 확인해 기록하고, min/max/range도 Description에 남긴다. 스크린샷의 현재 구조를 유지하며 Collection은 `Theme Colors`, `Layout`, `Typography` 세 개만 사용한다. Radius도 숫자형이므로 `Layout`에 둔다. Blur/Shadow처럼 여러 속성을 묶는 효과는 Variables가 아니라 Effect Style로 둔다.

| Collection | 넣을 변수 | 모드 없이 테마/화면 구분하기 |
|---|---|---|
| `Theme Colors` | 테마별 배경, 표면, 글자, 테두리, 강조색 Color Variables | `theme/glass-light/color/accent`, `theme/glass-dark/color/accent`처럼 테마 ID를 이름에 포함 |
| `Typography` | 폰트 이름 String Variables, 크기/굵기 Number Variables | `type/compact/widget/title/size`, `type/mobile/widget/title/size`처럼 화면과 역할을 이름에 포함 |
| `Layout` | 간격, inset, 크기, 터치 영역, 반경 Number Variables | `space/compact/...`, `space/wide/...`, `space/mobile/...`, `radius/widget`처럼 역할과 화면을 이름에 포함 |

컬렉션에 기본 Mode 하나가 보이는 건 정상이다. 추가 Mode 열이 없다는 이유로 컬렉션이 잘못 만들어진 게 아니다. Starter에서는 Mode 대신 각 변수 이름으로 컨텍스트를 표시한다. 나중에 여러 Mode를 쓸 수 있게 되더라도 현재 변수와 Styles를 지우고 다시 만들 필요는 없다.

### Typography Variable과 Text Style 만들기

1. Variables 패널에서 `Typography` 컬렉션을 열어 기존 변수를 먼저 찾고, 빠진 값만 추가한다.
2. 폰트 이름에는 String, 크기와 숫자형 굵기에는 Number를 쓴다. 우선 Compact 제목 기준으로 `font/family/default = Pretendard`, `type/compact/widget/title/size = 13`, `type/compact/widget/title/weight = 700`을 만든다.
3. `type/compact/widget/title` Text Style을 만들고 이 변수들을 폰트, 크기, 굵기 속성에 연결한다. 행간은 CSS `1.2`를 Number에 그대로 넣지 말고, Text Style에 `120%`로 직접 설정한다. Figma는 String 변수를 폰트 family/style/weight, Number 변수를 크기·숫자 weight·행간 같은 지원 속성에 적용할 수 있다.
5. 다른 Text Layer에 이 Text Style을 적용해 같은 속성 조합을 재사용한다. Variable은 단일 값, Text Style은 여러 글자 속성을 묶어 적용하는 역할이다.
6. 해당 속성에 `Apply variable`이 나타나지 않으면 그 값은 Text Style에 직접 저장한다. 지원되지 않는 속성을 억지로 변수화하거나 Mode를 가정하지 않는다.

Figma 공식 안내: [Variables를 글꼴 속성에 적용](https://help.figma.com/hc/en-us/articles/15343107263511-Apply-variables-to-designs), [Variables와 Styles 차이](https://help.figma.com/hc/en-us/articles/15871097384471-The-difference-between-variables-and-styles), [플랜별 Modes](https://help.figma.com/hc/en-us/articles/360040328273-Compare-Figma-plans-and-features).

| Figma 변수 그룹 | Figma 이름 | 코드 token / 원본 파일 | 실제 적용 위치 | 현재 의미/값 |
| ------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `Spacing / Compact`    | `space/compact/widget/outer-gap`                                     | `GRID_SETTINGS.laptop.widgetGap`, `columnGutter` / `DashboardGrid.tsx`                          | 720×540 위젯 그리드                        | 행·열 모두 `8px`; grid rowHeight `40px`                                              |
| `Spacing / Compact`    | `space/compact/widget/frame-inset-x`                                 | `--gd-widget-shell-pad-x` / `compact-dashboard-density.css`                                       | `.widget-frame__body`                     | `8px`                                                                                   |
| `Spacing / Compact`    | `space/compact/widget/header-pad-y`                                  | `--gd-widget-header-pad-top`, `--gd-widget-header-pad-bottom` / `compact-dashboard-density.css` | `.widget-frame__header` 위/아래           | 각각 `4px`                                                                              |
| `Spacing / Wide`       | `space/wide/widget/row-gap`                                          | `--gd-widget-outer-gap` / `layout-tokens.css`; `DashboardGrid.tsx` fallback                     | Wide 위젯 그리드 행 간격                    | `12px`                                                                                  |
| `Spacing / Wide`       | `space/wide/widget/column-gap`                                       | `DashboardGrid.tsx` `columnGutter` fallback                                                     | Wide 위젯 그리드 열 간격                    | `clamp(12px, canvas width × 0.0167, 24px)`; 1440px 기준 `24px`                         |
| `Spacing / Wide`       | `space/wide/widget/frame-inset-x`                                    | `--gd-widget-desktop-pad-x` / `layout-tokens.css`                                                 | `.widget-frame__body`                     | `clamp(12px, 0.85vw, 16px)`; 1440px 기준 `12.24px`                                    |
| `Spacing / Wide`       | `space/wide/widget/header-pad-y`                                     | `--gd-widget-desktop-header-top`, `--gd-widget-desktop-header-bottom` / `layout-tokens.css`     | `.widget-frame__header` 위/아래           | 각각 `clamp(8px, 0.55vw, 12px)`; 1440px 기준 `8px`                                    |
| `Spacing / Wide`       | `space/wide/widget/content-start`                                    | `--gd-widget-desktop-content-top` / `layout-tokens.css`                                           | 헤더 다음 body 시작선                       | `--gd-ratio-1` (`4px`)                                                                |
| `Spacing / Compact`    | `space/compact/widget/header-gap`                                    | `--gd-widget-header-gap` / `compact-dashboard-density.css`                                        | icon slot과 제목 copy 사이                  | `6px`                                                                                   |
| `Spacing / Wide`       | `space/wide/widget/header-gap`                                       | `--gd-widget-header-gap` / `layout-tokens.css`                                                    | icon slot과 제목 copy 사이                  | `8px`                                                                                   |
| `Spacing / Compact`    | `space/compact/widget/copy-gap`                                      | `--gd-widget-copy-gap` / `compact-dashboard-density.css`                                          | 제목과 부제목 사이                          | `2px`                                                                                   |
| `Spacing / Wide`       | `space/wide/widget/copy-gap`                                         | `--gd-widget-copy-gap` / `layout-tokens.css`                                                      | 제목과 부제목 사이                          | `4px`                                                                                   |
| `Typography / Compact` | `type/compact/widget/title`                                          | `--gd-widget-title-size` / `compact-dashboard-density.css`; weight / `layout-tokens.css`        | `.widget-frame__title`                    | `13px`, weight `700`, line-height `1.2`                                             |
| `Typography / Wide`    | `type/wide/widget/title`                                             | `--gd-widget-title-size` / `layout-tokens.css`                                                    | `.widget-frame__title`                    | `clamp(14px, 0.88vw, 16px)`; 1440px 기준 `14px`, weight `700`, line-height `1.25` |
| `Typography / Compact` | `type/compact/widget/subtitle`                                       | `--gd-widget-subtitle-size` / `compact-dashboard-density.css`; weight / `layout-tokens.css`     | `.widget-frame__subtitle`                 | `10.5px`, weight `550`, line-height `1.25`                                          |
| `Typography / Wide`    | `type/wide/widget/subtitle`                                          | `--gd-widget-subtitle-size` / `layout-tokens.css`                                                 | `.widget-frame__subtitle`                 | `clamp(12px, 0.68vw, 13px)`; 1440px 기준 `12px`, weight `550`, line-height `1.35` |
| `Typography / Compact` | `type/compact/widget/section-title`                                  | `--gd-section-title-size` / `compact-dashboard-density.css`                                       | 위젯 내부 section headings                  | `11px`, weight `700`, line-height `1.2`                                             |
| `Typography / Wide`    | `type/wide/widget/section-title`                                     | `--gd-section-title-size` / `layout-tokens.css`                                                   | 위젯 내부 section headings                  | `13px`, weight `700`, line-height `1.3`                                             |
| `Size / Compact`       | `size/compact/widget/icon-slot`                                      | `--gd-widget-header-icon-size` / `compact-dashboard-density.css`                                  | `.widget-frame__icon`                     | `21px`                                                                                  |
| `Size / Wide`          | `size/wide/widget/icon-slot`                                         | `--gd-widget-header-icon-size` / `layout-tokens.css`                                              | `.widget-frame__icon`                     | `clamp(24px, 1.4vw, 28px)`; 1440px 기준 `24px`                                        |
| `Spacing / Mobile`     | `space/mobile/widget/gap`                                            | `--gd-mobile-widget-gap` / `layout-tokens.css`                                                    | `mobile-shared-layout.css`의 widget stack | `8px`                                                                                   |
| `Spacing / Mobile`     | `space/mobile/widget/inset`                                          | `--gd-mobile-widget-inset` / `layout-tokens.css`                                                  | 모바일 위젯 안쪽 여백                       | `clamp(12px, 3vw, 16px)`                                                                |
| `Spacing / Mobile`     | `space/mobile/page/gutter`                                           | `--gd-mobile-page-gutter` / `layout-tokens.css`                                                   | 모바일 페이지 좌우 gutter                   | `clamp(12px, 4.25vw, 16px)`                                                             |
| `Typography / Mobile`  | `type/mobile/widget/title`                                           | `--gd-mobile-widget-title-size` / `layout-tokens.css`                                             | 모바일 공통 위젯 제목                       | `clamp(14px, 3.7vw, 16px)`                                                              |
| `Typography / Mobile`  | `type/mobile/widget/subtitle`                                        | `--gd-mobile-widget-subtitle-size` / `layout-tokens.css`                                          | 모바일 공통 위젯 부제목                     | `clamp(11px, 3vw, 12px)`                                                                |
| `Size / Mobile`        | `size/mobile/widget/icon-slot`                                       | `--gd-mobile-widget-icon-size` / `layout-tokens.css`                                              | 모바일 공통 위젯 아이콘                     | `clamp(22px, 6vw, 26px)`                                                                |
| `Size / Mobile`        | `size/mobile/action-target`                                          | `--gd-mobile-action-size` / `layout-tokens.css`                                                   | 모바일 버튼 터치 영역                       | `clamp(44px, 11vw, 48px)`                                                               |
| `Radius / Shared`      | `radius/app`, `radius/widget`, `radius/card`, `radius/control` | `--gd-radius-*` / `layout-tokens.css`                                                             | 앱/창, 위젯, 내부 카드, 컨트롤              | 기본 `20 / 16 / 10 / 8px`; Pixel Desk `0px` 예외                                      |

위 값은 모두 화면 왼쪽의 기존 `Layout` Collection 안에 만든다. 변수 표 오른쪽 위 `+` → `Number`를 선택하고, 변수 이름을 입력한 뒤 Value 칸에는 숫자만 입력한다(`12`, `24`, `12.24`, `8`, `4`; `px`는 쓰지 않음). `Spacing / Wide`는 Collection 이름이 아니라 변수의 역할을 설명하는 그룹이다.

`clamp()`는 변수 하나에 수식 그대로 저장하지 않는다. Figma 기준 프레임 폭 `1440px`에서 계산해 저장한다: 열 간격은 `clamp(12, 1440 × 0.0167, 24) = 24`; frame inset은 `clamp(12, 1440 × 0.0085, 16) = 12.24`; 헤더 위/아래는 `clamp(8, 1440 × 0.0055, 12) = 8`. 다른 폭을 시안으로 만들 때는 그 폭의 계산값을 별도 이름(예: `space/wide-1024/widget/frame-inset-x`)으로 둔다. 변수는 Figma 시안 안의 값이며 CSS/React 코드를 자동으로 바꾸지는 않는다.

Spacing primitive는 `--gd-space-*` 및 `--gd-ratio-*`이고, 모바일은 별도 `--gd-mobile-space-*` 축을 쓴다. Wide 기본값은 `src/styles/layout-tokens.css`, Compact 재정의는 `src/styles/compact-dashboard-density.css`, 모바일 공통값은 `src/styles/mobile-shared-layout.css`가 소비한다. 실제 그리드 간격은 `src/components/grid/DashboardGrid.tsx`의 `GRID_SETTINGS`에서 Compact에 `8px`을 지정하고, Wide는 CSS 토큰을 읽는다. CSS 토큰만 바꾸면 React Grid Layout의 숫자 간격이 자동으로 바뀌지 않는다.

### 공통 Text Style 입력값

색상은 위의 [전체 색상 입력표](FIGMA_COLOR_REFERENCE.md)에서 각 테마의 `foreground`, `muted-foreground`, `primary`와 표면용 토큰을 사용한다. 아래는 **크기·굵기·행간**의 공통 기준이며, 위젯별 특수 제목이나 사용자가 Memo에서 직접 고른 폰트는 별도 상태다.

| Figma Text Style | 적용 화면 | 기본 폰트 | 크기 / Weight / Line height | 코드 출처 |
|---|---|---|---|---|
| `type/compact/widget/title` | Compact | 테마의 앱 폰트 | `13px / 700 / 1.2` | `compact-dashboard-density.css`의 `--gd-widget-title-size`, `--gd-widget-title-line-height`; `layout-tokens.css`의 `--gd-widget-title-weight` |
| `type/compact/widget/subtitle` | Compact | 테마의 앱 폰트 | `10.5px / 550 / 1.25` | 같은 파일의 subtitle 토큰 + `layout-tokens.css`의 weight |
| `type/compact/section/title` | Compact | 테마의 앱 폰트 | `11px / 700 / 1.2` | 같은 파일의 `--gd-section-title-size`; `layout-tokens.css`의 weight |
| `type/compact/control` | Compact 위젯 | 테마의 앱 폰트 | `11px / 상속 / 1.2` | `compact-dashboard-density.css`의 위젯 button/input/select 규칙 |
| `type/wide/widget/title` | Wide | 테마의 앱 폰트 | `clamp(14px, 0.88vw, 16px) / 700 / 1.25` | `layout-tokens.css` → `widget-system.css` |
| `type/wide/widget/subtitle` | Wide | 테마의 앱 폰트 | `clamp(12px, 0.68vw, 13px) / 550 / 1.35` | `layout-tokens.css` → `widget-system.css` |
| `type/wide/section/title` | Wide | 테마의 앱 폰트 | `13px / 700 / 1.3` | `layout-tokens.css`의 `--gd-section-title-*` |
| `type/mobile/widget/title` | Mobile | 테마의 앱 폰트 | `clamp(14px, 3.7vw, 16px) / 700 / 아이콘 높이` | `layout-tokens.css` → `mobile-shared-layout.css` |
| `type/mobile/widget/subtitle` | Mobile | 테마의 앱 폰트 | `clamp(11px, 3vw, 12px) / 상속 / 1.3` | `layout-tokens.css` → `mobile-shared-layout.css` |

기본 앱 폰트는 `src/styles/base.css`의 `Pretendard → Apple SD Gothic Neo → Noto Sans KR → Malgun Gothic → sans-serif`다. Mac Core는 `src/styles/themes/mac-core.css`의 Apple SD Gothic Neo/SF 계열 스택, Pixel Desk는 `src/styles/themes/pixel.css`의 `Mona12 → MonaS12 → RoundedFixedsys → NeoDunggeunmo → ...` 스택을 기본으로 쓴다. 설정에서 사용자가 앱 폰트를 바꾸면 해당 선택값이 우선할 수 있다. Figma에 해당 폰트가 설치되지 않았다면 대체 폰트임을 Description에 적는다.

### 이미 만든 Variables와 테마 비교

이미 만든 Variables와 Components를 Glassday의 단일 기준으로 사용한다. 같은 역할의 변수가 있으면 새 사본을 만들지 말고 기존 변수의 Description에 CSS token·원본 파일·사용 selector를 연결한다. 테마별 색상은 기존 컬렉션 구조를 우선하며, 필요할 때 `theme/{theme-id}/color/{role}` 규칙으로 이름을 정리한다. Spacing/Size/Radius는 Compact/Wide와 Mobile 값이 실제로 다를 때만 별도 변수로 둔다. 모드나 컬렉션의 추가/분리는 현재 파일에서 실제 지원되고 기존 작업과 충돌하지 않는지 확인한 뒤에만 한다.

공통 spacing/typography를 테마마다 복사하지 않는다. 단, 실제 theme CSS가 특정 화면/위젯의 geometry를 override할 수 있으므로 “모든 테마는 색만 다르다”고 단정하지 않는다. 시안에서 공통값과 검증된 예외값을 분리해 기록하고, 예외가 발견되면 소유 CSS selector와 함께 handoff한다.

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

Pixel Desk만 radius 0인 테마 예외다. Pink Diary는 레트로라는 ID를 쓰지만 각진 Pixel 모드가 아니므로 사각형으로 그리지 않는다. 일반 radius 기본 사다리는 app/widget/card/control `20/16/10/8px`이며, 실제 테마 override가 있는 요소는 CSS를 확인한다.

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
Widget title: 13px / 700 / line-height 1.2; subtitle: 10.5px / 550 / 1.25
Header: icon 21px, icon-title gap 6px, top/bottom padding 4px
Body inset: 좌우 8px; widget-to-widget gap: 행/열 8px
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
