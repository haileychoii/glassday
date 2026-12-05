# Glassday Figma Styles Importer

이 로컬 도구는 프로젝트의 Figma 가이드와 CSS 색상 레퍼런스를 읽어 현재 Figma Design 파일의 Local Styles를 만든다. 마켓플레이스에서 설치하거나 Figma 계정을 연결하지 않는다. Figma 데스크톱에서 개발용 manifest를 한 번 불러와 실행한다.

## 가져오는 항목

- **Color Styles**: CSS 색상 레퍼런스 전체. 동일한 실제 Fill(색상과 투명도, gradient stop/위치/각도)은 한 스타일로 합친다. 여러 테마에서 공유되는 값은 base/로 정리하고, 스타일 설명에 모든 CSS 참조를 보존한다.
- **Effect Styles**: 가이드의 테마/참고 효과. Drop Shadow, Inner Shadow, Background Blur의 값이 완전히 같은 조합은 하나만 만든다.
- **Text Styles**: 가이드에 기록된 Compact/Wide 공통 타이포그래피. 공통 기본 이름은 base/를 붙이고 동일한 폰트/굵기/크기/행간 조합은 하나만 만든다.
- **Layout Grid Styles**: 고정값이 정의된 Compact/Wide 그리드만 생성한다. 모바일은 열 수와 gutter가 코드에 고정되어 있지 않아 임의의 값을 만들지 않는다.

Layout Collection의 Number Variables는 위젯 간격, padding, radius 등 숫자 토큰을 위한 기존 컬렉션이다. 이 도구는 Variables를 만들거나 변경하지 않는다. Figma에서는 이를 Styles와 별도로 관리한다.

## PowerShell에서 데이터 만들기

프로젝트 루트에서 아래 명령을 실행한다. 첫 명령은 코드 출처표를 최신화하고, 둘째 명령은 Figma가 읽을 JSON을 만든다.

    Set-Location C:\Users\jenny\projects\glassday
    npm.cmd run figma:colors
    npm.cmd run figma:styles:prepare

출력은 tools/figma-style-importer/styles.json이다. 스타일 개수와 제외 항목은 명령 출력과 JSON의 skipped를 확인한다.

## Figma 파일에 적용하기

1. Figma 데스크톱 앱에서 스타일을 넣을 Design 파일을 연다.
2. 캔버스를 우클릭하고 **Plugins → Development → Import plugin from manifest**를 선택한다.
3. 프로젝트의 tools/figma-style-importer/manifest.json을 지정한다.
4. **Plugins → Development → Glassday Figma Styles Importer**를 실행한다.
5. 도구 창에서 생성된 tools/figma-style-importer/styles.json을 선택하고 **스타일 가져오기**를 누른다.
6. 완료 숫자와 오류를 확인한 뒤 오른쪽 Design 패널의 Local styles에서 Color, Effect, Text, Layout grid를 확인한다.

같은 이름이 이미 있는 로컬 스타일은 덮어쓰지 않는다. 기존 정의를 수정해야 한다면 Figma에서 기존 스타일을 정리한 뒤 다시 실행한다. 실행 직후 결과를 취소하려면 Figma Undo를 사용할 수 있다.

## 제외되는 항목

- CSS 다중 레이어 또는 Radial gradient: 한 Fill로 단순화하지 않고 제외한다. skipped에 전체 원본 입력을 남긴다.
- Figma에 고정 행/열 값이 없는 Mobile Layout Grid: 프레임의 실제 설계값을 정한 뒤 Figma에서 별도 만든다.
- Color Reference의 Alias 설명 행: 새 스타일이 아니라 이미 있는 canonical 스타일을 가리키므로 복제하지 않는다.

## 코드 연결

- scripts/generate-figma-color-reference.mjs: base.css, 테마/위젯 CSS를 읽어 색상 레퍼런스를 생성
- docs/FIGMA_COLOR_REFERENCE.md: Color Style 이름, HEX/opacity, gradient 및 CSS 출처의 단일 기준
- docs/FIGMA_GUIDE.md: Text, Effect, Layout Grid, Number Variables 입력 기준
- scripts/build-figma-style-importer.mjs: 위 문서의 표를 중복 제거된 스타일 JSON으로 변환
- manifest.json, code.js, ui.html: Figma 데스크톱에서 실행하는 로컬 importer
- styles.json: 위 명령이 매번 다시 만드는 입력 데이터
