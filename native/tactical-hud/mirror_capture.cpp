#include "mirror_capture.hpp"
#include <d3d11.h>
#include <dxgi1_2.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
#include <chrono>
#include <atomic>

namespace spatial {
using namespace winrt;
using namespace winrt::Windows::Graphics;
using namespace winrt::Windows::Graphics::Capture;
namespace DirectX = winrt::Windows::Graphics::DirectX;
using namespace std::chrono_literals;
using Time = std::chrono::steady_clock;
constexpr auto format = DirectX::DirectXPixelFormat::B8G8R8A8UIntNormalized;
using Access = ::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess;

struct CaptureMirror::Session {
    HWND window{};
    vr::IVROverlay& overlay;
    vr::VROverlayHandle_t handle{};
    com_ptr<ID3D11Device> device;
    com_ptr<ID3D11DeviceContext> context;
    com_ptr<ID3D11Texture2D> texture;
    DirectX::Direct3D11::IDirect3DDevice graphics{nullptr};
    Direct3D11CaptureFramePool pool{nullptr};
    GraphicsCaptureItem item{nullptr};
    GraphicsCaptureSession capture{nullptr};
    SizeInt32 size{};
    Time::time_point next{}, started = Time::now();
    bool visible{};
    std::optional<MirrorPose> configured;
    std::shared_ptr<std::atomic_bool> closed = std::make_shared<std::atomic_bool>(false);

    explicit Session(vr::IVROverlay& output) : overlay(output) {}
    ~Session() {
        if (handle) {
            overlay.HideOverlay(handle);
            overlay.ClearOverlayTexture(handle);
            overlay.DestroyOverlay(handle);
        }
        try { if (capture) capture.Close(); } catch (const hresult_error&) {}
        try { if (pool) pool.Close(); } catch (const hresult_error&) {}
    }
    void start(HWND hwnd, vr::IVRSystem& system) {
        window = hwnd;
        if (!GraphicsCaptureSession::IsSupported()) throw hresult_error(E_NOTIMPL);
        auto factory = get_activation_factory<GraphicsCaptureItem, IGraphicsCaptureItemInterop>();
        check_hresult(factory->CreateForWindow(hwnd, guid_of<GraphicsCaptureItem>(), put_abi(item)));
        item.Closed([flag = closed](auto&&, auto&&) { flag->store(true); });
        int32_t adapterIndex = -1;
        system.GetDXGIOutputInfo(&adapterIndex);
        if (adapterIndex < 0) throw hresult_error(E_FAIL);
        com_ptr<IDXGIFactory1> dxgi;
        check_hresult(CreateDXGIFactory1(IID_PPV_ARGS(dxgi.put())));
        com_ptr<IDXGIAdapter1> adapter;
        check_hresult(dxgi->EnumAdapters1(adapterIndex, adapter.put()));
        check_hresult(D3D11CreateDevice(adapter.get(), D3D_DRIVER_TYPE_UNKNOWN, nullptr,
            D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION,
            device.put(), nullptr, context.put()));
        com_ptr<::IInspectable> inspectable;
        check_hresult(CreateDirect3D11DeviceFromDXGIDevice(device.as<IDXGIDevice>().get(), inspectable.put()));
        graphics = inspectable.as<DirectX::Direct3D11::IDirect3DDevice>();
        size = item.Size();
        pool = Direct3D11CaptureFramePool::CreateFreeThreaded(graphics, format, 2, size);
        capture = pool.CreateCaptureSession(item);
        if (capture.try_as<IGraphicsCaptureSession2>()) capture.IsCursorCaptureEnabled(false);
        capture.StartCapture();
    }
    bool configure(const Transform& world, const MirrorPose& placement) {
        if (configured == placement) return true;
        if (!handle) {
            if (overlay.CreateOverlay("com.frameshift.command.mirror", "FrameShift cockpit mirror", &handle)
                || overlay.SetOverlayInputMethod(handle, vr::VROverlayInputMethod_None)
                || overlay.SetOverlayFlag(handle, vr::VROverlayFlags_NoBackside, true)) return false;
        }
        vr::HmdMatrix34_t pose{};
        for (int i = 0; i < 3; ++i)
            for (int j = 0; j < 4; ++j) pose.m[i][j] = world.m[i][j];
        if (overlay.SetOverlayWidthInMeters(handle, placement.width)
            || overlay.SetOverlayAlpha(handle, placement.opacity)
            || overlay.SetOverlayTransformAbsolute(handle, vr::TrackingUniverseSeated, &pose)) return false;
        configured = placement;
        return true;
    }
    std::string_view tick(const Transform& world, const MirrorPose& placement) {
        const auto now = Time::now();
        if (closed->load() || FAILED(device->GetDeviceRemovedReason())) return "mirror-failed";
        if (!visible && now - started > 5s) return "mirror-stalled";
        if (!configure(world, placement)) return "submission-failed";
        // An unchanged, healthy window need not produce another frame.
        if (now >= next) {
            auto frame = pool.TryGetNextFrame();
            if (frame) {
                auto newer = pool.TryGetNextFrame();
                if (newer) frame = std::move(newer);
                // SystemRelativeTime uses the same QPC clock as Windows steady_clock.
                const auto timestamp = frame.SystemRelativeTime();
                if (now.time_since_epoch() - timestamp > 1s) return "mirror-stalled";
                const auto dimensions = frame.ContentSize();
                if (dimensions.Width != size.Width || dimensions.Height != size.Height)
                    return "mirror-resizing";
                com_ptr<ID3D11Texture2D> src;
                check_hresult(frame.Surface().as<Access>()->GetInterface(IID_PPV_ARGS(src.put())));
                if (!texture) {
                    D3D11_TEXTURE2D_DESC desc{};
                    desc.Width = size.Width;
                    desc.Height = size.Height;
                    desc.MipLevels = desc.ArraySize = desc.SampleDesc.Count = 1;
                    desc.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
                    desc.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
                    check_hresult(device->CreateTexture2D(&desc, nullptr, texture.put()));
                }
                context->CopyResource(texture.get(), src.get());
                context->Flush();
                vr::Texture_t image{texture.get(), vr::TextureType_DirectX, vr::ColorSpace_Gamma};
                if (overlay.SetOverlayTexture(handle, &image)
                    || (!visible && overlay.ShowOverlay(handle))) return "submission-failed";
                visible = true;
                next = now + 33334us;
            }
        }
        return visible ? "visible" : "mirror-starting";
    }
};
CaptureMirror::CaptureMirror() = default;
CaptureMirror::~CaptureMirror() {
    stop();
    if (initialized_) uninit_apartment();
}
void CaptureMirror::stop() { live_.reset(); }
std::string_view CaptureMirror::present(const Mirror& source, const Transform& world,
    vr::IVRSystem& system, vr::IVROverlay& overlay) {
    auto hwnd = reinterpret_cast<HWND>(source.window);
    DWORD pid{};
    if (!GetWindowThreadProcessId(hwnd, &pid) || pid != source.owner ||
        IsHungAppWindow(hwnd) || !IsWindowVisible(hwnd) || IsIconic(hwnd) || GetAncestor(hwnd, GA_ROOT) != hwnd) {
        stop();
        return "mirror-source";
    }
    if (Time::now() < retry_) return "mirror-failed";
    try {
        if (!initialized_) {
            init_apartment();
            initialized_ = true;
        }
        if (!live_ || live_->window != hwnd) {
            live_ = std::make_unique<Session>(overlay);
            live_->start(hwnd, system);
        }
        const auto result = live_->tick(world, source.placement);
        if (result != "visible" && result != "mirror-starting") stop();
        if (result == "mirror-failed" || result == "mirror-stalled") retry_ = Time::now() + 2s;
        return result;
    } catch (const hresult_error&) {
        stop();
        retry_ = Time::now() + 2s;
        return "mirror-failed";
    }
}
}
