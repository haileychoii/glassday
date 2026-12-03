# Glassday Figma 제작 가이드

이 문서는 현재 `laptop-ui` 코드의 UI 구조를 기준으로 Figma에서 Glassday 화면과 위젯을 설계하고, 결과를 React/CSS 작업으로 넘기는 방법을 정리한다. Figma 시안은 코드의 실제 동작을 대체하지 않는다. 아래에서 **현재 구현**과 **Figma 제안**을 구분해 적는다.

이름은 목적에 따라 나눈다. Git 브랜치 `laptop-ui`는 개발 이력을 위한 이름이므로 Figma 화면명에 넣지 않는다. 실제 제품 화면은 노트북 기기 자체보다 작은 데스크톱 위젯 대시보드이므로, Figma에서는 `Desktop Widget`으로 부른다. 코드 내부의 기존 layout key는 호환성을 위해 `laptop`으로 유지한다.

> 코드 기준일: 2026-12-03. 변경 후에는 실제 CSS 변수와 컴포넌트를 다시 확인한다. 이 문서는 Figma 파일을 자동 생성하거나 코드와 양방향 동기화하지 않는다. WinUI/Tauri 실행 및 설치형 앱의 현재 지원 범위는 [Windows 데스크톱 실행·설치·업데이트 안내](guides/windows-desktop-run-install-update.md)를 본다.

## 1. 화면 구조부터 구분하기

Glassday는 같은 데이터를 서로 다른 레이아웃 셸에 표시한다. Figma 페이지를 만들 때 아래 화면을 별도 Frame으로 둔다.

| 화면 | 현재 코드 연결 | Figma에서 다룰 것 |
|---|---|---|
| Wide 웹 대시보드 | `App.tsx` → `AppShell.tsx` → `DashboardGrid.tsx` | 브라우저 공간을 채우는 사이드바, 상단바, 작업공간, 위젯 그리드 |
| Desktop Widget / Tauri / WinUI | `AppShell` / `DashboardGrid`; WinUI는 WebView2로 같은 React 앱 표시 | Figma 기준 및 네이티브 앱 시작 크기 `720 × 540`; 컴팩트 데스크톱 배치와 내부 스크롤 |
| 세로 모바일 웹 | `App.tsx` → `MobileLayout.tsx` → `MobileDashboard.tsx` | 모바일 내비게이션, 단일 열 위젯 흐름, 터치 상태 |
| 가로 모바일 웹 | `App.tsx`의 화면 모드 판단 후 `AppShell` | Wide/Laptop 셸의 축소판으로 확인 |
| Diary 작업공간 | `DashboardGrid.tsx`가 Diary일 때 `DiaryWorkspace.tsx` 반환 | 일반 위젯 그리드가 아닌 전용 자유 배치 캔버스와 편집 상태 |

Tauri에서는 창 폭이 좁아져도 모바일 셸로 바꾸지 않는다. 세로 모바일 웹만 `MobileLayout`을 사용한다. 네이티브 Desktop Widget 창의 기본 크기는 `720 × 540`이며 사용자가 다시 크기를 조절할 수 있다. 프로젝트 화면을 캡처해 비교할 때는 운영체제 배율과 창 크기를 함께 기록한다.

## 2. 코드 연결 지도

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

`WidgetRenderer`와 `WidgetSlot`은 데스크톱/모바일 전환 시 같은 React 위젯 DOM을 옮겨 편집 중 입력이나 열린 상태를 보존한다. Figma에서는 화면마다 다른 화면 모드를 만들되, 동일한 정보 구조와 상태를 연결한다. 표시 밀도와 배치는 화면에 맞게 달라도 된다.

### 위젯 이름과 코드 파일

실제 registry는 `src/constants/widgets.ts`, 화면 컴포넌트 연결은 `src/components/widgets/WidgetRenderer.tsx`, 기본 grid 좌표는 `src/components/grid/gridDefaults.ts`가 담당한다. Figma component 이름은 사용자에게 보이는 이름으로 쓰고, Description에 구현 경로를 기록한다.

| Figma component / 화면 | 주요 React 파일 | 위젯 스타일 |
|---|---|---|
| Today Focus | `components/widgets/TodayFocusWidget.tsx` | `styles/widgets/today-focus.css` |
| Alert Center | `components/widgets/AlertCenterWidget.tsx` | `styles/widgets/alert-center.css` |
| Calendar | `components/widgets/CalendarWidget.tsx` | `styles/widgets/calendar.css` |
| Career | `components/widgets/CareerWidget.tsx` | `styles/widgets/career.css` |
| Study | `components/widgets/StudyWidget.tsx` | `styles/widgets/study.css` |
| Timer | `components/widgets/TimerWidget.tsx` | `styles/widgets/timer.css` |
| Memo | `components/widgets/MemoWidget.tsx` | `styles/widgets/memo.css` |
| Daily Journal | `components/widgets/DailyJournalWidget.tsx` | `styles/widgets/journal.css` |
| Habit Tracker | `components/widgets/HabitTrackerWidget.tsx` | `styles/widgets/habit-tracker.css` |
| Money | `components/widgets/MoneyWidget.tsx` | `styles/widgets/money.css` |
| Mood | `components/widgets/MoodWidget.tsx` | `styles/widgets/mood.css` |
| Diary canvas | `components/widgets/DiaryWorkspace.tsx` | `styles/widgets/diary-workspace.css` |

위 경로는 `src/` 아래 기준이다. 새 위젯을 설계할 때 registry, renderer, 기본 배치까지 함께 확인한다. Health 위젯은 현재 활성 목록에 없으므로 새 Figma 컴포넌트로 추가하지 않는다. 예전 저장 데이터 호환용 별칭 등 런타임 동작은 `widgets.ts`와 `WidgetRenderer.tsx`에서 따로 확인한다.

## 3. Figma 파일 구성

다음 페이지를 만들면 Foundations부터 실제 제품 상태와 handoff까지 한 파일에서 검토할 수 있다.

| 페이지 | 구성 |
|---|---|
| `00 Cover & Scope` | 날짜, 브랜치/커밋, 작성자, 구현/제안 구분, 검토 상태 |
| `01 Foundations` | spacing, typography, radius, color, material/effects와 코드 변수 설명 |
| `02 App Shells` | Wide Dashboard, Desktop Widget (Tauri/WinUI), Mobile portrait, Mobile landscape |
| `03 Shared Components` | Widget Frame, controls, badges, empty/loading/error states |
| `04 Widget Library` | 위젯별 기본/편집/빈 상태와 데스크톱·모바일 표현 |
| `05 Themes` | 같은 Frame과 콘텐츠를 7개 테마로 나란히 비교 |
| `06 Diary Canvas` | 캔버스, 노트/이미지 블록, 선택/이동/삭제/오버플로 상태 |
| `07 Responsive & QA` | 좁은 창, 긴 제목, 내부 스크롤, hover/focus/touch 검증 |
| `08 Handoff` | 확정된 화면, 코드 경로, 상호작용, 미결 사항 |

**기준 Frame**: `Web Dashboard / 1440 × 900`은 넓은 웹 비교용, `Desktop Widget / 720 × 540`은 Tauri와 WinUI의 기본 창 크기, `Mobile / 390 × 844`는 모바일 비교용이다. Desktop Widget의 720×540은 `layout-modes.css`, Tauri 창 설정, WinUI 시작 창의 공통 기준이다. 네이티브 창은 사용자가 이후 크기를 조절할 수 있으므로 `Desktop Widget / Compact`에 더 작은 창도 추가해 넘침과 스크롤을 검사한다.

레이어명은 읽기 쉬운 제품 용어를 사용한다. 컴포넌트 Description에 React 파일 및 CSS 파일 경로를 넣는다. 전체 CSS class 이름을 레이어 이름으로 복사하지 않는다.

## 4. Figma에서 먼저 만들 순서와 이름 규칙

화면을 바로 그리기 전에 Figma 파일의 Foundations와 재사용 요소를 먼저 준비한다. 아래 순서는 **Figma 제작 절차 제안**이며, 실제 앱 코드를 Figma가 자동 생성한다는 의미는 아니다.

1. **Pages와 기준 Frame**: 페이지를 위 표처럼 만들고 `App / Desktop Widget / 720x540 / Glass Dark` 같은 검토용 screen frame을 만든다.
2. **Color Variables**: `Theme` collection을 만들고 `Pastel`, `Glass Light`, `Glass Dark`, `Aurora`, `Mac Core`, `Pixel Desk`, `Pink Diary`를 modes로 추가한다. Variable 이름은 색 이름이 아니라 의미 역할로 고정한다.
3. **Spacing/Size Variables**: `Spacing`, `Size`, `Radius` collections를 만들고 CSS token을 Variable description에 연결한다. Viewport 전용 값은 Desktop/Mobile로 구분한다.
4. **Text Styles와 Effect Styles**: 타이포그래피는 Text Styles, blur/shadow 등 효과는 Effect Styles로 만든다. 테마별 surface 효과는 mode 또는 semantic effect variable로 정리한다.
5. **Base Components**: 버튼, 입력, icon slot, badge, empty state 등 반복 단위를 component로 만든다.
6. **Widget Components**: 공통 `Widget / Frame`을 만든 다음 실제 위젯 body를 slot으로 연결한다. state와 responsive 차이는 variants로 분리한다.
7. **Screens**: 준비된 components, variables, styles를 사용해 테마와 화면 크기별 화면을 조립한다.

### 이름 규칙

Figma 이름은 slash(`/`)를 사용해 Assets 패널에서 계층화한다. Figma 이름은 간결한 역할명으로, Description은 실제 코드 연결 정보로 쓴다.

| Figma 자산 | 권장 이름 | Description에 기록 |
|---|---|---|
| Color variable | `theme/surface/widget`, `theme/text/primary`, `theme/border/default`, `theme/accent/primary`, `theme/effect/glass` | Theme CSS 파일 및 실제 사용 token/selector |
| Spacing variable | `space/widget/outer-gap`, `space/widget/frame-inset`, `space/widget/header-gap` | `--gd-*` CSS variable, Desktop/Mobile 구분 |
| Radius variable | `radius/app`, `radius/widget`, `radius/card`, `radius/control` | `--gd-radius-*`, Pixel Desk의 0px 예외 |
| Text style | `type/widget/title`, `type/widget/subtitle`, `type/section/title`, `type/body/default` | 크기, 굵기, 행간 및 대응 CSS token |
| Effect style | `effect/glass/light`, `effect/glass/dark`, `effect/shadow/widget` | blur/opacity/shadow와 theme CSS source |
| Component | `Widget/Frame`, `Widget/Calendar`, `Widget/Money`, `Control/Icon Button`, `Navigation/Workspace Item` | TSX 경로와 CSS 경로 |
| Screen frame | `App/Desktop Widget/720x540/Glass Dark`, `App/Mobile/390x844/Pink Diary` | 코드 구현/제안 구분, 상태, 테스트 조건 |

색상은 Figma에서 `theme/...` semantic variable로 조정하고 Theme Collection의 mode를 바꿔 비교하는 방식을 권장한다. 예를 들어 `theme/surface/widget`은 모든 테마 mode에서 같은 역할을 가지며 실제 색 값만 mode별로 다르게 둔다. 한 테마만의 실제 예외는 semantic variable의 해당 mode 값으로 둔다. 임시 시안색은 `proposal/` 접두어를 붙여 코드에 이미 있는 값처럼 혼동하지 않게 한다.

CSS 색의 실제 소유 파일은 `src/styles/themes/[theme].css`, `src/styles/themes/*-surfaces.css` 및 연결된 테마 override다. `theme/surface/widget`은 **Figma 변수 명명 규칙**이고 CSS에 같은 이름의 custom property가 이미 있다는 뜻은 아니다. Description에서 실제 `--gd-*` token 또는 selector를 찾아 연결한다.

## 5. 공통 Widget Frame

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

## 6. Figma Variables와 현재 토큰

코드 custom property를 Variable Description에 그대로 적는다. 아래 값은 2026-12-03 현재 CSS에서 확인한 값이다. `clamp()` 값은 기준 Frame 폭에서 실제 계산값을 확인해 기록하고, min/max/range도 Description에 남긴다.

| Collection | Figma Variable 예시 | 코드 원본 | 현재 의미/값 |
|---|---|---|---|
| `Spacing / Desktop` | `widget/outer-gap` | `--gd-widget-outer-gap` | grid 위젯 간격 `12px` |
| `Spacing / Desktop` | `widget/frame-inset-x` | `--gd-widget-desktop-pad-x` | `clamp(12px, 0.85vw, 16px)` |
| `Spacing / Desktop` | `widget/header-pad-y` | `--gd-widget-desktop-header-top`, `--gd-widget-desktop-header-bottom` | 각각 `clamp(8px, 0.55vw, 12px)` |
| `Spacing / Desktop` | `widget/content-start` | `--gd-widget-desktop-content-top` | `--gd-ratio-1` (`4px`) |
| `Spacing / Shared` | `widget/header-gap` | `--gd-widget-header-gap` | `--gd-ratio-2` (`8px`) |
| `Spacing / Shared` | `widget/copy-gap` | `--gd-widget-copy-gap` | `--gd-ratio-1` (`4px`) |
| `Typography / Desktop` | `widget/title` | `--gd-widget-title-size` | `clamp(14px, 0.88vw, 16px)`, weight `700`, line-height `1.25` |
| `Typography / Desktop` | `widget/subtitle` | `--gd-widget-subtitle-size` | `clamp(12px, 0.68vw, 13px)`, weight `550`, line-height `1.35` |
| `Typography / Body` | `widget/section-title` | `--gd-section-title-size` | `13px`, weight `700`, line-height `1.3` |
| `Size / Desktop` | `widget/icon-slot` | `--gd-widget-header-icon-size` | `clamp(24px, 1.4vw, 28px)` |
| `Spacing / Mobile` | `widget/gap` | `--gd-mobile-widget-gap` | `8px` |
| `Spacing / Mobile` | `widget/inset` | `--gd-mobile-widget-inset` | `clamp(12px, 3vw, 16px)` |
| `Spacing / Mobile` | `page/gutter` | `--gd-mobile-page-gutter` | `clamp(12px, 4.25vw, 16px)` |
| `Typography / Mobile` | `widget/title` | `--gd-mobile-widget-title-size` | `clamp(14px, 3.7vw, 16px)` |
| `Typography / Mobile` | `widget/subtitle` | `--gd-mobile-widget-subtitle-size` | `clamp(11px, 3vw, 12px)` |
| `Size / Mobile` | `widget/icon-slot` | `--gd-mobile-widget-icon-size` | `clamp(22px, 6vw, 26px)` |
| `Size / Mobile` | `widget/action-target` | `--gd-mobile-action-size` | `clamp(44px, 11vw, 48px)` |
| `Radius / Shared` | `app`, `widget`, `card`, `control` | `--gd-radius-app`, `--gd-radius-widget`, `--gd-radius-card`, `--gd-radius-control` | default `20 / 16 / 10 / 8px` |

Spacing primitive는 `--gd-space-*` 및 `--gd-ratio-*`이고, 모바일은 별도 `--gd-mobile-space-*` 축을 쓴다. 공통 데스크톱 값은 `src/styles/layout-tokens.css`에서 시작해 `widget-system.css`가 일반 데스크톱 frame에 적용한다. 모바일 공통값은 같은 token 파일의 `--gd-mobile-*` 정의와 `mobile-shared-layout.css`에서 확인한다. 실제 grid gap은 `DashboardGrid.tsx`의 `GRID_SETTINGS.gap`도 함께 확인한다. CSS 토큰만 바꾸면 React Grid Layout의 숫자 간격이 자동으로 바뀐다고 가정하지 않는다.

### Variable modes 구성

**Figma 제안**: Collection을 `Theme`, `Viewport`로 나눈다. Theme mode는 색·표면·재질·effect, 필요한 테마 radius만 변경하고 Viewport mode는 실제 코드의 모바일/데스크톱 규격을 반영한다. 현재 코드에 존재하지 않는 Figma 변수를 만들 경우 Description에 `Figma-only proposal`이라고 명시한다.

공통 spacing/typography를 테마마다 복사하지 않는다. 단, 실제 theme CSS가 특정 화면/위젯의 geometry를 override할 수 있으므로 “모든 테마는 색만 다르다”고 단정하지 않는다. 시안에서 공통값과 검증된 예외값을 분리해 기록하고, 예외가 발견되면 소유 CSS selector와 함께 handoff한다.

## 7. Theme modes

테마 ID와 Settings 표시는 `src/constants/themes.ts`, 실제 표면과 스타일은 `src/styles/themes/` 및 `*-surfaces.css`에 있다. Figma Theme mode 이름은 다음과 같이 코드 ID에 연결한다.

| Figma mode | 코드 ID | Figma 표현과 확인점 |
|---|---|---|
| Pastel | `pastel` | 밝은 파스텔 표면과 충분한 본문 대비 |
| Glass Light | `glass-light` | 밝은 유리 표면, 배경이 비치는지와 blur 확인 |
| Glass Dark | `glass-dark` | 어두운 유리 표면, 글자/스크롤바 대비 확인 |
| Aurora | `aurora` | 몽환적인 gradient 배경과 읽기 쉬운 유리 표면 |
| Mac Core | `mac-core` | macOS 계열의 창 제어 표현과 둥근 표면 |
| Pixel Desk | `pixel-desk` | 픽셀 팔레트와 각진 창; 공통 radius token은 `0px` |
| Pink Diary | `retro` | 핑크 stationery/emoji 표현; radius는 `--retro-radius: 18px` 계열로 둥근 형태 |

Pixel Desk만 radius 0인 테마 예외다. Pink Diary는 레트로라는 ID를 쓰지만 각진 Pixel 모드가 아니므로 사각형으로 그리지 않는다. 일반 radius 기본 사다리는 app/widget/card/control `20/16/10/8px`이며, 실제 테마 override가 있는 요소는 CSS를 확인한다.

Glass/Aurora 시안은 불투명 단색 박스를 올리는 방식으로 표현하지 않는다. 뒤 배경 이미지/gradient, glass surface의 투명도, blur/effect, 글자 대비를 한 화면에서 함께 확인한다. 다만 Figma blur가 Tauri/WebView에서 똑같이 재현된다는 뜻은 아니다. 구현 검증 항목으로 남긴다.

테마 CSS 파일은 항상 색만 담당한다고 전제하지 않는다. 일부 파일에는 별도 표면/geometry 보정이 남아 있다. 공통 geometry는 토큰을 우선하고, 발견된 override는 현재 코드와 비교한 뒤 디자인 설명에 기재한다.

## 8. Widget library와 상태

각 위젯은 공통 frame 위에 콘텐츠를 얹는다. Figma variant는 적어도 실제 구현에 있는 기본 상태와 대표적인 상호작용을 구분한다. 모든 위젯이 아래 상태를 전부 가진다고 가정하지 말고 해당 TSX에서 지원 여부를 확인한다.

| 상태 | Figma에서 확인할 내용 |
|---|---|
| Default | 실제 데이터가 있을 때 밀도와 콘텐츠 hierarchy |
| Empty | 비어 있는 안내가 과하게 높이를 차지하거나 프레임을 밀지 않는지 |
| Hover / Focus | 작은 툴팁, hover 색, 키보드 포커스가 콘텐츠를 가리지 않는지 |
| Editing | 저장/취소, 편집 도구와 본문이 겹치지 않는지 |
| Overflow | 위젯 내부 스크롤과 전체 앱 스크롤의 경계 |
| Compact / Floating | 지원되는 위젯의 작은 배치, detached window, 고정 상태 |
| Disabled / Loading / Error | 실제 데이터 연결/네트워크 상태가 지원되는 경우만 |

Figma 각 위젯 페이지에서 같은 Theme, Viewport, 콘텐츠 샘플을 재사용해 비교한다. Calendar의 Day/Week/Month 및 빈 all-day 영역, Career 상태 selector/URL 액션, Memo 편집, Diary 날짜/이미지 블록처럼 기능상 중요한 상태는 별도 component variant로 정리한다. 색상 칩이나 사용자 선택 색은 theme color와 다른 semantic role로 표시한다.

## 9. Diary canvas는 별도 설계

현재 Diary workspace는 일반 DashboardGrid의 위젯 카드 목록이 아니라 `DiaryWorkspace.tsx`의 전용 캔버스다. 따라서 `Widget / Frame`에 억지로 끼워 넣지 말고 별도 Page 또는 section으로 만든다.

**Figma 제안 구성**: `Diary Canvas` root → 상단 날짜/도구 영역 → 작업 캔버스 → 이동 가능한 콘텐츠 블록(텍스트, 이미지, 스티커 등 실제 구현 항목) → 선택/편집 도구. 자유 배치와 모바일 흐름을 각각 표현한다. 코드의 저장 형식과 실제 지원 블록은 `DiaryWorkspace.tsx`, `DiaryImageEditor.tsx`, `src/styles/widgets/diary-workspace.css`를 확인해 일치시킨다. 드래그 가능한 것처럼 보이게 그렸다면 실제 구현 여부도 handoff에서 명시한다.

## 10. Auto Layout과 반응형 설계

- Wide/Laptop은 `DashboardGrid.tsx`와 `gridDefaults.ts`의 12-column 기반 배치를 확인한다. 좌표/높이는 저장된 사용자 배치가 기본값보다 우선할 수 있다.
- Desktop/Laptop에서는 위젯을 같은 크기로 강제하지 않는다. 공통 frame 규격은 통일하되, 그리드 셀의 폭·높이와 콘텐츠 배치는 사용자 목적과 위젯 성격에 따라 달라진다.
- 모바일은 `MobileLayout` 안에서 세로 흐름을 우선한다. 데스크톱 spacing을 그대로 복사하지 않고 `--gd-mobile-*` 변수를 사용한다.
- 최소폭에서 title/actions가 충돌할 때의 줄바꿈, 줄임표, action 우선순위를 Figma에서 검토한다. 코드는 `GlassCard.tsx` 및 각 위젯의 실제 DOM/CSS와 대조한다.
- 넘치는 목록/달력/편집기만 해당 내부 영역에서 스크롤하도록 설계한다. 빈 콘텐츠 때문에 긴 빈 공간을 만들지 않는다.
- 터치 화면은 action target의 실제 모바일 토큰을 사용한다. hover 전용 정보는 모바일에서 접근 가능한 대체 행동이 있는지 확인한다.
- Figma Auto Layout은 유연한 제약을 보여주는 도구다. React Grid Layout의 저장 좌표와 CSS clamp를 자동 생성하지 않으므로, 최종 구현값은 handoff에 별도로 기록한다.

## 11. 화면에서 코드로 넘기기

아래 내용을 Figma 프레임 Description 또는 handoff 티켓에 복사해 작성한다.

```text
Feature / 위젯:
Figma page + frame:
Implementation status: 현재 구현 / 제안 / 변경 요청
Git branch + commit:
Theme mode + viewport:
Component state:
Shared frame: Widget / Frame 또는 전용 shell 이름
Content / interactions:
Keyboard / touch behavior:
Scroll owner: page / widget body / none
Code: src/...tsx · src/styles/...css
Tokens: --gd-... (해당할 때만)
Exceptions and rationale:
Open decisions:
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

## 12. 검수 체크리스트

- [ ] Web Dashboard, Desktop Widget (Tauri/WinUI), 모바일 세로/가로를 각각 올바른 셸에 연결했다.
- [ ] Diary 캔버스를 일반 widget grid로 잘못 표현하지 않았다.
- [ ] 공통 Widget Frame과 선택적 icon/subtitle/actions를 실제 `GlassCard` 구조와 맞췄다.
- [ ] 공통 간격/제목/아이콘은 CSS token을 연결하고, 임의의 가짜 token을 만들지 않았다.
- [ ] Desktop과 Mobile은 각각의 코드 토큰을 사용하며, 공통 역할과 화면별 크기를 혼동하지 않았다.
- [ ] Pixel Desk는 각지고, Pink Diary는 둥근 테마로 구분했다.
- [ ] Glass 계열은 배경과 반투명 표면/blur를 함께 검토하고 텍스트 대비를 확인했다.
- [ ] 테마 간 차이를 “색만 다름”으로 단정하지 않고 CSS의 실제 override를 확인했다.
- [ ] 모든 위젯의 콘텐츠 비율을 강제로 같게 만들지 않고, 공통 frame과 개별 body 규칙을 구분했다.
- [ ] 편집/빈 상태/hover/focus/overflow 등 Figma 상태가 실제 코드 지원 범위와 일치한다.
- [ ] Figma 제안과 현재 구현이 구분되어 있고, 코드 경로/미결 사항이 handoff에 기록됐다.

## 관련 문서

- [UI Architecture and Figma Guide](UI_ARCHITECTURE_AND_FIGMA_GUIDE.md): 파일 연결과 위젯별 구조
- [CSS Structure](CSS_STRUCTURE.md): 스타일 파일 책임과 적용 순서
- [Mobile UI File Map](mobile-ui-map.md): 모바일 컴포넌트/스타일 경로
