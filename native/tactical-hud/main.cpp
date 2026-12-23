#include "platform.hpp"
#include "vr.hpp"
#include <algorithm>
#include <charconv>
#include <chrono>
#include <cmath>
#include <deque>
#include <iostream>
#include <memory>
#include <mutex>
#include <string_view>
#include <thread>

std::shared_ptr<const Artwork> decode_artwork(std::string_view);

namespace {
using Clock = std::chrono::steady_clock;
using namespace std::chrono_literals;
constexpr std::size_t max_bytes = 4 * 1024 * 1024;


template<class T> bool number(std::string_view value, T& out) {
    if (value.empty()) return false;
    const auto end = value.data() + value.size();
    const auto parsed = std::from_chars(value.data(), end, out);
    return parsed.ec == std::errc{} && parsed.ptr == end;
}
class Fields {
    std::string_view rest_;
    bool complete_{};
public:
    explicit Fields(std::string_view input) : rest_(input) {}
    std::string_view take() {
        auto pos = rest_.find('\t');
        auto value = rest_.substr(0, pos);
        if (pos == std::string_view::npos) {
            rest_ = {};
            complete_ = true;
        } else rest_.remove_prefix(pos + 1);
        return value;
    }
    bool complete() const { return complete_; }
    template<class T> bool read(T& out) { return number(take(), out); }
    bool flag(bool& out) {
        auto value = take();
        out = value == "1";
        return value == "0" || out;
    }
};
bool range(double n, double lo, double hi) { return std::isfinite(n) && n >= lo && n <= hi; }
bool valid_text(std::string_view value) {
    return !value.empty() && value.size() <= 116 && std::all_of(value.begin(), value.end(),
        [](unsigned char byte) { return byte >= 32 && byte != 127; });
}
bool valid_hotkey(std::string_view value) {
    int f{};
    return value.empty() || (value.starts_with("Ctrl+Shift+F") && number(value.substr(12), f)
        && f >= 1 && f <= 12);
}
bool parse_spatial(Fields& fields, spatial::Settings& settings, bool& visible) {
    unsigned target{};
    if (!fields.read(target) || target < 1 || target > 4 || !fields.flag(visible)
        || !fields.flag(settings.seated) || !fields.read(settings.calibration)
        || !fields.read(settings.exclusion_yaw) || !range(settings.exclusion_yaw, 12, 24)
        || !fields.read(settings.exclusion_pitch) || !range(settings.exclusion_pitch, 9, 20)) return false;
    settings.target = static_cast<spatial::Target>(target);
    for (auto& p : settings.panels) {
        if (!fields.flag(p.enabled)
            || !fields.read(p.yaw) || !range(p.yaw, -65, 65)
            || !fields.read(p.pitch) || !range(p.pitch, -48, 48)
            || !fields.read(p.distance) || !range(p.distance, 1.2 - .000001, 3.5)
            || !fields.read(p.angle) || !range(p.angle, 6, 22)
            || !fields.read(p.roll) || !range(p.roll, -15, 15)
            || !fields.read(p.opacity) || !range(p.opacity, .3 - .000001, 1)) return false;
    }
    return true;
}
bool parse_frame(Fields& fields, Frame& frame, bool spatial = false) {
    int count{};
    if (!fields.flag(frame.test) || !fields.flag(frame.visible) || !fields.flag(frame.allow_inactive)
        || !fields.read(frame.expected_start) || !fields.read(frame.monitor) || frame.monitor < -1 || frame.monitor > 31) return false;
    frame.hotkey = fields.take();
    if (!valid_hotkey(frame.hotkey) || !fields.read(count) || count < 0 || count > 18) return false;
    std::size_t total_pixels = 0;
    for (int i = 0; i < count; ++i) {
        Card c;
        int rows{};
        if (spatial && (!fields.read(c.spatial_slot) || c.spatial_slot < -1 ||
            c.spatial_slot >= static_cast<int>(spatial::slots))) return false;
        if (!fields.read(c.x) || !fields.read(c.y) || !fields.read(c.width) || !fields.read(c.height)
            || !fields.read(c.font) || !fields.read(c.border) || !fields.read(c.glow)
            || !fields.read(c.accent) || !fields.read(c.text) || !fields.read(c.background)
            || !fields.read(c.expires_at)
            || !range(c.x, 0, 1) || !range(c.y, 0, 1)
            || !range(c.width, .01, 1.000001 - c.x) || !range(c.height, .01, 1.000001 - c.y)
            || !range(c.font, .003, .045) || !range(c.border, .0001, .01)
            || !range(c.glow, 0, 1)) return false;
        c.title = fields.take();
        if (!valid_text(c.title) || !fields.read(rows) || rows < 0 || rows > 12) return false;
        for (int row = 0; row < rows; ++row) {
            auto line = fields.take();
            if (!valid_text(line)) return false;
            c.lines.emplace_back(line);
        }
        const auto texture = fields.take();
        if (texture != "-") {
            c.artwork = decode_artwork(texture);
            if (!c.artwork) return false;
            total_pixels += c.artwork->pixels.size() / 4;
            if (total_pixels > 850000) return false;
        }
        frame.cards.push_back(std::move(c));
    }
    return fields.complete();
}
struct Inbox {
    std::mutex mutex;
    std::deque<std::string> messages;
    bool closed{};
};
void read_messages(const std::shared_ptr<Inbox>& inbox) {
    std::string line;
    char ch;
    bool oversized{};
    while (std::cin.get(ch)) {
        if (ch == '\n') {
            std::lock_guard lock(inbox->mutex);
            if (inbox->messages.size() >= 4) break;
            inbox->messages.push_back(oversized ? "oversized" : std::move(line));
            line.clear();
            oversized = false;
        } else if (line.size() == max_bytes) oversized = true;
        else if (!oversized) line += ch;
    }
    std::lock_guard lock(inbox->mutex);
    inbox->closed = true;
}
void ack(std::uint64_t id, std::string_view value) {
    std::cout << "ACK\t2\t" << id << '\t' << value << std::endl;
}
void status(Platform& backend, const WindowState& game, bool shown, double frame_ms,
    std::size_t fps, std::string_view reason, bool key_ok) {
    std::cout << "STATUS\t2\t" << game.detected << '\t' << game.focused << '\t' << game.minimized
        << '\t' << shown << '\t' << game.instance << '\t' << game.started_ms << '\t' << frame_ms << '\t' << fps << '\t'
        << backend.memory_mib() << '\t' << reason << '\t' << key_ok << std::endl;
}
std::uint64_t wall_ms() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::system_clock::now().time_since_epoch()).count();
}
void vr_status(const spatial::Status& state) {
    std::cout << "VRSTATUS\t2\t" << state.reason << '\t' << state.headset << '\t' << state.tracking
        << '\t' << state.dashboard << '\t' << state.game_scene << '\t' << state.visible << '\t'
        << state.calibrated << '\t' << state.upload_ms << '\t' << state.uploads << '\t' << state.mirror_reason << std::endl;
}
int self_test() {
    Frame frame;
    Fields good("1\t1\t0\t0\t-1\tCtrl+Shift+F11\t0"), unknown("1\t2\t0\t0\t-1\t\t0"),
        injected("1\t1\t0\t0\t-1\tCtrl+Shift+F99\t0"), trailing("1\t1\t0\t0\t-1\t\t0\t"),
        offscreen("1\t1\t0\t0\t-1\t\t1\t.9\t.1\t.2\t.1\t.016\t.001\t0\t1\t1\t1\t0\tTitle\t0");
    const auto artwork = decode_artwork("AQABAAAAAP//");
    const auto overfilled = decode_artwork("AQABAAEAAP///////w==");
    return !(artwork && artwork->width == 1 && artwork->pixels[3] == 255 && !overfilled
        && !decode_artwork("AQABAP//") && !decode_artwork("AQABAAAAAP/!")
        && parse_frame(good, frame) && frame.test && frame.visible
        && !parse_frame(unknown, frame) && !parse_frame(injected, frame)
        && !parse_frame(trailing, frame) && !parse_frame(offscreen, frame));
}
}

int main(int argc, char** argv) {
    if (argc == 2 && std::string_view(argv[1]) == "--self-test") return self_test();
    if (argc == 2 && std::string_view(argv[1]) == "--vr-probe") {
        auto runtime = spatial::openvr();
        const auto state = runtime->poll();
        std::cout << state.reason << '\n';
        return 0;
    }
    if (argc != 2 || std::string_view(argv[1]) != "--managed") return 64;
    auto& backend = platform();
    std::string error;
    if (!backend.initialize(error)) {
        std::cout << "ERROR\t2\t" << error << std::endl;
        return 1;
    }
    std::cout << "READY\t2\t" << backend.name() << std::endl;
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);
    auto inbox = std::make_shared<Inbox>();
    std::thread(read_messages, inbox).detach();
    Frame active;
    spatial::Renderer spatial_renderer(spatial::openvr());
    spatial::Settings headset;
    spatial::Status previous_vr{};
    bool vr_visible{};
    bool frame_ready{};
    std::vector<Card> previous_cards;
    Bounds previous_bounds{};
    std::string hotkey;
    std::uint64_t last_id{};
    bool shown{}, key_pressed{}, emergency_latched{}, key_ok{true};
    auto apply_emergency = [&](bool hide) {
        emergency_latched = hide;
        active.visible = false;
        vr_visible = false;
        if (hide) {
            backend.hide();
            spatial_renderer.cancel_mirror();
            spatial_renderer.hide();
            shown = false;
        }
    };
    double frame_ms{};
    std::deque<Clock::time_point> draws;
    auto last_heartbeat = Clock::now(), last_report = Clock::time_point{};
    while (true) {
        std::deque<std::string> messages;
        {
            std::lock_guard lock(inbox->mutex);
            if (inbox->closed) break;
            messages.swap(inbox->messages);
        }
        for (const auto& message : messages) {
            Fields fields(message);
            if (fields.take() != "HUD") {
                ack(0, "invalid envelope");
                continue;
            }
            auto version = fields.take();
            std::uint64_t id{};
            if (!fields.read(id) || id == 0 || id <= last_id) {
                ack(id, "invalid identifier");
                continue;
            }
            if (version != "2") {
                ack(id, "unsupported protocol version");
                continue;
            }
            auto type = fields.take();
            spatial::Mirror mirror{};
            if (type == "Mirror") {
                auto& p = mirror.placement;
                if (!fields.read(mirror.window) || !fields.read(mirror.owner)
                    || !fields.read(mirror.session) || !fields.read(mirror.gate) || mirror.gate > 2
                    || !fields.read(mirror.command) || !fields.flag(mirror.show)
                    || !fields.read(mirror.key) || mirror.key > 12 || !fields.flag(mirror.alongside)
                    || !fields.read(p.x) || !range(p.x, -5, 5)
                    || !fields.read(p.y) || !range(p.y, -5, 5)
                    || !fields.read(p.z) || !range(p.z, -5, 5)
                    || !fields.read(p.yaw) || !range(p.yaw, -180, 180)
                    || !fields.read(p.pitch) || !range(p.pitch, -180, 180)
                    || !fields.read(p.roll) || !range(p.roll, -180, 180)
                    || !fields.read(p.width) || !range(p.width, .1, 5)
                    || !fields.read(p.opacity) || !range(p.opacity, .05, 1)) {
                    ack(id, "invalid mirror");
                    continue;
                }
                type = fields.take();
            }
            if (type == "Stop" && fields.complete()) {
                backend.hide();
                spatial_renderer.hide();
                ack(id, "ok");
                return 0;
            }
            if (type == "Emergency") {
                bool hide{};
                if (!fields.flag(hide) || !fields.complete()) {
                    ack(id, "invalid emergency state");
                    continue;
                }
                apply_emergency(hide);
                last_id = id;
                last_heartbeat = Clock::now();
                ack(id, "ok");
                continue;
            }
            if ((type == "Gate" || type == "VrGate") && frame_ready) {
                bool visible{};
                bool headset_visible{};
                std::uint64_t expected{};
                if (!fields.flag(visible) || (type == "VrGate" && !fields.flag(headset_visible))
                    || !fields.read(expected) || !fields.complete()) {
                    ack(id, "invalid visibility gate");
                    continue;
                }
                headset.mirror = mirror;
                active.visible = visible;
                vr_visible = headset_visible;
                active.expected_start = expected;
                last_id = id;
                last_heartbeat = Clock::now();
                ack(id, "ok");
                continue;
            }
            Frame next;
            spatial::Settings next_headset;
            bool next_vr_visible{};
            const bool spatial = type == "VrFrame";
            if ((type != "Frame" && !spatial)
                || (spatial && !parse_spatial(fields, next_headset, next_vr_visible))
                || !parse_frame(fields, next, spatial)) {
                ack(id, "invalid command or payload");
                continue;
            }
            last_id = id;
            last_heartbeat = Clock::now();
            for (auto& card : next.cards) {
                if (!card.expires_at || !card.artwork) continue;
                const auto previous = std::find_if(active.cards.begin(), active.cards.end(), [&](const Card& old) {
                    return old.title == card.title && old.expires_at == card.expires_at;
                });
                card.appeared_at = previous == active.cards.end() ? wall_ms() : previous->appeared_at;
            }
            active = std::move(next);
            headset = next_headset;
            headset.mirror = mirror;
            vr_visible = next_vr_visible;
            frame_ready = true;
            if (active.hotkey != hotkey) {
                hotkey = active.hotkey;
                key_ok = backend.hotkey(hotkey);
            }
            ack(id, "ok");
        }

        if (!backend.pump(key_pressed)) break;
        if (key_pressed) {
            apply_emergency(true);
            key_pressed = false;
            std::cout << "EMERGENCY\t2" << std::endl;
        }
        const auto now = Clock::now();
        if (now - last_heartbeat > 1600ms) break;
        const auto game = backend.game();
        const auto target = active.test ? backend.demo(active.monitor) : game;
        const auto millis = wall_ms();
        std::vector<spatial::Content> vr_cards;
        if (vr_visible && !emergency_latched) {
            for (const auto& card : active.cards) {
                if (card.spatial_slot >= 0 && (!card.expires_at || card.expires_at > millis)) {
                    vr_cards.push_back({static_cast<spatial::Slot>(card.spatial_slot), card.artwork});
                }
            }
        }
        const bool vr_session = game.detected && !game.minimized && active.expected_start
            && active.expected_start == game.started_ms;
        auto settings = headset;
        if (emergency_latched || active.test || !game.detected || !active.expected_start
            || active.expected_start != game.started_ms) settings.mirror.gate = 0;
        else if (game.minimized && settings.mirror.gate) settings.mirror.gate = 1;
        if (backend.mirror_key(settings.mirror.key)) spatial_renderer.toggle_mirror();
        auto vr = spatial_renderer.tick(settings, vr_cards,
            vr_visible && !emergency_latched && (active.test || vr_session), active.test, game.pid);
        if (settings.mirror.key && !backend.mirror_key_ready()) vr.mirror_reason = "mirror-key-busy";
        if (vr != previous_vr) {
            vr_status(vr);
            previous_vr = vr;
        }
        const bool eligible = spatial::desktop_allowed(headset.target, vr.game_scene, active.test)
            && active.visible && !emergency_latched && target.detected && !target.minimized &&
            (active.test || (active.expected_start && active.expected_start == target.started_ms)) &&
            (target.focused || active.allow_inactive) && target.bounds.width > 0 && target.bounds.height > 0;
        std::vector<Card> visible_cards;
        if (eligible) {
            visible_cards.reserve(active.cards.size());
            for (const auto& source : active.cards) {
                if (source.expires_at && source.expires_at <= millis) continue;
                auto& card = visible_cards.emplace_back(source);
                if (!card.expires_at || !card.artwork) continue;
                const auto elapsed = millis > card.appeared_at ? millis - card.appeared_at : 0;
                const auto in = std::min(elapsed / 20, std::uint64_t{8});
                const auto out = (std::min(card.expires_at - millis, std::uint64_t{240}) + 19) / 20;
                card.animation_opacity = std::min(in / 8.f, out / 12.f);
            }
        }
        if (eligible && !visible_cards.empty()) {
            if (!shown || previous_bounds != target.bounds || previous_cards != visible_cards) {
                const auto before = Clock::now();
                if (!backend.draw(target.bounds, visible_cards)) {
                    backend.hide();
                    std::cout << "ERROR\t2\tRenderer lost the composition surface" << std::endl;
                    return 2;
                }
                frame_ms = std::chrono::duration<double, std::milli>(Clock::now() - before).count();
                draws.push_back(now);
                previous_bounds = target.bounds;
                previous_cards = std::move(visible_cards);
                shown = true;
            }
        } else if (shown) {
            backend.hide();
            shown = false;
        }
        while (!draws.empty() && now - draws.front() >= 1s) draws.pop_front();
        if (now - last_report >= 80ms) {
            const auto reason = shown ? "rendering" : !active.visible || emergency_latched ? "parent-suppressed"
                : !target.detected ? "game-not-running" : target.minimized ? "game-minimized"
                : !target.focused && !active.allow_inactive ? "game-inactive"
                : !eligible ? "client-unavailable" : "empty-scene";
            status(backend, game, shown, frame_ms, draws.size(), reason, key_ok);
            last_report = now;
        }
        std::this_thread::sleep_for(headset.mirror.window && vr.visible ? 8ms : shown ? 16ms : 40ms);
    }
    backend.hide();
    spatial_renderer.hide();
}
