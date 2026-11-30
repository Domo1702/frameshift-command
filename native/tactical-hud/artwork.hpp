#pragma once
#include <algorithm>
#include <cstdint>
#include <vector>

// The shared cockpit painter sends premultiplied BGRA. Both native compositors only scale and blend it.
struct Artwork {
    unsigned width{}, height{};
    std::vector<std::uint8_t> pixels;
};
struct ArtRect {
    float left{}, top{}, right{}, bottom{};
};
inline ArtRect fit_art(const Artwork& artwork, float x, float y, float width, float height) {
    const float scale = std::min(width / artwork.width, height / artwork.height);
    const float w = artwork.width * scale, h = artwork.height * scale;
    const float left = x + (width - w) / 2, top = y + (height - h) / 2;
    return {left, top, left + w, top + h};
}
