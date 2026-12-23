#include "platform.hpp"
#include <windows.h>
#include <d2d1_1.h>
#include <d3d11.h>
#include <dcomp.h>
#include <dwrite.h>
#include <dxgi1_2.h>
#include <psapi.h>
#include <wrl/client.h>
#include <algorithm>
#include <chrono>
#include <cwchar>

namespace {
using Microsoft::WRL::ComPtr;
using Clock = std::chrono::steady_clock;

std::wstring utf16(const std::string& value) {
    if (value.empty()) return {};
    const int size = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(),
        static_cast<int>(value.size()), nullptr, 0);
    if (!size) return L"?";
    std::wstring result(size, L'\0');
    MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(),
        static_cast<int>(value.size()), result.data(), size);
    return result;
}
D2D1_COLOR_F color(std::uint32_t rgba, float factor = 1) {
    return D2D1::ColorF(rgba >> 8, (rgba & 255) * factor / 255.f);
}
LRESULT CALLBACK overlay_proc(HWND window, UINT message, WPARAM wp, LPARAM lp) {
    if (message == WM_NCHITTEST) return HTTRANSPARENT;
    if (message == WM_MOUSEACTIVATE) return MA_NOACTIVATEANDEAT;
    return DefWindowProcW(window, message, wp, lp);
}
BOOL CALLBACK find_game(HWND window, LPARAM output) {
    if (GetWindow(window, GW_OWNER) || !IsWindowVisible(window)) return TRUE;
    DWORD pid{};
    GetWindowThreadProcessId(window, &pid);
    HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (!process) return TRUE;
    wchar_t path[2048]{};
    DWORD size = ARRAYSIZE(path);
    const bool read = QueryFullProcessImageNameW(process, 0, path, &size);
    CloseHandle(process);
    if (!read) return TRUE;
    const auto slash = std::wcsrchr(path, L'\\');
    if (!slash || _wcsicmp(slash + 1, L"EliteDangerous64.exe") != 0) return TRUE;
    RECT bounds{};
    if (!GetClientRect(window, &bounds) || bounds.right < 100 || bounds.bottom < 100) {
        if (!IsIconic(window)) return TRUE;
    }
    auto& chosen = *reinterpret_cast<HWND*>(output);
    if (!chosen || GetAncestor(GetForegroundWindow(), GA_ROOT) == window) chosen = window;
    return TRUE;
}
BOOL CALLBACK collect_monitors(HMONITOR, HDC, LPRECT rect, LPARAM output) {
    reinterpret_cast<std::vector<RECT>*>(output)->push_back(*rect);
    return TRUE;
}
class WindowsBackend final : public Platform {
    HWND window_{}, target_{};
    Clock::time_point last_search_{};
    Bounds bounds_{};
    bool shown_{};
    bool registered_{}, mirror_registered_{}, mirror_pressed_{};
    unsigned mirror_binding_{};
    DWORD game_pid_{};
    std::uint64_t game_started_{};
    ComPtr<ID3D11Device> d3d_;
    ComPtr<IDXGIFactory2> dxgi_;
    ComPtr<IDXGISwapChain1> chain_;
    ComPtr<IDCompositionDevice> composition_;
    ComPtr<IDCompositionTarget> root_;
    ComPtr<IDCompositionVisual> visual_;
    ComPtr<ID2D1Factory1> factory_;
    ComPtr<ID2D1Device> d2d_;
    ComPtr<ID2D1DeviceContext> context_;
    ComPtr<ID2D1SolidColorBrush> brush_;
    ComPtr<IDWriteFactory> fonts_;

    bool resize(int width, int height) {
        context_->SetTarget(nullptr);
        if (chain_) {
            if (FAILED(chain_->ResizeBuffers(0, width, height, DXGI_FORMAT_UNKNOWN, 0))) return false;
        } else {
            DXGI_SWAP_CHAIN_DESC1 desc{};
            desc.Width = width;
            desc.Height = height;
            desc.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
            desc.SampleDesc.Count = 1;
            desc.BufferCount = 2;
            desc.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
            desc.Scaling = DXGI_SCALING_STRETCH;
            desc.SwapEffect = DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL;
            desc.AlphaMode = DXGI_ALPHA_MODE_PREMULTIPLIED;
            if (FAILED(dxgi_->CreateSwapChainForComposition(d3d_.Get(), &desc, nullptr, &chain_))
                || FAILED(visual_->SetContent(chain_.Get())) || FAILED(composition_->Commit())) return false;
        }
        ComPtr<IDXGISurface> surface;
        ComPtr<ID2D1Bitmap1> bitmap;
        const auto props = D2D1::BitmapProperties1(
            D2D1_BITMAP_OPTIONS_TARGET | D2D1_BITMAP_OPTIONS_CANNOT_DRAW,
            D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED), 96, 96);
        if (FAILED(chain_->GetBuffer(0, IID_PPV_ARGS(&surface)))
            || FAILED(context_->CreateBitmapFromDxgiSurface(surface.Get(), &props, &bitmap))) return false;
        context_->SetTarget(bitmap.Get());
        return true;
    }

    bool paint(const Card& card, const Bounds& size) {
        const float x = static_cast<float>(card.x * size.width), y = static_cast<float>(card.y * size.height);
        const float w = static_cast<float>(card.width * size.width), h = static_cast<float>(card.height * size.height);
        if (card.artwork) {
            const auto& art = *card.artwork;
            const auto pixels = D2D1::BitmapProperties1(D2D1_BITMAP_OPTIONS_NONE,
                D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED), 96, 96);
            ComPtr<ID2D1Bitmap1> bitmap;
            if (FAILED(context_->CreateBitmap(D2D1::SizeU(art.width, art.height), art.pixels.data(),
                art.width * 4, &pixels, &bitmap))) return false;
            const auto box = fit_art(art, x, y, w, h);
            const auto destination = D2D1::RectF(box.left, box.top, box.right, box.bottom);
            context_->DrawBitmap(bitmap.Get(), &destination, card.animation_opacity, D2D1_INTERPOLATION_MODE_LINEAR);
            return true;
        }
        const float cut = std::min({w / 8, h / 4, 9.f * size.height / 1080.f});
        const float line_width = static_cast<float>(card.border * size.height);
        const float font_size = static_cast<float>(card.font * size.height);
        ComPtr<ID2D1PathGeometry> geometry;
        ComPtr<ID2D1GeometrySink> sink;
        if (FAILED(factory_->CreatePathGeometry(&geometry)) || FAILED(geometry->Open(&sink))) return false;
        sink->BeginFigure(D2D1::Point2F(x + cut, y), D2D1_FIGURE_BEGIN_FILLED);
        const D2D1_POINT_2F points[]{{x + w - cut, y}, {x + w, y + cut}, {x + w, y + h - cut},
            {x + w - cut, y + h}, {x + cut, y + h}, {x, y + h - cut}, {x, y + cut}};
        sink->AddLines(points, ARRAYSIZE(points));
        sink->EndFigure(D2D1_FIGURE_END_CLOSED);
        if (FAILED(sink->Close())) return false;
        if (card.glow > 0) {
            brush_->SetColor(color(card.accent, static_cast<float>(card.glow * .24)));
            context_->DrawGeometry(geometry.Get(), brush_.Get(), line_width + 5.f * size.height / 1080.f);
        }
        brush_->SetColor(color(card.background));
        context_->FillGeometry(geometry.Get(), brush_.Get());
        brush_->SetColor(color(card.accent));
        context_->DrawGeometry(geometry.Get(), brush_.Get(), line_width);
        const float inset = std::min(w / 10, cut + 1);
        const float row = std::min(font_size * 1.3f, (h - 2 * inset) / (card.lines.size() + 1));
        if (row < 4) return true;
        for (std::size_t i = 0; i <= card.lines.size(); ++i) {
            ComPtr<IDWriteTextFormat> format;
            if (FAILED(fonts_->CreateTextFormat(L"Consolas", nullptr,
                i ? DWRITE_FONT_WEIGHT_NORMAL : DWRITE_FONT_WEIGHT_BOLD,
                DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, std::min(font_size, row),
                L"en-us", &format))) continue;
            format->SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP);
            const auto input = utf16(i ? card.lines[i - 1] : card.title);
            const float top = y + inset + row * static_cast<float>(i);
            brush_->SetColor(color(i ? card.text : card.accent));
            context_->DrawText(input.c_str(), static_cast<UINT32>(input.size()), format.Get(),
                D2D1::RectF(x + inset, top, x + w - inset, top + row), brush_.Get(),
                D2D1_DRAW_TEXT_OPTIONS_CLIP);
        }
        return true;
    }
public:
    ~WindowsBackend() override {
        if (mirror_registered_) UnregisterHotKey(window_, 2);
        if (registered_) UnregisterHotKey(window_, 1);
        if (window_) DestroyWindow(window_);
    }
    const char* name() const override { return "D3D11/DirectComposition"; }
    bool initialize(std::string& error) override {
        SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        WNDCLASSW cls{};
        cls.hInstance = GetModuleHandleW(nullptr);
        cls.lpszClassName = L"FrameShiftTacticalHud";
        cls.lpfnWndProc = overlay_proc;
        RegisterClassW(&cls);
        window_ = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE |
            WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_NOREDIRECTIONBITMAP, cls.lpszClassName,
            L"FrameShift Tactical HUD", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, cls.hInstance, nullptr);
        if (!window_ || !SetLayeredWindowAttributes(window_, 0, 255, LWA_ALPHA)) {
            error = "Win32 overlay window creation failed";
            return false;
        }
        ComPtr<IDXGIDevice> device;
        ComPtr<IDXGIAdapter> adapter;
        if (FAILED(D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr,
                D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION, &d3d_, nullptr, nullptr))
            || FAILED(d3d_.As(&device)) || FAILED(device->GetAdapter(&adapter))
            || FAILED(adapter->GetParent(IID_PPV_ARGS(&dxgi_)))
            || FAILED(DCompositionCreateDevice(device.Get(), IID_PPV_ARGS(&composition_)))
            || FAILED(composition_->CreateTargetForHwnd(window_, TRUE, &root_))
            || FAILED(composition_->CreateVisual(&visual_)) || FAILED(root_->SetRoot(visual_.Get()))
            || FAILED(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, IID_PPV_ARGS(&factory_)))
            || FAILED(factory_->CreateDevice(device.Get(), &d2d_))
            || FAILED(d2d_->CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE, &context_))
            || FAILED(context_->CreateSolidColorBrush(D2D1::ColorF(1, 1, 1), &brush_))
            || FAILED(DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory),
                reinterpret_cast<IUnknown**>(fonts_.GetAddressOf())))) {
            error = "Hardware D3D11 or DirectComposition initialization failed";
            return false;
        }
        context_->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        return true;
    }
    WindowState game() override {
        const auto now = Clock::now();
        if (now - last_search_ > std::chrono::milliseconds(450)) {
            target_ = nullptr;
            EnumWindows(find_game, reinterpret_cast<LPARAM>(&target_));
            last_search_ = now;
        }
        if (!target_ || !IsWindow(target_) || !IsWindowVisible(target_)) return {};
        DWORD pid{};
        GetWindowThreadProcessId(target_, &pid);
        if (game_pid_ != pid || !game_started_) {
            game_pid_ = pid;
            game_started_ = 0;
            if (const auto process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid)) {
                FILETIME created{}, exited{}, kernel{}, user{};
                if (GetProcessTimes(process, &created, &exited, &kernel, &user)) {
                    const std::uint64_t tick = (static_cast<std::uint64_t>(created.dwHighDateTime) << 32) | created.dwLowDateTime;
                    if (tick > 116444736000000000ULL) game_started_ = (tick - 116444736000000000ULL) / 10000;
                }
                CloseHandle(process);
            }
        }
        WindowState result{{}, true, GetAncestor(GetForegroundWindow(), GA_ROOT) == target_,
            IsIconic(target_) != 0, pid, game_started_, pid};
        RECT rect{};
        POINT origin{};
        if (result.minimized || !GetClientRect(target_, &rect) || !ClientToScreen(target_, &origin)) return result;
        result.bounds = {origin.x, origin.y, rect.right, rect.bottom};
        return result;
    }
    WindowState demo(int monitor) override {
        std::vector<RECT> monitors;
        EnumDisplayMonitors(nullptr, nullptr, collect_monitors, reinterpret_cast<LPARAM>(&monitors));
        RECT r{};
        if (monitor >= 0 && static_cast<size_t>(monitor) < monitors.size()) r = monitors[monitor];
        else SystemParametersInfoW(SPI_GETWORKAREA, 0, &r, 0);
        return {{r.left, r.top, r.right - r.left, r.bottom - r.top}, true, true, false, 0};
    }
    bool draw(const Bounds& bounds, const std::vector<Card>& cards) override {
        if (bounds.width <= 0 || bounds.height <= 0) return false;
        if ((bounds.width != bounds_.width || bounds.height != bounds_.height)
            && !resize(bounds.width, bounds.height)) return false;
        if (bounds != bounds_ || !shown_) {
            if (!SetWindowPos(window_, HWND_TOPMOST, bounds.x, bounds.y, bounds.width, bounds.height,
                SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW)) return false;
            bounds_ = bounds;
            shown_ = true;
        }
        context_->BeginDraw();
        context_->Clear(D2D1::ColorF(0, 0, 0, 0));
        bool painted = true;
        for (const auto& card : cards) painted = paint(card, bounds) && painted;
        const auto drawn = context_->EndDraw();
        return painted && SUCCEEDED(drawn) && SUCCEEDED(chain_->Present(1, 0));
    }
    void hide() override {
        if (shown_) ShowWindow(window_, SW_HIDE);
        shown_ = false;
    }
    bool hotkey(const std::string& binding) override {
        if (registered_) {
            UnregisterHotKey(window_, 1);
            registered_ = false;
        }
        if (binding.empty()) return true;
        const int function = std::stoi(binding.substr(12));
        registered_ = RegisterHotKey(window_, 1, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT,
            VK_F1 + function - 1) != 0;
        return registered_;
    }
    bool mirror_key_ready() const override { return !mirror_binding_ || mirror_registered_; }
    bool mirror_key(unsigned key) override {
        if (key != mirror_binding_) {
            if (mirror_registered_) UnregisterHotKey(window_, 2);
            mirror_binding_ = key;
            mirror_pressed_ = false;
            mirror_registered_ = key && RegisterHotKey(window_, 2,
                MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, VK_F1 + key - 1);
        }
        const bool pressed = mirror_pressed_;
        mirror_pressed_ = false;
        return pressed;
    }
    bool pump(bool& emergency) override {
        MSG msg;
        while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
            if (msg.message == WM_QUIT) return false;
            if (msg.message == WM_HOTKEY && msg.wParam == 1) emergency = true;
            if (msg.message == WM_HOTKEY && msg.wParam == 2) mirror_pressed_ = true;
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        return true;
    }
    unsigned long memory_mib() const override {
        PROCESS_MEMORY_COUNTERS counters{};
        return GetProcessMemoryInfo(GetCurrentProcess(), &counters, sizeof(counters))
            ? static_cast<unsigned long>(counters.WorkingSetSize / 1048576) : 0;
    }
};
}
Platform& platform() {
    static WindowsBackend backend;
    return backend;
}
