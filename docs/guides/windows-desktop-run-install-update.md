# Windows 데스크톱 실행·설치·업데이트 안내

이 문서는 `laptop-ui` 브랜치의 Glassday를 Windows에서 PowerShell로 실행하고, 설치형 앱을 업데이트하는 방법을 정리합니다.

## 먼저 알아둘 점

- **Tauri**: 개발 창으로 확인할 수 있고, Windows NSIS 설치 파일도 만들 수 있습니다. 현재 설치형 앱으로 계속 사용하고 업데이트하려면 이 경로를 권장합니다.
- **WinUI**: 현재 프로젝트는 Vite 개발 서버를 WebView2로 보여주는 개발용 셸입니다. `720 × 540` 창으로 실행할 수 있지만 독립 설치 파일(MSIX/Setup)과 앱 내 업데이트는 아직 지원하지 않습니다. 설치형 앱이 필요하면 현재 구성에서는 Tauri NSIS를 사용하세요.
- **웹 미리보기**: 이 문서에서는 로컬 브라우저 미리보기만 설명합니다. Vercel 배포 안내는 포함하지 않습니다.
- 아래 명령은 저장소 폴더 `C:\Users\jenny\projects\glassday`에서 실행하는 예시입니다.

## 처음 한 번 준비

PowerShell을 열고 저장소로 이동합니다.

```powershell
Set-Location "$HOME\projects\glassday"
git switch laptop-ui
```

의존성을 처음 설치하거나 `package-lock.json`이 바뀐 경우에만 실행합니다.

```powershell
npm.cmd ci
```

`npm ci`는 `package-lock.json`에 맞춰 `node_modules`를 다시 설치합니다. 소스 코드나 사용자 데이터는 삭제하지 않습니다.

## 로컬 웹 창에서 보기

PowerShell 창 하나에서:

```powershell
Set-Location "$HOME\projects\glassday"
npm.cmd run dev -- --host localhost
```

브라우저에서 `http://localhost:5173`을 엽니다. 개발 서버를 켜 둔 동안 코드 변경 사항이 반영됩니다. 종료할 때는 해당 PowerShell 창에서 `Ctrl+C`를 누릅니다.

## Tauri 개발 창에서 보기

저장소 루트에서 아래 명령 하나를 실행합니다. Tauri가 설정된 Vite 서버도 함께 시작합니다. 기본 창은 `src-tauri/tauri.conf.json`의 `width: 720`, `height: 540`으로 열리고, 최소 크기보다 크게 조절할 수 있습니다.

```powershell
Set-Location "$HOME\projects\glassday"
npm.cmd run tauri -- dev
```

최초 실행 또는 Rust 코드 변경 시에는 컴파일 때문에 시간이 걸릴 수 있습니다. 개발 중 프런트엔드 수정은 Vite가 반영합니다. 종료할 때는 앱 창을 `Alt+F4`로 닫고, 실행을 시작한 PowerShell 창에서 `Ctrl+C`를 누릅니다.

## WinUI 개발 창에서 보기

WinUI는 Vite 서버와 WinUI 앱을 각각 실행해야 합니다.

**PowerShell 창 1: Vite 서버**

```powershell
Set-Location "$HOME\projects\glassday"
npm.cmd run dev -- --host localhost
```

이 창은 켜 둡니다.

**PowerShell 창 2: WinUI 앱**

```powershell
Set-Location "$HOME\projects\glassday"
$env:DOTNET_CLI_HOME = "$env:TEMP\glassday-dotnet"
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1'
dotnet run --project .\native-shell\Glassday.WinUI\Glassday.WinUI.csproj
```

WinUI 앱은 기본적으로 `http://localhost:5173`을 엽니다. 기본 창 크기는 `720 × 540`이며 창은 다시 조절할 수 있습니다. 종료할 때는 WinUI 창을 `Alt+F4`로 닫고, 두 PowerShell 창에서 각각 `Ctrl+C`를 누릅니다.

### WinUI를 다른 PC에 설치할 수 있나요?

현재는 **설치형 WinUI 앱을 만들 수 없습니다**. 이 프로젝트의 WinUI 셸은 로컬 Vite 개발 서버(`localhost:5173`)에 연결되고, 프로젝트 파일은 `WindowsPackageType=None`, MSIX tooling 비활성화 상태입니다. 따라서 `dotnet build`나 `dotnet publish`로 EXE가 생성되더라도 그것만 복사해서는 다른 PC에서 완제품처럼 실행할 수 없습니다.

지금 WinUI 화면을 사용하는 절차는 위의 개발 실행 단계입니다: 저장소와 Node/.NET 빌드 환경을 준비하고 Vite 서버를 켠 뒤 `dotnet run`을 실행합니다. 이는 앱 설치가 아니라 개발용 실행입니다. 실제 WinUI 설치 파일을 만들려면 다음 작업이 먼저 필요합니다.

1. React `dist` 파일을 WinUI publish 출력물에 포함하고 WebView2에서 로컬 앱 자산으로 열도록 연결합니다.
2. MSIX 또는 설치 프로그램 설정, 앱 identity, 아이콘, 서명 인증서를 구성합니다.
3. 배포용 패키지를 빌드하고 Windows에서 설치/업데이트를 검증합니다.

이 패키징이 구현되기 전에는 설치용 명령을 실행하지 마세요. 지금 바로 설치 가능한 빌드는 이 문서의 **Tauri 설치 파일 만들기** 절차입니다.

## Tauri 설치 파일 만들기

앱 창을 먼저 닫고 저장소 루트에서 실행합니다.

```powershell
Set-Location "$HOME\projects\glassday"
npm.cmd run tauri -- build --bundles nsis
```

완료되면 설치 파일은 보통 다음 폴더에 생성됩니다.

```text
src-tauri\target\release\bundle\nsis\
```

가장 최근 생성된 설치 파일 경로를 확인하려면:

```powershell
$installer = Get-ChildItem .\src-tauri\target\release\bundle\nsis\*.exe |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1
$installer.FullName
```

설치 프로그램을 실행합니다.

```powershell
Start-Process -FilePath $installer.FullName -Wait
```

이 설치 프로그램을 실행하면 시작 메뉴/바탕 화면 바로 가기에서 앱을 계속 열 수 있습니다. 현재 설정의 앱 식별자는 `com.glassday.app`이고, NSIS 기본 설치는 사용자 계정 기준입니다.

설치 파일 폴더를 파일 탐색기로 열려면:

```powershell
explorer .\src-tauri\target\release\bundle\nsis
```

여기서 `*-setup.exe`가 설치 파일입니다. 현재 프로젝트에 GitHub Releases용 설치 파일 배포 절차는 따로 확인되지 않았으므로, 다른 컴퓨터에 설치하려면 이 파일을 직접 복사해 전달하고 해당 PC에서 실행합니다.

## 설치된 Tauri 앱을 코드 변경 후 업데이트

일반적인 수동 업데이트 순서입니다. **기존 앱을 먼저 삭제할 필요는 없습니다.**

1. 실행 중인 Glassday를 완전히 닫습니다.
2. 현재 컴퓨터에서 고친 코드는 저장한 뒤 바로 빌드하면 됩니다. 다른 곳에서 커밋된 코드를 가져올 때만 저장소 루트에서 아래를 실행합니다.

   ```powershell
   git switch laptop-ui
   git pull --ff-only origin laptop-ui
   ```

   로컬에 미커밋 변경이 있다면 먼저 보존하고 정리한 뒤 pull 하세요. `pull`이 막히면 `reset`으로 밀어버리지 말고 변경 상태부터 확인합니다.

3. 위의 **Tauri 설치 파일 만들기** 명령으로 새 설치 파일을 빌드합니다.
4. 생성된 최신 `*-setup.exe`를 실행합니다. 기존 설치와 같은 사용자/설치 방식을 선택하고, 설치 프로그램이 기존 버전을 제거할지 묻는 경우 업데이트를 위해 제거를 선택하지 않습니다.
5. 설치가 끝나면 시작 메뉴나 기존 바로 가기에서 Glassday를 다시 엽니다.

새 배포를 구분하기 쉽게 `src-tauri/tauri.conf.json`의 `version`을 업데이트마다 올리는 것을 권장합니다. 현재 설정 값은 `0.1.21`입니다. 앱 내에서 업데이트를 자동 검색·설치하는 Tauri Updater는 아직 설정되어 있지 않으므로, 현재 업데이트 방식은 새 NSIS 설치 파일을 직접 실행하는 방식입니다.

## 앱 완전히 종료하기

**개발 창**

- Tauri/WinUI 앱 창에서 `Alt+F4`를 누릅니다.
- 개발 서버나 `dotnet run`을 실행한 PowerShell 창마다 `Ctrl+C`를 누릅니다.
- PowerShell 프롬프트가 돌아온 것을 확인합니다. 창을 닫기만 해서 서버가 백그라운드에 남지 않게 합니다.

**설치된 앱**

- Glassday 창에서 `Alt+F4`를 누릅니다.
- 계속 실행 중이면 `Ctrl+Shift+Esc`로 작업 관리자를 열어 **Glassday**를 선택하고 **작업 끝내기**를 누릅니다.
- 앱이 완전히 종료되면 시작 메뉴에서 다시 실행할 수 있습니다.

## 문제 해결

### `Missing script: "tauri"`

저장소 루트가 아닌 폴더에서 실행했거나 의존성이 설치되지 않은 경우일 수 있습니다.

```powershell
Set-Location "$HOME\projects\glassday"
npm.cmd ci
npm.cmd run tauri -- dev
```

### Tauri 창이 예전 화면을 보여요

현재 설치된 앱과 개발 창을 혼동하지 않도록 먼저 `npm.cmd run tauri -- dev`로 새 개발 창을 확인합니다. 설치형 앱은 새 NSIS 설치 파일을 만들고 기존 설치 위에 업데이트해야 새 빌드가 적용됩니다.

### WinUI 창이 열리지 않아요

Vite 서버가 먼저 켜져 있는지 확인하고, 주소가 `http://localhost:5173`인지 확인합니다. 개발 서버가 다른 포트를 사용하면 `GLASSDAY_DEV_URL`을 설정할 수 있습니다.

## 참고 링크

- [Tauri Windows Installer 공식 문서](https://v2.tauri.app/distribute/windows-installer/)
- [Tauri Updater 공식 문서](https://v2.tauri.app/plugin/updater/)
- 저장소 내 WinUI 실행 안내: [`native-shell/Glassday.WinUI/README.md`](../../native-shell/Glassday.WinUI/README.md)
- 저장소 내 빌드 검증 순서: [`docs/CODE_OWNERSHIP.md`](../CODE_OWNERSHIP.md)
