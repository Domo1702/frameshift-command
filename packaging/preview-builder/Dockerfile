# Builds the combined Preview installers for Linux (deb, rpm, AppImage) and Windows (NSIS) from one Linux image.
# Run it through `npm run desktop:preview:container`; see docs/PREVIEW-BUILDER.md.
#
# WHY Ubuntu 22.04: Linux packages only start on systems whose glibc is at least as new as the build's (2.35 here),
# so an older base reaches more tester distributions (Debian 12, Ubuntu 22.04, Mint 21).
#
# The image contains the Microsoft CRT and Windows SDK downloaded by xwin under Microsoft's licence. Build it locally;
# never push it to a public registry.
FROM ubuntu:22.04

ARG DEBIAN_FRONTEND=noninteractive
ARG LLVM_VERSION=20
ARG NODE_MAJOR=24

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl gnupg git build-essential cmake ninja-build file pkg-config xz-utils \
      libssl-dev libdbus-1-dev libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev \
      libxdo-dev patchelf libfuse2 rpm \
      libgl1-mesa-dev libx11-dev libxext-dev libxrender-dev libxrandr-dev xfonts-base \
      scons zlib1g-dev unzip \
    && rm -rf /var/lib/apt/lists/*

# WHY: the MSVC standard library headers that xwin downloads need a recent Clang; 22.04 ships Clang 14.
RUN curl -fsSL https://apt.llvm.org/llvm-snapshot.gpg.key | gpg --dearmor -o /usr/share/keyrings/llvm.gpg \
    && echo "deb [signed-by=/usr/share/keyrings/llvm.gpg] http://apt.llvm.org/jammy/ llvm-toolchain-jammy-${LLVM_VERSION} main" \
      > /etc/apt/sources.list.d/llvm.list \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /usr/share/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/usr/share/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
      > /etc/apt/sources.list.d/nodesource.list \
    && apt-get update && apt-get install -y --no-install-recommends \
      clang-${LLVM_VERSION} lld-${LLVM_VERSION} llvm-${LLVM_VERSION} nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && ln -s clang /usr/lib/llvm-${LLVM_VERSION}/bin/clang-cl

# WHY: Tauri's installer script needs NSIS 3.09 or later; 22.04 packages 3.08. This builds only makensis, as the NSIS
# manual describes for POSIX hosts, and takes the Windows stubs, plug-ins and headers from the official release.
ARG NSIS_VERSION=3.11
ARG NSIS_SOURCE_SHA256=19e72062676ebdc67c11dc032ba80b979cdbffd3886c60b04bb442cdd401ff4b
ARG NSIS_RELEASE_SHA256=c7d27f780ddb6cffb4730138cd1591e841f4b7edb155856901cdf5f214394fa1
RUN cd /tmp \
    && curl -fsSL -o nsis-src.tar.bz2 "https://downloads.sourceforge.net/project/nsis/NSIS%203/${NSIS_VERSION}/nsis-${NSIS_VERSION}-src.tar.bz2" \
    && curl -fsSL -o nsis.zip "https://downloads.sourceforge.net/project/nsis/NSIS%203/${NSIS_VERSION}/nsis-${NSIS_VERSION}.zip" \
    && echo "${NSIS_SOURCE_SHA256}  nsis-src.tar.bz2" | sha256sum --check \
    && echo "${NSIS_RELEASE_SHA256}  nsis.zip" | sha256sum --check \
    && tar xjf nsis-src.tar.bz2 \
    && unzip -q nsis.zip -d /opt && mv /opt/nsis-${NSIS_VERSION} /opt/nsis \
    && cd nsis-${NSIS_VERSION}-src \
    && scons -s SKIPSTUBS=all SKIPPLUGINS=all SKIPUTILS=all SKIPMISC=all NSIS_CONFIG_CONST_DATA_PATH=no \
      VERSION=${NSIS_VERSION} PREFIX=/tmp/nsis-build install-compiler \
    && install -m 755 /tmp/nsis-build/makensis /opt/nsis/Bin/makensis \
    && ln -s /opt/nsis/Bin/makensis /usr/local/bin/makensis \
    && rm -rf /tmp/nsis*

ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:/usr/lib/llvm-${LLVM_VERSION}/bin:$PATH
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --no-modify-path --profile minimal \
      --default-toolchain stable --target x86_64-pc-windows-msvc \
    && cargo install xwin --locked --version 0.10.0 \
    && xwin --accept-license --cache-dir /tmp/xwin-cache splat --output /opt/xwin \
    && rm -rf /tmp/xwin-cache /usr/local/cargo/registry

# Rust and the cc crate (SQLite, ring) target Windows with clang-cl, lld-link and the xwin CRT and SDK.
ENV XWIN_INCLUDES="/imsvc/opt/xwin/crt/include /imsvc/opt/xwin/sdk/include/ucrt /imsvc/opt/xwin/sdk/include/um /imsvc/opt/xwin/sdk/include/shared"
ENV CC_x86_64_pc_windows_msvc=clang-cl \
    CXX_x86_64_pc_windows_msvc=clang-cl \
    AR_x86_64_pc_windows_msvc=llvm-lib \
    CFLAGS_x86_64_pc_windows_msvc="--target=x86_64-pc-windows-msvc -Wno-unused-command-line-argument ${XWIN_INCLUDES}" \
    CXXFLAGS_x86_64_pc_windows_msvc="--target=x86_64-pc-windows-msvc -Wno-unused-command-line-argument ${XWIN_INCLUDES}" \
    CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=lld-link \
    CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_RUSTFLAGS="-Lnative=/opt/xwin/crt/lib/x86_64 -Lnative=/opt/xwin/sdk/lib/um/x86_64 -Lnative=/opt/xwin/sdk/lib/ucrt/x86_64"

# WHY: containers have no FUSE to mount the AppImage tools, and linuxdeploy's bundled strip rejects current
# binaries; the GitHub combined-preview job sets the same two variables.
ENV APPIMAGE_EXTRACT_AND_RUN=1 \
    NO_STRIP=1

COPY windows-clang-cl.cmake build.sh /opt/preview-builder/
RUN git config --system --add safe.directory '*'

ENTRYPOINT ["bash", "/opt/preview-builder/build.sh"]
