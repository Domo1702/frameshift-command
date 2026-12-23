#include "vr.hpp"
#include <cmath>
#include <iostream>

namespace {
using namespace spatial;
class TestRuntime final : public Runtime {
public:
    RuntimeState state{"ready", 42, true, true, true, false, false, {}};
    unsigned textures{}, transforms{}, shows{}, hides{}, shutdowns{};
    bool fail_upload{}, fail_hide{}, head{};
    bool captured{};
    Transform pose{};
    bool* released{};
    std::string_view mirror(const Mirror&, const Transform& world) override { pose = world; captured = true; return "visible"; }
    void release_mirror() override { captured = false; }
    RuntimeState poll() override { return state; }
    bool texture(Slot, const Artwork&) override { ++textures; return !fail_upload; }
    bool configure(Slot, const Transform&, float, float, bool is_head) override {
        ++transforms; head = is_head; return true;
    }
    bool show(Slot) override { ++shows; return true; }
    bool hide(Slot) override { ++hides; return !fail_hide; }
    void shutdown() override {
        if (released) *released = !captured;
        ++shutdowns;
    }
};
bool near(float a, float b) { return std::abs(a - b) < .001f; }
bool math() {
    const Panel panel{30, 0, 2, 15, 0, .8f, true};
    const auto p = place(panel, .7f, 14, 11);
    auto other = panel;
    other.yaw = 0;
    const Transform origin{{{1, 0, 0, 3}, {0, 1, 0, 2}, {0, 0, 1, 1}}};
    if (!p) return false;
    const auto moved = compose(origin, p->transform);
    return near(p->transform.m[0][3], 1) && near(p->transform.m[2][3], -1.73205f)
        && near(p->width, .52661f) && near(moved.m[0][3], 4)
        && !place(other, .7f, 14, 11)
        && straight_rgba({1, 1, {0, 32, 64, 128}}) == std::vector<std::uint8_t>{128, 64, 0, 128};
}
bool cockpit() {
    auto runtime = std::make_unique<TestRuntime>();
    auto& mock = *runtime;
    Renderer renderer(std::move(runtime));
    Settings settings;
    settings.target = Target::headset;
    auto& m = settings.mirror;
    m.window = 1;
    m.session = 100;
    m.gate = 2;
    auto tick = [&]() { return renderer.tick(settings, {}, false, false, 42); };
    if (tick().visible) return false;
    ++settings.calibration;
    if (!tick().calibrated) return false;
    m.show = true;
    ++m.command;
    if (!tick().visible || !mock.captured) return false;
    settings.seated = true;
    settings.panels[0] = {-31, -3, 1.8f, 16, 0, .8f, true};
    mock.state.seated_pose = {{{1,0,0,9},{0,1,0,0},{0,0,1,0}}};
    ++settings.calibration;
    tick();
    ++m.command;
    const auto art = std::make_shared<Artwork>(Artwork{1, 1, {0, 0, 255, 255}});
    auto both = [&]() { return renderer.tick(settings, {{Slot::left, art}}, true, false, 42); };
    if (!both().visible || !mock.captured || mock.head || mock.shows != 1) return false;
    mock.state.seated_pose.m[0][3] = 3;
    m.placement.x = -1;
    if (!both().visible || !near(mock.pose.m[0][3], 8)) return false;
    m.gate = 1;
    if (tick().visible || mock.captured || !mock.hides) return false;
    m.gate = 2;
    if (!tick().visible || !mock.captured) return false;
    m.gate = 1;
    if (tick().visible || mock.captured) return false;
    renderer.toggle_mirror();
    tick();
    m.gate = 2;
    if (tick().visible) return false;
    renderer.toggle_mirror();
    if (!tick().visible) return false;
    mock.state.dashboard = true;
    if (tick().visible || mock.captured) return false;
    mock.state.dashboard = false;
    if (!tick().visible) return false;
    mock.state.reset_origin = true;
    if (tick().visible || mock.captured) return false;
    mock.state.reset_origin = false;
    ++settings.calibration;
    if (tick().visible) return false;
    ++m.command;
    if (!tick().visible) return false;
    mock.state.scene_pid = 45;
    if (tick().visible) return false;
    mock.state.scene_pid = 42;
    if (tick().visible || mock.captured) return false;
    ++m.command;
    if (!tick().visible) return false;
    bool released = false;
    mock.released = &released;
    renderer.switch_runtime(std::make_unique<TestRuntime>());
    if (!released || tick().calibrated || tick().visible) return false;
    ++settings.calibration;
    if (tick().visible) return false;
    ++m.command;
    if (!tick().visible) return false;
    renderer.cancel_mirror();
    if (tick().visible) return false;
    ++m.command;
    if (!tick().visible) return false;
    ++m.session;
    return !tick().visible && !tick().calibrated;
}
bool lifecycle() {
    auto runtime = std::make_unique<TestRuntime>();
    auto& mock = *runtime;
    Renderer renderer(std::move(runtime));
    Settings settings;
    settings.target = Target::automatic;
    settings.panels[0] = {-31, -3, 1.8f, 16, 0, .8f, true};
    settings.panels[1] = {31, -3, 1.8f, 16, 0, .8f, true};
    const auto art = std::make_shared<Artwork>(Artwork{1, 1, {0, 0, 255, 255}});
    const std::vector<Content> cards{{Slot::left, art}, {Slot::right, art}};
    if (renderer.tick(settings, cards, true, false, 5).visible || mock.shows) return false;
    if (!renderer.tick(settings, cards, true, false, 42).visible || mock.textures != 2 || !mock.head)
        return false;
    if (!renderer.tick(settings, cards, true, false, 42).visible || mock.textures != 2) return false;
    mock.state.dashboard = true;
    if (renderer.tick(settings, cards, true, false, 42).visible || mock.hides != 2) return false;
    mock.state.dashboard = false;
    settings.seated = true;
    if (renderer.tick(settings, cards, true, false, 42).reason != "calibration-required") return false;
    settings.calibration = 1;
    if (!renderer.tick(settings, cards, true, false, 42).calibrated || mock.head) return false;
    mock.state.reset_origin = true;
    if (renderer.tick(settings, cards, true, false, 42).visible) return false;
    mock.state.reset_origin = false;
    settings.seated = false;
    mock.state.tracking = false;
    if (renderer.tick(settings, cards, true, false, 42).visible) return false;
    mock.state.tracking = true;
    if (!renderer.tick(settings, cards, true, false, 42).visible) return false;
    mock.fail_hide = true;
    if (renderer.tick(settings, cards, false, false, 42).visible || mock.shutdowns != 1) return false;
    mock.fail_hide = false;
    mock.fail_upload = true;
    if (renderer.tick(settings, cards, true, false, 42).reason != "submission-failed") return false;
    mock.fail_upload = false;
    mock.state.scene_pid = 31;
    if (renderer.tick(settings, cards, true, true, 42).visible) return false;
    mock.state.scene_pid = 0;
    const auto previous = settings.panels[1];
    settings.panels[1] = settings.panels[0];
    if (renderer.tick(settings, cards, true, true, 42).reason != "layout-obstructed") return false;
    settings.panels[1] = previous;
    return renderer.tick(settings, cards, true, true, 42).visible
        && !desktop_allowed(Target::automatic, true, false)
        && desktop_allowed(Target::automatic, false, false)
        && desktop_allowed(Target::both, true, false);
}
}
int main() {
    if (!cockpit()) { std::cerr << "Cockpit mirror gating failed\n"; return 3; }
    if (!math()) { std::cerr << "VR transforms or colour conversion failed\n"; return 1; }
    if (!lifecycle()) { std::cerr << "VR visibility and recovery failed\n"; return 2; }
}
