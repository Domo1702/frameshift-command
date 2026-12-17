#include "platform.hpp"
#include <GL/gl.h>
#include <GL/glx.h>
#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <X11/keysym.h>
#include <X11/extensions/Xrandr.h>
#include <X11/extensions/Xrender.h>
#include <X11/extensions/shape.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdlib>
#include <fstream>
#include <map>
#include <sstream>
#include <string_view>
#include <unistd.h>

namespace {
using Clock = std::chrono::steady_clock;
int x_error{};
int capture_x_error(Display*, XErrorEvent* error) { x_error = error->error_code; return 0; }

std::string lower(std::string value) {
    for (auto& c : value) if (c >= 'A' && c <= 'Z') c = static_cast<char>(c + ('a' - 'A'));
    return value;
}
void rgba(std::uint32_t value, float factor = 1) {
    const float alpha = (value & 255) / 255.f * factor;
    glColor4f((value >> 24) / 255.f * alpha, ((value >> 16) & 255) / 255.f * alpha,
        ((value >> 8) & 255) / 255.f * alpha, alpha);
}

class X11Backend final : public Platform {
    Display* display_{};
    int screen_{};
    Window root_{}, overlay_{}, target_{};
    Colormap colors_{};
    GLXContext gl_{};
    GLXWindow drawable_{};
    std::map<int, GLuint> fonts_;
    Clock::time_point last_search_{};
    Bounds bounds_{};
    bool shown_{};
    KeyCode key_{};
    unsigned numlock_{};
    unsigned long game_pid_{};
    std::uint64_t game_started_{};
    Atom clients_{}, focused_{}, pid_{}, name_{}, compositor_{}, state_{}, hidden_{};

    std::vector<unsigned long> numbers(Window window, Atom property, Atom type, long max) const {
        Atom actual{};
        int format{};
        unsigned long count{}, after{};
        unsigned char* data{};
        std::vector<unsigned long> result;
        if (XGetWindowProperty(display_, window, property, 0, max, False, type,
            &actual, &format, &count, &after, &data) == Success && actual == type && format == 32 && data) {
            auto first = reinterpret_cast<unsigned long*>(data);
            result.assign(first, first + count);
        }
        if (data) XFree(data);
        return result;
    }
    std::string title(Window window, Atom property) const {
        Atom actual{};
        int format{};
        unsigned long count{}, after{};
        unsigned char* data{};
        std::string value;
        if (XGetWindowProperty(display_, window, property, 0, 256, False, AnyPropertyType,
            &actual, &format, &count, &after, &data) == Success && format == 8 && data) {
            value.assign(reinterpret_cast<const char*>(data), count);
        }
        if (data) XFree(data);
        return value;
    }
    static std::uint64_t process_start(unsigned long pid) {
        static const auto boot = [] {
            std::ifstream stat("/proc/stat");
            std::string line;
            while (std::getline(stat, line))
                if (line.starts_with("btime ")) return std::stoull(line.substr(6));
            return 0ULL;
        }();
        const auto clocks = sysconf(_SC_CLK_TCK);
        if (!pid || !boot || clocks <= 0) return 0;
        std::ifstream stat("/proc/" + std::to_string(pid) + "/stat");
        std::string line, field;
        std::getline(stat, line);
        const auto end = line.rfind(')');
        if (end == std::string::npos) return 0;
        std::istringstream fields(line.substr(end + 1));
        for (int i = 3; i < 22; ++i) if (!(fields >> field)) return 0;
        std::uint64_t ticks{};
        if (!(fields >> ticks)) return 0;
        return boot * 1000 + ticks * 1000 / static_cast<unsigned long>(clocks);
    }
    Window active_window() const {
        const auto values = numbers(root_, focused_, XA_WINDOW, 1);
        if (!values.empty()) return values.front();
        Window focus{};
        int revert{};
        XGetInputFocus(display_, &focus, &revert);
        return focus;
    }
    bool matches(Window window) const {
        if (window == overlay_) return false;
        XClassHint hint{};
        std::string class_name, instance;
        if (XGetClassHint(display_, window, &hint)) {
            if (hint.res_class) { class_name = lower(hint.res_class); XFree(hint.res_class); }
            if (hint.res_name) { instance = lower(hint.res_name); XFree(hint.res_name); }
        }
        const auto elite_class = [](const std::string& value) {
            return value == "elitedangerous64.exe" || value == "elitedangerous64" || value == "elite dangerous";
        };
        if (elite_class(class_name) || elite_class(instance)) return true;
        auto name = lower(title(window, name_));
        if (name.empty()) name = lower(title(window, XA_WM_NAME));
        // The game's window is titled "Elite - Dangerous (CLIENT)"; the launcher ("Elite Launcher") shares the Steam
        // class, so the title is what tells them apart.
        const bool game_title = name == "elite - dangerous" || name == "elite dangerous" ||
            name.rfind("elite - dangerous (", 0) == 0;
        if (!game_title) return false;
        if (instance == "steam_app_359320" || class_name == "steam_app_359320") return true;
        const auto pids = numbers(window, pid_, XA_CARDINAL, 1);
        if (pids.empty() || pids.front() == 0) return false;
        std::ifstream process("/proc/" + std::to_string(pids.front()) + "/comm");
        std::string process_name;
        return std::getline(process, process_name) &&
            (elite_class(lower(process_name)) || lower(process_name) == "elitedangerous6");
    }
    void discover(Window focus) {
        target_ = 0;
        if (focus > 1 && matches(focus)) { target_ = focus; return; }
        auto clients = numbers(root_, clients_, XA_WINDOW, 2048);
        if (clients.empty()) {
            Window parent{}, root{}, *children{};
            unsigned count{};
            if (XQueryTree(display_, root_, &root, &parent, &children, &count) && children) {
                clients.assign(children, children + count);
                XFree(children);
            }
        }
        for (auto it = clients.rbegin(); it != clients.rend(); ++it) {
            if (matches(*it)) { target_ = *it; return; }
        }
    }
    GLuint font(int pixels) {
        pixels = std::clamp(pixels, 8, 28);
        if (auto found = fonts_.find(pixels); found != fonts_.end()) return found->second;
        const auto pattern = "-*-fixed-*-r-normal--" + std::to_string(pixels) + "-*-*-*-*-*-iso8859-1";
        auto* metrics = XLoadQueryFont(display_, pattern.c_str());
        if (!metrics) metrics = XLoadQueryFont(display_, "fixed");
        if (!metrics) return 0;
        const GLuint lists = glGenLists(128);
        if (lists) glXUseXFont(metrics->fid, 32, 95, static_cast<int>(lists + 32));
        XFreeFont(display_, metrics);
        fonts_[pixels] = lists;
        return lists;
    }
    void print(GLuint base, float x, float y, std::string_view value) {
        if (!base) return;
        std::string run;
        for (unsigned char c : value) {
            if (c < 128) run.push_back(static_cast<char>(c));
            else if (c >= 192) run.push_back('?');
        }
        glRasterPos2f(x, y);
        glListBase(base);
        glCallLists(static_cast<GLsizei>(run.size()), GL_UNSIGNED_BYTE, run.data());
    }
    void paint(const Card& card, const Bounds& size) {
        const float x = card.x * size.width, y = card.y * size.height;
        const float w = card.width * size.width, h = card.height * size.height;
        if (card.artwork) {
            const auto& art = *card.artwork;
            const auto rect = fit_art(art, x, y, w, h);
            GLuint texture{};
            glGenTextures(1, &texture);
            glBindTexture(GL_TEXTURE_2D, texture);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
            glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, art.width, art.height, 0, GL_BGRA, GL_UNSIGNED_BYTE, art.pixels.data());
            glEnable(GL_TEXTURE_2D);
            const auto opacity = card.animation_opacity;
            glColor4f(opacity, opacity, opacity, opacity);
            glBegin(GL_QUADS);
            glTexCoord2f(0, 0); glVertex2f(rect.left, rect.top);
            glTexCoord2f(1, 0); glVertex2f(rect.right, rect.top);
            glTexCoord2f(1, 1); glVertex2f(rect.right, rect.bottom);
            glTexCoord2f(0, 1); glVertex2f(rect.left, rect.bottom);
            glEnd();
            glDisable(GL_TEXTURE_2D);
            glDeleteTextures(1, &texture);
            return;
        }
        const float cut = std::min({w / 8, h / 4, 9.f * size.height / 1080.f});
        const std::array<std::array<float, 2>, 8> points{{{x + cut, y}, {x + w - cut, y},
            {x + w, y + cut}, {x + w, y + h - cut}, {x + w - cut, y + h},
            {x + cut, y + h}, {x, y + h - cut}, {x, y + cut}}};
        const auto polygon = [&points](GLenum kind) {
            glBegin(kind);
            for (const auto& point : points) glVertex2fv(point.data());
            glEnd();
        };
        const float line = card.border * size.height;
        if (card.glow > 0) {
            rgba(card.accent, card.glow * .24f);
            glLineWidth(line + 5.f * size.height / 1080.f);
            polygon(GL_LINE_LOOP);
        }
        rgba(card.background);
        polygon(GL_POLYGON);
        rgba(card.accent);
        glLineWidth(std::max(1.f, line));
        polygon(GL_LINE_LOOP);
        const float inset = std::min(w / 10, cut + 1);
        const float row = std::min(static_cast<float>(card.font * size.height * 1.3),
            (h - 2 * inset) / (card.lines.size() + 1));
        if (row < 8) return;
        const auto base = font(static_cast<int>(std::min(row, static_cast<float>(card.font * size.height))));
        glEnable(GL_SCISSOR_TEST);
        glScissor(x + inset, size.height - y - h, std::max(0.f, w - 2 * inset), h);
        rgba(card.accent);
        print(base, x + inset, y + inset + row * .8f, card.title);
        rgba(card.text);
        for (std::size_t i = 0; i < card.lines.size(); ++i)
            print(base, x + inset, y + inset + row * (1.8f + static_cast<float>(i)), card.lines[i]);
        glDisable(GL_SCISSOR_TEST);
    }

public:
    ~X11Backend() override {
        if (!display_) return;
        if (gl_) {
            glXMakeCurrent(display_, None, nullptr);
            glXDestroyContext(display_, gl_);
        }
        if (drawable_) glXDestroyWindow(display_, drawable_);
        if (overlay_) XDestroyWindow(display_, overlay_);
        if (colors_) XFreeColormap(display_, colors_);
        XCloseDisplay(display_);
    }
    const char* name() const override { return "OpenGL/GLX/X11"; }
    bool initialize(std::string& error) override {
        // On a Wayland session the overlay runs through XWayland: the game (Proton/Wine) is normally an X11 window
        // there too, so both share one X server and the checks below apply unchanged. Experimental: focus while a
        // native Wayland window is active, and fullscreen stacking, depend on the compositor.
        const char* session = std::getenv("XDG_SESSION_TYPE");
        const bool wayland =
            (session && std::string_view(session) == "wayland") || (!session && std::getenv("WAYLAND_DISPLAY"));
        display_ = XOpenDisplay(nullptr);
        if (!display_) {
            error = wayland ? "Wayland session without XWayland. Tactical HUD needs an X11 display."
                            : "No X11 display available";
            return false;
        }
        XSetErrorHandler(capture_x_error);
        screen_ = DefaultScreen(display_);
        root_ = RootWindow(display_, screen_);
        const auto manager = "_NET_WM_CM_S" + std::to_string(screen_);
        compositor_ = XInternAtom(display_, manager.c_str(), False);
        if (!XGetSelectionOwner(display_, compositor_)) { error = "No X11 compositor detected"; return false; }
        int major{}, minor{};
        if (!XShapeQueryVersion(display_, &major, &minor) || (major == 1 && minor < 1)) {
            error = "X11 Shape input regions unavailable"; return false;
        }
        const int options[] = {GLX_DRAWABLE_TYPE, GLX_WINDOW_BIT, GLX_RENDER_TYPE, GLX_RGBA_BIT,
            GLX_X_RENDERABLE, True, GLX_DOUBLEBUFFER, True, GLX_RED_SIZE, 8, GLX_GREEN_SIZE, 8,
            GLX_BLUE_SIZE, 8, GLX_ALPHA_SIZE, 8, None};
        int count{};
        GLXFBConfig* configs = glXChooseFBConfig(display_, screen_, options, &count);
        for (int i = 0; configs && i < count && !overlay_; ++i) {
            XVisualInfo* visual = glXGetVisualFromFBConfig(display_, configs[i]);
            if (!visual) continue;
            const auto* format = XRenderFindVisualFormat(display_, visual->visual);
            if (visual->depth == 32 && format && format->direct.alphaMask) {
                colors_ = XCreateColormap(display_, root_, visual->visual, AllocNone);
                XSetWindowAttributes attributes{};
                attributes.colormap = colors_;
                attributes.override_redirect = True;
                overlay_ = XCreateWindow(display_, root_, 0, 0, 1, 1, 0, visual->depth,
                    InputOutput, visual->visual, CWColormap | CWBorderPixel | CWBackPixel | CWOverrideRedirect, &attributes);
                drawable_ = glXCreateWindow(display_, configs[i], overlay_, nullptr);
                gl_ = glXCreateNewContext(display_, configs[i], GLX_RGBA_TYPE, nullptr, True);
            }
            XFree(visual);
        }
        if (configs) XFree(configs);
        if (!drawable_ || !gl_ || !glXIsDirect(display_, gl_)) {
            error = "Direct GLX context with a transparent RGBA visual unavailable";
            return false;
        }
        x_error = 0;
        XShapeCombineRectangles(display_, overlay_, ShapeInput, 0, 0, nullptr, 0, ShapeSet, Unsorted);
        XWMHints hints{};
        hints.flags = InputHint;
        hints.input = False;
        XSetWMHints(display_, overlay_, &hints);
        XStoreName(display_, overlay_, "FrameShift Tactical HUD");
        clients_ = XInternAtom(display_, "_NET_CLIENT_LIST_STACKING", False);
        focused_ = XInternAtom(display_, "_NET_ACTIVE_WINDOW", False);
        pid_ = XInternAtom(display_, "_NET_WM_PID", False);
        name_ = XInternAtom(display_, "_NET_WM_NAME", False);
        state_ = XInternAtom(display_, "_NET_WM_STATE", False);
        hidden_ = XInternAtom(display_, "_NET_WM_STATE_HIDDEN", False);
        const auto numlock = XKeysymToKeycode(display_, XK_Num_Lock);
        if (auto* modifiers = XGetModifierMapping(display_)) {
            for (int mod = 0; mod < 8; ++mod) {
                auto row = modifiers->modifiermap + mod * modifiers->max_keypermod;
                if (numlock && std::find(row, row + modifiers->max_keypermod, numlock) != row + modifiers->max_keypermod)
                    numlock_ = 1u << mod;
            }
            XFreeModifiermap(modifiers);
        }
        XSync(display_, False);
        if (x_error) { error = "X11 input transparency setup failed"; return false; }
        return true;
    }
    WindowState game() override {
        const auto focus = active_window();
        const auto now = Clock::now();
        if (now - last_search_ > std::chrono::milliseconds(450)) {
            discover(focus);
            last_search_ = now;
        }
        if (!target_) return {};
        XWindowAttributes attr{};
        if (!XGetWindowAttributes(display_, target_, &attr)) { target_ = 0; return {}; }
        const auto states = numbers(target_, state_, XA_ATOM, 32);
        const auto pids = numbers(target_, pid_, XA_CARDINAL, 1);
        const auto pid = pids.empty() ? 0 : pids.front();
        if (pid != game_pid_ || !game_started_) {
            game_pid_ = pid;
            game_started_ = process_start(pid);
        }
        WindowState result{{}, true, focus == target_, attr.map_state != IsViewable ||
            std::find(states.begin(), states.end(), hidden_) != states.end(), target_, game_started_,
            static_cast<std::uint32_t>(pid)};
        int x{}, y{};
        Window child{};
        if (!result.minimized && XTranslateCoordinates(display_, target_, root_, 0, 0, &x, &y, &child))
            result.bounds = {x, y, attr.width, attr.height};
        return result;
    }
    WindowState demo(int monitor) override {
        Bounds bounds{0, 0, DisplayWidth(display_, screen_), DisplayHeight(display_, screen_)};
        int major{}, minor{}, count{};
        if (XRRQueryVersion(display_, &major, &minor) && (major > 1 || (major == 1 && minor >= 5))) {
            auto* monitors = XRRGetMonitors(display_, root_, True, &count);
            if (monitors && count > 0) {
                int selected = 0;
                if (monitor >= 0 && monitor < count) selected = monitor;
                else for (int i = 0; i < count; ++i) if (monitors[i].primary) { selected = i; break; }
                const auto& output = monitors[selected];
                bounds = {output.x, output.y, output.width, output.height};
            }
            if (monitors) XRRFreeMonitors(monitors);
        }
        return {bounds, true, true, false, 0};
    }
    bool draw(const Bounds& bounds, const std::vector<Card>& cards) override {
        if (!XGetSelectionOwner(display_, compositor_)) return false;
        if (bounds != bounds_) {
            XMoveResizeWindow(display_, overlay_, bounds.x, bounds.y, bounds.width, bounds.height);
            bounds_ = bounds;
        }
        x_error = 0;
        if (!glXMakeContextCurrent(display_, drawable_, drawable_, gl_)) return false;
        glViewport(0, 0, bounds.width, bounds.height);
        glMatrixMode(GL_PROJECTION);
        glLoadIdentity();
        glOrtho(0, bounds.width, bounds.height, 0, -1, 1);
        glMatrixMode(GL_MODELVIEW);
        glLoadIdentity();
        glClearColor(0, 0, 0, 0);
        glClear(GL_COLOR_BUFFER_BIT);
        glEnable(GL_BLEND);
        glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
        for (const auto& card : cards) paint(card, bounds);
        glXSwapBuffers(display_, drawable_);
        if (!shown_) { XMapRaised(display_, overlay_); shown_ = true; }
        XSync(display_, False);
        return !x_error && glGetError() == GL_NO_ERROR;
    }
    void hide() override {
        if (shown_) { XUnmapWindow(display_, overlay_); XFlush(display_); }
        shown_ = false;
    }
    bool hotkey(const std::string& binding) override {
        if (key_) XUngrabKey(display_, key_, AnyModifier, root_);
        key_ = 0;
        if (binding.empty()) { XFlush(display_); return true; }
        key_ = XKeysymToKeycode(display_, XK_F1 + std::stoi(binding.substr(12)) - 1);
        if (!key_) return false;
        x_error = 0;
        for (auto flags : {0u, static_cast<unsigned>(LockMask), numlock_, numlock_ | LockMask})
            XGrabKey(display_, key_, ControlMask | ShiftMask | flags, root_, False, GrabModeAsync, GrabModeAsync);
        XSync(display_, False);
        if (!x_error) return true;
        XUngrabKey(display_, key_, AnyModifier, root_);
        key_ = 0;
        return false;
    }
    bool pump(bool& emergency) override {
        if (shown_ && !XGetSelectionOwner(display_, compositor_)) { hide(); return false; }
        while (XPending(display_)) {
            XEvent message{};
            XNextEvent(display_, &message);
            if (key_ && message.type == KeyPress && message.xkey.keycode == key_) emergency = true;
        }
        return true;
    }
    unsigned long memory_mib() const override {
        std::ifstream memory("/proc/self/statm");
        unsigned long total{}, resident{};
        const auto page = sysconf(_SC_PAGESIZE);
        return (memory >> total >> resident) && page > 0 ? resident * static_cast<unsigned long>(page) / 1048576 : 0;
    }
};
}
Platform& platform() {
    static X11Backend backend;
    return backend;
}
