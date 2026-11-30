#include "artwork.hpp"
#include <memory>
#include <string_view>

namespace {
int digit(unsigned char byte) {
    if (byte >= 'A' && byte <= 'Z') return byte - 'A';
    if (byte >= 'a' && byte <= 'z') return byte - 'a' + 26;
    if (byte >= '0' && byte <= '9') return byte - '0' + 52;
    if (byte == '+') return 62;
    if (byte == '/') return 63;
    return -1;
}
bool unpack_base64(std::string_view text, std::vector<std::uint8_t>& bytes) {
    if (text.empty() || text.size() % 4 || text.size() > 2 * 1024 * 1024) return false;
    bytes.reserve(text.size() / 4 * 3);
    const auto padded = text.size();
    if (text.ends_with('=')) text.remove_suffix(1);
    if (text.ends_with('=')) text.remove_suffix(1);
    const auto padding = padded - text.size();
    if (text.size() % 4 == 1 || (padding && padding != 4 - text.size() % 4)) return false;
    unsigned pending{}, bits{};
    for (const auto byte : text) {
        auto d = digit(byte);
        if (d < 0) return false;
        pending = pending << 6 | static_cast<unsigned>(d);
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push_back(static_cast<std::uint8_t>(pending >> bits));
            pending &= (1 << bits) - 1;
        }
    }
    return pending == 0;
}
}

std::shared_ptr<const Artwork> decode_artwork(std::string_view texture) {
    std::vector<std::uint8_t> bytes;
    if (!unpack_base64(texture, bytes) || bytes.size() < 9) return {};
    const unsigned width = bytes[0] | (static_cast<unsigned>(bytes[1]) << 8);
    const unsigned height = bytes[2] | (static_cast<unsigned>(bytes[3]) << 8);
    const std::size_t area = static_cast<std::size_t>(width) * height;
    if (!width || !height || width > 1672 || height > 512 || area > 420000) return {};
    auto output = std::make_shared<Artwork>();
    output->width = width;
    output->height = height;
    output->pixels.resize(area * 4);
    std::size_t target = 0;
    for (std::size_t source = 4; source < bytes.size();) {
        const auto packet = bytes[source++];
        const bool repeat = (packet & 128) != 0;
        const auto count = static_cast<std::size_t>((packet & 127) + 1);
        const auto length = (repeat ? 1 : count) * 4;
        if (length > bytes.size() - source || count * 4 > output->pixels.size() - target) return {};
        if (repeat) {
            for (std::size_t i = 0; i < count; ++i)
                std::copy_n(bytes.data() + source, 4, output->pixels.data() + target + i * 4);
        } else {
            std::copy_n(bytes.data() + source, length, output->pixels.data() + target);
        }
        source += length;
        target += count * 4;
    }
    return target == output->pixels.size() ? output : nullptr;
}
