#include "platform.hpp"
#include <chrono>
#include <iostream>
#include <string_view>
#include <thread>
#ifdef _WIN32
#include <windows.h>
#include <dwmapi.h>

namespace {
int target_fixture() {
    WNDCLASSW cls{};
    cls.hInstance = GetModuleHandleW(nullptr);
    cls.lpszClassName = L"FrameShiftHudTrackingFixture";
    cls.lpfnWndProc = [](HWND window, UINT message, WPARAM wp, LPARAM lp) -> LRESULT {
        if (message == WM_DESTROY) PostQuitMessage(0);
        return DefWindowProcW(window, message, wp, lp);
    };
    cls.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
    RegisterClassW(&cls);
    const auto window = CreateWindowExW(WS_EX_NOACTIVATE, cls.lpszClassName,
        L"FrameShift HUD test target", WS_OVERLAPPEDWINDOW, 120, 100, 960, 540,
        nullptr, nullptr, cls.hInstance, nullptr);
    if (!window) return 5;
    ShowWindow(window, SW_SHOWNOACTIVATE);
    MSG message{};
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    return 0;
}
COLORREF pixel(int x, int y) {
    const auto dc = GetDC(nullptr);
    const auto value = GetPixel(dc, x, y);
    ReleaseDC(nullptr, dc);
    return value;
}
}
#endif

int main(int argc, char** argv) {
#ifdef _WIN32
    if (argc == 2 && std::string_view(argv[1]) == "--tracking-fixture") return target_fixture();
#else
    (void)argc;
    (void)argv;
#endif
    using namespace std::chrono_literals;
    auto& backend = platform();
    std::string error;
    if (!backend.initialize(error)) {
        std::cerr << error << '\n';
        return 1;
    }
    auto target = backend.demo(-1).bounds;
    const Card panel{.02, .22, .18, .12, .016, .001, .25, 0xffab56ff, 0xffe7caff,
        0x18130cc0, 0, "DEMO DATA", {"DirectComposition", "Transparent probe"}};
#ifdef _WIN32
    auto fixture_color = RGB(26, 94, 138);
    const auto brush = CreateSolidBrush(fixture_color);
    WNDCLASSW fixture{};
    fixture.hInstance = GetModuleHandleW(nullptr);
    fixture.lpszClassName = L"FrameShiftHudPixelFixture";
    fixture.lpfnWndProc = DefWindowProcW;
    fixture.hbrBackground = brush;
    RegisterClassW(&fixture);
    target = {target.x + 50, target.y + 50, 640, 360};
    const auto hwnd = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
        fixture.lpszClassName, L"FrameShift HUD synthetic background", WS_POPUP,
        target.x, target.y, target.width, target.height, nullptr, nullptr, fixture.hInstance, nullptr);
    if (!hwnd) return 3;
    const auto foreground = GetForegroundWindow();
    ShowWindow(hwnd, SW_SHOWNOACTIVATE);
    UpdateWindow(hwnd);
    DwmFlush();
    const int x = target.x + 94;
    const int y = target.y + 97;
    auto baseline = pixel(x, y);
    const auto deadline = std::chrono::steady_clock::now() + 1s;
    while (baseline != fixture_color && std::chrono::steady_clock::now() < deadline) {
        DwmFlush();
        std::this_thread::sleep_for(16ms);
        baseline = pixel(x, y);
    }
#endif
    if (!backend.draw(target, {panel})) return 2;
    std::this_thread::sleep_for(250ms);
#ifdef _WIN32
    DwmFlush();
    const auto inside = pixel(x, y);
    const auto outside = pixel(target.x + 350, y);
    const bool click_through = WindowFromPoint({x, y}) == hwnd;
    const bool focus_unchanged = foreground == GetForegroundWindow();
    const bool correct_alpha = baseline == fixture_color && inside != baseline && outside == baseline && inside != CLR_INVALID;
    std::cout << "Fixture pixel RGB (COLORREF) " << baseline << ", panel " << inside << ", transparent " << outside << '\n'
        << "Per-pixel transparency " << correct_alpha << ", hit test passed through " << click_through
        << ", foreground unchanged " << focus_unchanged << '\n';
    backend.hide();
    DestroyWindow(hwnd);
    UnregisterClassW(fixture.lpszClassName, fixture.hInstance);
    DeleteObject(brush);
    if (!correct_alpha || !click_through || !focus_unchanged) return 4;
#endif
    backend.hide();
    std::cout << backend.name() << " presented a premultiplied frame\n";
}
