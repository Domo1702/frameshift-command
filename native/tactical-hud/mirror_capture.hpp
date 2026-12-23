#pragma once
#include "vr.hpp"
#include <chrono>
#include "openvr.h"

namespace spatial {
class CaptureMirror {
    struct Session;
    bool initialized_{};
    std::chrono::steady_clock::time_point retry_{};
    std::unique_ptr<Session> live_;
public:
    CaptureMirror();
    ~CaptureMirror();
    void stop();
    std::string_view present(const Mirror&, const Transform&, vr::IVRSystem&, vr::IVROverlay&);
};
}
