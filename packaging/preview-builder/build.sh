#!/usr/bin/env bash
# Runs inside the preview builder image. Clones the mounted repository at one commit, builds the requested
# Preview installers and copies them, with SHA-256 checksums, to /out. The commit may be a working tree snapshot
# that no branch points to; it is fetched by ID.
#   build.sh <commit> <linux|windows|all>
set -euo pipefail

commit="$1"
platforms="$2"
case "$platforms" in
  linux | windows | all) ;;
  *) echo "Unknown platform '$platforms': use linux, windows or all." >&2; exit 2 ;;
esac

main() {
  # WHY: a fresh clone builds exactly the named commit (AGENTS.md) and keeps the host's node_modules, which may hold
  # Windows binaries, out of the build.
  git clone --quiet --no-hardlinks /src /work
  git -C /work fetch --quiet origin "$commit"
  git -C /work checkout --quiet --detach "$commit"
  cd /work
  npm ci --no-audit --no-fund
  if [[ "$platforms" != windows ]]; then build_linux; fi
  if [[ "$platforms" != linux ]]; then build_windows; fi
  cd /out
  shopt -s nullglob
  local installers=(*.deb *.rpm *.AppImage *.exe)
  sha256sum -- "${installers[@]}" > SHA256SUMS.txt
  chown -R "$(stat -c %u:%g /src)" /out
  echo "Installers for $commit are in the delivery folder:"
  cat SHA256SUMS.txt
}

build_linux() {
  local bundle="$CARGO_TARGET_DIR/release/bundle"
  # WHY: the target directory is a cache kept between builds; earlier versions' installers must not be delivered.
  rm -rf "$bundle"
  node scripts/build-preview-linux.mjs --all-bundles
  cp "$bundle"/deb/*.deb "$bundle"/rpm/*.rpm "$bundle"/appimage/*.AppImage /out/
}

build_windows() {
  local bundle="$CARGO_TARGET_DIR/x86_64-pc-windows-msvc/release/bundle"
  rm -rf "$bundle"
  node scripts/build-tactical-hud.mjs --windows-toolchain /opt/preview-builder/windows-clang-cl.cmake
  # WHY: the Preview configuration's beforeBuildCommand would rebuild the HUD helper for Linux, the host platform.
  npm exec tauri -- build --target x86_64-pc-windows-msvc --features preview --ci \
    --config src-tauri/tauri.preview.conf.json \
    --config '{"build":{"beforeBuildCommand":"npm run build:preview"}}'
  cp "$bundle"/nsis/*-setup.exe /out/
}

main
