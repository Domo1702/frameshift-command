#pragma once
#include "artwork.hpp"
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

struct Bounds {
    int x{}, y{}, width{}, height{};
    bool operator==(const Bounds&) const = default;
};
struct WindowState {
    Bounds bounds;
    bool detected{}, focused{}, minimized{};
    std::uint64_t instance{}, started_ms{};
    std::uint32_t pid{};
};
struct Card {
    double x{}, y{}, width{}, height{}; // fractions of the tracked client rectangle
    double font{}, border{}, glow{};    // fractions of client height, except glow [0,1]
    std::uint32_t accent{}, text{}, background{}; // RRGGBBAA
    std::uint64_t expires_at{};
    std::uint64_t appeared_at{}; // renderer-local animation state
    float animation_opacity{1.f};
    std::string title;
    std::vector<std::string> lines;
    std::shared_ptr<const Artwork> artwork;
    int spatial_slot{-1};
    bool operator==(const Card&) const = default;
};
struct Frame {
    bool test{};
    bool visible{};
    bool allow_inactive{};
    std::uint64_t expected_start{};
    int monitor{-1};
    std::string hotkey;
    std::vector<Card> cards;
};
class Platform {
public:
    virtual ~Platform() = default;
    virtual const char* name() const = 0;
    virtual bool initialize(std::string& error) = 0;
    virtual WindowState game() = 0;
    virtual WindowState demo(int monitor) = 0;
    virtual bool draw(const Bounds& bounds, const std::vector<Card>& cards) = 0;
    virtual void hide() = 0;
    virtual bool hotkey(const std::string& binding) = 0;
    virtual bool mirror_key(unsigned) { return false; }
    virtual bool mirror_key_ready() const { return true; }
    virtual bool pump(bool& emergency) = 0;
    virtual unsigned long memory_mib() const = 0;
};
Platform& platform();
