using System;
using Microsoft.UI.Xaml;
using Windows.Graphics;

// To learn more about WinUI, the WinUI project structure,
// and more about our project templates, see: http://aka.ms/winui-project-info.

namespace Glassday_WinUI;

/// <summary>
/// The application window. This hosts a Frame that displays pages. Add your
/// UI and logic to MainPage.xaml / MainPage.xaml.cs instead of here so you
/// can use Page features such as navigation events and the Loaded lifecycle.
/// </summary>
public sealed partial class MainWindow : Window
{
    public MainWindow()
    {
        InitializeComponent();

        // KO: 이 클래스는 OS 창과 backdrop만 담당한다. 화면 자체는 MainPage의 WebView2가 담당한다.
        // EN: This class owns the native window/backdrop; MainPage owns the dashboard content.

        ExtendsContentIntoTitleBar = true;
        SetTitleBar(AppTitleBar);

        AppWindow.SetIcon("Assets/AppIcon.ico");

        /*
         * KO: WinUI 노트북 위젯용 시작 프레임을 720×540px로 연다.
         *     Tauri 시작 창과 CSS Laptop 프레임도 같은 기준을 사용한다.
         *     여기서는 시작 크기만 지정하며, 사용자는 창을 다시 조절할 수 있다.
         * EN: Start the WinUI laptop widget window at 720×540 px, matching
         *     the Tauri window and CSS Laptop reference. This only sets the
         *     initial size; the user can still resize the window.
         *
         * 수정할 곳: 이 두 값과 src-tauri/tauri.conf.json의 width/height,
         * src/styles/layout-modes.css의 --gd-laptop-frame-width/height를
         * 함께 바꿔야 각 데스크톱 셸의 Figma 기준과 시작 크기가 일치한다.
         */
        const int laptopWindowWidthPx = 720;
        const int laptopWindowHeightPx = 540;
        AppWindow.Resize(new SizeInt32(laptopWindowWidthPx, laptopWindowHeightPx));

        // Navigate the root frame to the main page on startup.
        RootFrame.Navigate(typeof(MainPage));
    }
}
