#include "vr.hpp"
#include <chrono>
#include <cmath>
#include <numbers>

namespace spatial {
namespace {
constexpr float rad = std::numbers::pi_v<float> / 180.f;
bool bounded(float v, float lo, float hi) { return std::isfinite(v) && v >= lo && v <= hi; }
}
static Transform orientation(float yaw, float pitch, float rotation) {
    const auto x = yaw * rad, y = pitch * rad, roll = rotation * rad;
    const auto cx = std::cos(x), sx = std::sin(x), cy = std::cos(y), sy = std::sin(y);
    const auto cr = std::cos(roll), sr = std::sin(roll);
    const float right[]{cx, 0, sx}, up[]{-sx * sy, cy, cx * sy}, normal[]{-sx * cy, -sy, cx * cy};
    Transform result{};
    for (int i = 0; i < 3; ++i) {
        result.m[i][0] = right[i] * cr + up[i] * sr;
        result.m[i][1] = -right[i] * sr + up[i] * cr;
        result.m[i][2] = normal[i];
    }
    return result;
}
std::optional<Placement> place(const Panel& p, float aspect, float exclude_yaw, float exclude_pitch) {
    if (!p.enabled || !bounded(p.yaw, -65, 65) || !bounded(p.pitch, -48, 48)
        || !bounded(p.distance, 1.2f, 3.5f) || !bounded(p.angle, 6, 22)
        || !bounded(p.roll, -15, 15) || !bounded(p.opacity, .3f, 1)
        || !bounded(aspect, .04f, 3.f) || !bounded(exclude_yaw, 12, 24)
        || !bounded(exclude_pitch, 9, 20)) return std::nullopt;
    const auto half = std::tan(p.angle * rad / 2);
    const float angular_radius = std::atan(half * std::hypot(1.f, aspect));
    const float radius = angular_radius / rad;
    const float yaw_radius = std::asin(std::min(1.f, std::sin(angular_radius) / std::cos(p.pitch * rad))) / rad;
    if (std::abs(p.yaw) < exclude_yaw + yaw_radius && std::abs(p.pitch) < exclude_pitch + radius)
        return std::nullopt;
    Placement result{};
    result.transform = orientation(p.yaw, p.pitch, p.roll);
    for (auto& row : result.transform.m) row[3] = -row[2] * p.distance;
    result.width = 2 * p.distance * half;
    result.radius = radius;
    return result;
}
Transform compose(const Transform& origin, const Transform& local) {
    Transform result{};
    for (int row = 0; row < 3; ++row) {
        result.m[row][3] = origin.m[row][3];
        for (int col = 0; col < 4; ++col)
            for (int k = 0; k < 3; ++k)
                result.m[row][col] += origin.m[row][k] * local.m[k][col];
    }
    return result;
}
std::vector<std::uint8_t> straight_rgba(const Artwork& artwork) {
    std::vector<std::uint8_t> pixels(artwork.pixels.size());
    for (std::size_t i = 0; i + 3 < pixels.size(); i += 4) {
        const auto a = artwork.pixels[i + 3];
        for (std::size_t c = 0; c < 3; ++c)
            pixels[i + c] = a ? static_cast<std::uint8_t>(
                std::min(255u, (unsigned(artwork.pixels[i + 2 - c]) * 255 + a / 2) / a)) : 0;
        pixels[i + 3] = a;
    }
    return pixels;
}
bool desktop_allowed(Target target, bool game_scene, bool preview) {
    return target == Target::desktop || target == Target::both
        || (target == Target::automatic && (!game_scene || preview));
}
Renderer::Renderer(std::unique_ptr<Runtime> runtime) : runtime_(std::move(runtime)) {}
Renderer::~Renderer() { clear(); }
void Renderer::switch_runtime(std::unique_ptr<Runtime> runtime) {
    // Drop the previous compositor's handles and seated pose before polling the next.
    clear();
    runtime_ = std::move(runtime);
}
void Renderer::hide() {
    runtime_->release_mirror();
    hide_cards();
}
void Renderer::hide_cards() {
    for (std::size_t i = 0; i < slots; ++i) {
        if (visible_[i] && !runtime_->hide(static_cast<Slot>(i))) {
            clear();
            break;
        }
        visible_[i] = false;
    }
    status_.visible = false;
}
void Renderer::clear() {
    if (active_) {
        runtime_->release_mirror();
        runtime_->shutdown();
    }
    requested_ = mirroring_ = toggle_ = false;
    active_ = false;
    artwork_ = {};
    panels_ = {};
    visible_ = {};
    calibrated_ = false;
    status_ = {};
}
Status Renderer::tick(const Settings& settings, const std::vector<Content>& content, bool permitted,
    bool preview, std::uint32_t game_pid) {
    if (settings.target == Target::desktop || settings.target == Target::disabled) {
        if (active_) clear();
        return {};
    }
    const auto& mirror = settings.mirror;
    const bool enabled = mirror.window && !preview;
    const bool changed = !active_ || enabled != mirroring_ || mirror.session != session_;
    if (changed) {
        cancel_mirror();
        if (!active_ || (enabled && mirroring_ && session_ != mirror.session)) {
            calibrated_ = false;
            panels_ = {};
        }
        command_ = mirror.command;
        calibration_ = settings.calibration;
        session_ = mirror.session;
        mirroring_ = enabled;
    }
    const bool command = command_ != mirror.command;
    command_ = mirror.command;
    const bool toggle = toggle_;
    toggle_ = false;
    active_ = true;
    const auto vr = runtime_->poll();
    status_.headset = vr.headset;
    status_.tracking = vr.tracking;
    status_.dashboard = vr.dashboard;
    status_.game_scene = game_pid != 0 && vr.scene_pid == game_pid;
    if (!vr.connected) {
        artwork_ = {};
        panels_ = {};
        visible_ = {};
    }
    if (vr.reset_origin || !vr.connected || !vr.headset) {
        calibrated_ = false;
        panels_ = {};
    }
    if (calibration_ != settings.calibration) {
        calibration_ = settings.calibration;
        if (enabled) cancel_mirror();
        calibrated_ = calibration_ && !vr.reset_origin && (permitted || (enabled && mirror.gate == 2))
            && vr.tracking && !vr.dashboard
            && (status_.game_scene || (preview && !vr.scene_pid));
        if (calibrated_) origin_ = vr.seated_pose;
        panels_ = {};
    }
    if (seated_ != settings.seated) {
        seated_ = settings.seated;
        panels_ = {};
    }
    status_.calibrated = calibrated_;
    status_.mirror_reason = "disabled";
    if (enabled) {
        const bool valid = vr.connected && vr.headset && !vr.reset_origin && status_.game_scene
            && calibrated_ && mirror.gate && mirror.session > 0;
        if (!valid) requested_ = false;
        else if (command) requested_ = mirror.show;
        else if (toggle) requested_ = !requested_;
        if (!valid || !requested_ || mirror.gate != 2 || !vr.tracking || vr.dashboard) {
            runtime_->release_mirror();
            status_.mirror_reason = !vr.connected || !vr.headset ? vr.reason
                : !status_.game_scene ? "unverified-scene"
                : !mirror.gate ? "mirror-ineligible"
                : !calibrated_ ? "calibration-required"
                : !requested_ ? "mirror-hidden"
                : vr.dashboard ? "dashboard" : !vr.tracking ? vr.reason : "parent-suppressed";
        } else {
            const auto& p = mirror.placement;
            auto local = orientation(p.yaw, p.pitch, p.roll);
            local.m[0][3] = p.x;
            local.m[1][3] = p.y;
            local.m[2][3] = -p.z;
            status_.mirror_reason = runtime_->mirror(mirror, compose(origin_, local));
            if (status_.mirror_reason == "submission-failed" || status_.mirror_reason == "runtime-unavailable")
                cancel_mirror();
        }
    }
    const bool mirrored = status_.mirror_reason == "visible";
    const auto fallback = !vr.connected || !vr.headset || !vr.tracking ? vr.reason
        : vr.dashboard ? "dashboard"
        : !status_.game_scene && !(preview && !vr.scene_pid) ? "unverified-scene"
        : !permitted || (enabled && !mirror.alongside) ? "parent-suppressed"
        : settings.seated && !calibrated_ ? "calibration-required" : std::string_view{};
    if (!fallback.empty()) {
        hide_cards();
        if (!active_) return status_;
        status_.visible = mirrored;
        status_.reason = fallback;
        return status_;
    }
    std::array<bool, slots> wanted{};
    std::array<float, slots> radii{};
    bool invalid{};
    for (const auto& item : content) {
        const auto i = static_cast<std::size_t>(item.slot);
        const auto& p = settings.panels[i];
        if (!p.enabled || wanted[i] || !item.artwork || !item.artwork->width) continue;
        const auto placement = place(p, float(item.artwork->height) / item.artwork->width,
            settings.exclusion_yaw, settings.exclusion_pitch);
        if (!placement) { invalid = true; continue; }
        bool overlaps{};
        for (std::size_t old = 0; old < slots; ++old) {
            if (!wanted[old]) continue;
            const auto& other = settings.panels[old];
            const auto pitch_a = p.pitch * rad, pitch_b = other.pitch * rad;
            const auto center_cos = std::sin(pitch_a) * std::sin(pitch_b)
                + std::cos(pitch_a) * std::cos(pitch_b) * std::cos((p.yaw - other.yaw) * rad);
            if (center_cos > std::cos((placement->radius + radii[old]) * rad)) overlaps = true;
        }
        if (overlaps) { invalid = true; continue; }
        wanted[i] = true;
        radii[i] = placement->radius;
        if (artwork_[i] != item.artwork && (!artwork_[i] || artwork_[i]->width != item.artwork->width
            || artwork_[i]->height != item.artwork->height || artwork_[i]->pixels != item.artwork->pixels)) {
            const auto before = std::chrono::steady_clock::now();
            if (!runtime_->texture(item.slot, *item.artwork)) {
                clear();
                status_.reason = "submission-failed";
                return status_;
            }
            status_.upload_ms = std::chrono::duration<double, std::milli>(
                std::chrono::steady_clock::now() - before).count();
            artwork_[i] = item.artwork;
            ++status_.uploads;
        }
        if (panels_[i] != p) {
            const auto transform = settings.seated ? compose(origin_, placement->transform) : placement->transform;
            if (!runtime_->configure(item.slot, transform, placement->width, p.opacity, !settings.seated)) {
                clear();
                status_.reason = "submission-failed";
                return status_;
            }
            panels_[i] = p;
        }
        if (!visible_[i] && !(visible_[i] = runtime_->show(item.slot))) {
            clear();
            status_.reason = "submission-failed";
            return status_;
        }
    }
    for (std::size_t i = 0; i < slots; ++i) {
        if (!wanted[i] && visible_[i] && !runtime_->hide(static_cast<Slot>(i))) {
            clear();
            status_.reason = "submission-failed";
            return status_;
        }
        if (!wanted[i]) visible_[i] = false;
    }
    status_.visible = std::any_of(visible_.begin(), visible_.end(), [](bool v) { return v; });
    status_.reason = invalid ? "layout-obstructed" : status_.visible ? "visible" : "empty-scene";
    status_.visible |= mirrored;
    return status_;
}
}
