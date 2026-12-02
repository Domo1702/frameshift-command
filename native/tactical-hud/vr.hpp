#pragma once
#include "platform.hpp"
#include <array>
#include <optional>
#include <string_view>

namespace spatial {
enum class Target { desktop, headset, automatic, both, disabled };
enum class Slot : std::size_t { left, right, notice, strip, count };
constexpr auto slots = static_cast<std::size_t>(Slot::count);
struct Panel {
    float yaw{}, pitch{}, distance{}, angle{}, roll{}, opacity{};
    bool enabled{};
    bool operator==(const Panel&) const = default;
};
struct Settings {
    Target target{Target::desktop};
    bool seated{};
    unsigned calibration{};
    float exclusion_yaw{14.f}, exclusion_pitch{11.f};
    std::array<Panel, slots> panels{};
};
struct Transform { float m[3][4]{}; };
struct Placement { Transform transform; float width{}, radius{}; };
std::optional<Placement> place(const Panel&, float aspect, float exclude_yaw, float exclude_pitch);
Transform compose(const Transform& origin, const Transform& local);
std::vector<std::uint8_t> straight_rgba(const Artwork&);
struct RuntimeState {
    std::string_view reason{"runtime-unavailable"};
    std::uint32_t scene_pid{};
    bool connected{}, headset{}, tracking{}, dashboard{}, reset_origin{};
    Transform seated_pose{};
};
class Runtime {
public:
    virtual ~Runtime() = default;
    virtual RuntimeState poll() = 0;
    virtual bool texture(Slot, const Artwork&) = 0;
    virtual bool configure(Slot, const Transform&, float width, float opacity, bool head) = 0;
    virtual bool show(Slot) = 0;
    virtual bool hide(Slot) = 0;
    virtual void shutdown() = 0;
};
std::unique_ptr<Runtime> openvr();
struct Status {
    std::string_view reason{"disabled"};
    bool headset{}, tracking{}, dashboard{}, game_scene{}, visible{}, calibrated{};
    double upload_ms{};
    unsigned uploads{};
    bool operator==(const Status&) const = default;
};
struct Content {
    Slot slot;
    std::shared_ptr<const Artwork> artwork;
};
class Renderer {
public:
    explicit Renderer(std::unique_ptr<Runtime> runtime);
    ~Renderer();
    Status tick(const Settings&, const std::vector<Content>&, bool permitted, bool preview,
        std::uint32_t game_pid);
    void hide();
private:
    void clear();
    std::unique_ptr<Runtime> runtime_;
    std::array<std::shared_ptr<const Artwork>, slots> artwork_{};
    std::array<std::optional<Panel>, slots> panels_{};
    std::array<bool, slots> visible_{};
    unsigned calibration_{};
    bool calibrated_{}, active_{}, seated_{};
    Transform origin_{};
    Status status_{};
};
bool desktop_allowed(Target target, bool game_scene, bool preview);
}
