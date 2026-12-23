#include "vr.hpp"
#include "openvr.h"
#ifdef _MSC_VER
#include "mirror_capture.hpp"
#endif
#include <chrono>
#include <filesystem>
#include <fstream>
#ifdef _WIN32
#include <windows.h>
#include <tlhelp32.h>
#else
#include <dlfcn.h>
#endif

namespace spatial {
namespace {
using Clock = std::chrono::steady_clock;
using namespace std::chrono_literals;
constexpr std::array keys{
    "com.frameshift.command.hud.left", "com.frameshift.command.hud.right",
    "com.frameshift.command.hud.notice", "com.frameshift.command.hud.strip",
};
constexpr std::array names{
    "FrameShift Left support", "FrameShift Right support",
    "FrameShift Notifications", "FrameShift Information strip",
};
bool server_running() {
#ifdef _WIN32
    const auto snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snapshot == INVALID_HANDLE_VALUE) return false;
    PROCESSENTRY32W entry{};
    entry.dwSize = sizeof(entry);
    bool found{};
    for (auto ok = Process32FirstW(snapshot, &entry); ok; ok = Process32NextW(snapshot, &entry)) {
        if (_wcsicmp(entry.szExeFile, L"vrserver.exe") == 0) { found = true; break; }
    }
    CloseHandle(snapshot);
    return found;
#else
    std::error_code error;
    auto next = std::filesystem::directory_iterator("/proc", error);
    const auto end = std::filesystem::directory_iterator();
    for (; !error && next != end; next.increment(error)) {
        const auto pid = next->path().filename().string();
        if (pid.empty() || !std::all_of(pid.begin(), pid.end(), [](char c) { return c >= '0' && c <= '9'; }))
            continue;
        std::ifstream proc(next->path() / "comm");
        std::string name;
        if (std::getline(proc, name) && name == "vrserver") return true;
    }
    return false;
#endif
}
class Library {
#ifdef _WIN32
    HMODULE handle_{};
#else
    void* handle_{};
#endif
public:
    ~Library() {
        if (!handle_) return;
#ifdef _WIN32
        FreeLibrary(handle_);
#else
        dlclose(handle_);
#endif
    }
    bool load() {
        if (handle_) return true;
#ifdef _WIN32
        std::wstring name(32768, L'\0');
        const auto size = GetModuleFileNameW(nullptr, name.data(), static_cast<DWORD>(name.size()));
        if (!size || size >= name.size()) return false;
        name.resize(size);
        const auto file = std::filesystem::path(name).parent_path() / L"openvr_api.dll";
        handle_ = LoadLibraryExW(file.c_str(), nullptr, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
#else
        std::error_code error;
        const auto executable = std::filesystem::read_symlink("/proc/self/exe", error);
        if (error || !executable.is_absolute()) return false;
        const auto file = executable.parent_path() / "libopenvr_api.so";
        handle_ = dlopen(file.c_str(), RTLD_NOW | RTLD_LOCAL);
#endif
        return handle_ != nullptr;
    }
    template<class T> T get(const char* name) const {
#ifdef _WIN32
        return reinterpret_cast<T>(GetProcAddress(handle_, name));
#else
        return reinterpret_cast<T>(dlsym(handle_, name));
#endif
    }
};
class OpenVr final : public Runtime {
    Library library_;
    decltype(&vr::VR_ShutdownInternal) shutdown_{};
    vr::IVRSystem* system_{};
    vr::IVRApplications* apps_{};
    vr::IVROverlay* overlay_{};
    std::array<vr::VROverlayHandle_t, slots> handles_{};
    Clock::time_point retry_{}, liveness_{};
    std::string_view reason_{"runtime-unavailable"};
    bool started_{};
    void connect() {
        retry_ = Clock::now() + 2s;
        if (!library_.load()) { reason_ = "loader-unavailable"; return; }
        const auto init = library_.get<decltype(&vr::VR_InitInternal2)>("VR_InitInternal2");
        const auto installed = library_.get<decltype(&vr::VR_IsRuntimeInstalled)>("VR_IsRuntimeInstalled");
        const auto interface = library_.get<decltype(&vr::VR_GetGenericInterface)>("VR_GetGenericInterface");
        shutdown_ = library_.get<decltype(shutdown_)>("VR_ShutdownInternal");
        if (!init || !installed || !interface || !shutdown_) { reason_ = "incompatible-runtime"; return; }
        if (!installed()) { reason_ = "runtime-not-installed"; return; }
        // Overlay startup is opt-in and requires an already running SteamVR server.
        if (!server_running()) { reason_ = "runtime-inactive"; return; }
        vr::EVRInitError error = vr::VRInitError_None;
        init(&error, vr::VRApplication_Overlay, nullptr);
        if (error != vr::VRInitError_None) { reason_ = "initialization-failed"; return; }
        started_ = true;
        system_ = static_cast<vr::IVRSystem*>(interface(vr::IVRSystem_Version, &error));
        apps_ = static_cast<vr::IVRApplications*>(interface(vr::IVRApplications_Version, &error));
        overlay_ = static_cast<vr::IVROverlay*>(interface(vr::IVROverlay_Version, &error));
        if (!system_ || !apps_ || !overlay_) {
            shutdown();
            reason_ = "incompatible-runtime";
        }
        liveness_ = Clock::now() + 2s;
    }
    vr::VROverlayHandle_t handle(Slot slot) const { return handles_[static_cast<std::size_t>(slot)]; }
    static bool ok(vr::EVROverlayError v) { return v == vr::VROverlayError_None; }
public:
    ~OpenVr() override { shutdown(); }
    RuntimeState poll() override {
        const auto now = Clock::now();
        if (!started_ && now >= retry_) connect();
        if (!started_) return {reason_};
        if (now >= liveness_) {
            liveness_ = now + 2s;
            if (!server_running()) {
                shutdown();
                return {"runtime-inactive"};
            }
        }
        RuntimeState state{};
        vr::VREvent_t event{};
        for (int i = 0; i < 32 && system_->PollNextEvent(&event, sizeof(event)); ++i) {
            if (event.eventType == vr::VREvent_Quit) {
                system_->AcknowledgeQuit_Exiting();
                shutdown();
                return {"runtime-inactive"};
            }
            if (event.eventType == vr::VREvent_SeatedZeroPoseReset ||
                event.eventType == vr::VREvent_StandingZeroPoseReset ||
                event.eventType == vr::VREvent_ChaperoneUniverseHasChanged)
                state.reset_origin = true;
        }
        state.connected = true;
        state.headset = system_->IsTrackedDeviceConnected(vr::k_unTrackedDeviceIndex_Hmd);
        state.dashboard = overlay_->IsDashboardVisible();
        state.scene_pid = apps_->GetCurrentSceneProcessId();
        vr::TrackedDevicePose_t pose{};
        system_->GetDeviceToAbsoluteTrackingPose(vr::TrackingUniverseSeated, 0, &pose, 1);
        state.tracking = state.headset && pose.bDeviceIsConnected && pose.bPoseIsValid
            && pose.eTrackingResult == vr::TrackingResult_Running_OK;
        for (int row = 0; row < 3; ++row)
            for (int col = 0; col < 4; ++col)
                state.seated_pose.m[row][col] = pose.mDeviceToAbsoluteTracking.m[row][col];
        state.reason = !state.headset ? "headset-unavailable" : !state.tracking ? "tracking-unavailable" : "ready";
        return state;
    }
    bool texture(Slot slot, const Artwork& artwork) override {
        const auto i = static_cast<std::size_t>(slot);
        auto& current = handles_[i];
        if (!current) {
            vr::VROverlayHandle_t created{};
            if (!ok(overlay_->CreateOverlay(keys[i], names[i], &created))) return false;
            current = created;
            if (!ok(overlay_->SetOverlayInputMethod(current, vr::VROverlayInputMethod_None))
                || !ok(overlay_->SetOverlayFlag(current, vr::VROverlayFlags_NoBackside, true))
                || !ok(overlay_->SetOverlayTextureColorSpace(current, vr::ColorSpace_Gamma))) return false;
            if (slot == Slot::notice && !ok(overlay_->SetOverlaySortOrder(current, 1))) return false;
        }
        auto bytes = straight_rgba(artwork);
        return ok(overlay_->SetOverlayRaw(current, bytes.data(), artwork.width, artwork.height, 4));
    }
    bool configure(Slot slot, const Transform& world, float width, float opacity, bool head) override {
        const auto current = handle(slot);
        vr::HmdMatrix34_t pose{};
        for (int row = 0; row < 3; ++row)
            for (int col = 0; col < 4; ++col) pose.m[row][col] = world.m[row][col];
        return ok(overlay_->SetOverlayWidthInMeters(current, width))
            && ok(overlay_->SetOverlayAlpha(current, opacity))
            && ok(head ? overlay_->SetOverlayTransformTrackedDeviceRelative(current, vr::k_unTrackedDeviceIndex_Hmd, &pose)
                : overlay_->SetOverlayTransformAbsolute(current, vr::TrackingUniverseSeated, &pose));
    }
    bool show(Slot slot) override { return ok(overlay_->ShowOverlay(handle(slot))); }
    bool hide(Slot slot) override { return ok(overlay_->HideOverlay(handle(slot))); }
#ifdef _MSC_VER
    CaptureMirror capture_;
    std::string_view mirror(const Mirror& source, const Transform& world) override {
        return capture_.present(source, world, *system_, *overlay_);
    }
    void release_mirror() override { capture_.stop(); }
#endif
    void shutdown() override {
        release_mirror();
        if (!started_) return;
        if (overlay_) for (auto current : handles_) {
            if (current) {
                overlay_->HideOverlay(current);
                overlay_->ClearOverlayTexture(current);
                overlay_->DestroyOverlay(current);
            }
        }
        handles_ = {};
        system_ = nullptr;
        apps_ = nullptr;
        overlay_ = nullptr;
        started_ = false;
        reason_ = "runtime-unavailable";
        retry_ = Clock::now() + 2s;
        shutdown_();
    }
};
}
std::unique_ptr<Runtime> openvr() { return std::make_unique<OpenVr>(); }
}
