# Glassday WinUI shell

This Windows App SDK shell hosts the existing Glassday React/Vite dashboard in WebView2.

The native window opens at **720 × 540 px**, matching the Tauri startup window
and Laptop reference frame in `src/styles/layout-modes.css`. The window remains
resizable after launch. Keep the two dimensions synchronized in
`MainWindow.xaml.cs`, `src-tauri/tauri.conf.json`, and `layout-modes.css`.

## Run

Start Vite from the repository root:

```powershell
npm.cmd run dev -- --host localhost
```

In another PowerShell window:

```powershell
$env:DOTNET_CLI_HOME = "$env:TEMP\glassday-dotnet"
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = '1'
dotnet run --project native-shell\Glassday.WinUI\Glassday.WinUI.csproj
```

The default URL is `http://localhost:5173`. Set `GLASSDAY_DEV_URL` to use another Vite port.

The Tauri shell remains available as a fallback while this native path is verified.
