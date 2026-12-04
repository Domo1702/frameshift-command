# Building Preview installers for testers

Two ways to make the combined Preview installers without owning both operating systems. Neither publishes anything:
the files go only to the people you hand them to.

The container is for intermediate builds. It builds whatever branch is checked out, uncommitted changes included, so
you can install a change and use it as a user would, then hand the installer to a particular tester (for example a
Windows build from a Linux machine) and get a confirmation or a bug report before committing and pushing. It is a
person's tool: agents do not run it (`AGENTS.md`), and its installers are never releases or updater builds. GitHub
Actions builds pushed commits.

| Route | Linux packages | Windows installer | Runs on |
| --- | --- | --- | --- |
| Preview builder container | native build | **cross-compiled (experimental)** | Linux with Docker or Podman, Windows with Docker Desktop |
| GitHub Actions on `2.0.0` | `Linux build` → `combined-preview` | `Windows Preview installer` | GitHub runners; artifacts kept 3 days |

## Preview builder container

```sh
npm run desktop:preview:container            # Linux deb, rpm, AppImage and Windows setup.exe
npm run desktop:preview:container -- linux   # Linux packages only
npm run desktop:preview:container -- windows # Windows installer only
```

The script builds the image from `packaging/preview-builder/` (the first run downloads several gigabytes and takes a
while; later runs reuse the cached layers), and builds the working tree of the current branch from a clean clone inside the container. With uncommitted
changes, the script first writes the working tree (tracked and new, not ignored, files) as a snapshot commit through a
temporary index; the branch, index and refs are untouched, and the container fetches the snapshot by ID. The
installers and `SHA256SUMS.txt` land in `.tools/preview/delivery/<version>-<commit>/`, or
`<version>-<commit>-wip-<snapshot>/` with uncommitted changes. The snapshot carries HEAD's dates, so the same working
tree always gives the same folder; `node scripts/build-preview-container.mjs --label` prints it, so another script can
find the build for what is on disk. New files are included unless git ignores them, so keep stray local files out of the
tree or ignored. Crate, npm and compile caches
live in the `frameshift-preview-cargo`, `frameshift-preview-npm` and `frameshift-preview-target` volumes; remove them
to start from scratch.

On Windows, install Docker Desktop with the WSL 2 back end and run the same command from the repository.

The image uses Ubuntu 22.04 on purpose: Linux packages need a glibc at least as new as the build's, so 22.04 (glibc
2.35) packages also start on Debian 12, Ubuntu 22.04 and Mint 21, where packages built on 24.04 would not.

### The cross-compiled Windows installer

The Windows build uses clang-cl and lld-link with Microsoft's CRT and Windows SDK, downloaded by
[xwin](https://github.com/Jake-Shadle/xwin) under Microsoft's licence when the image is built. Keep the image local;
never push it to a public registry. The Tactical HUD helper is cross-compiled with
`packaging/preview-builder/windows-clang-cl.cmake`.

The result has not been through a Windows build machine, so a Windows tester confirms each new kind of change before
the installer is shared widely: the installer runs, the app starts, the Tactical HUD appears and voice announcements
speak. If it fails on Windows, use the GitHub Windows job instead.

## GitHub Actions

Both jobs can be started by hand on `2.0.0`, from the Actions tab or with the commands below. The Windows job also
runs by itself on a push to `2.0.0` that changes the lockfiles, the Preview config or the workflow.

```sh
gh workflow run linux-build.yml --ref 2.0.0         # deb, rpm, AppImage, built on Ubuntu 22.04
gh workflow run windows-preview.yml --ref 2.0.0     # NSIS setup.exe, built natively on Windows
```

Download the artifacts from the run page (`gh run download <run-id>`). Only repository members can see them, and
GitHub deletes them after 3 days. Windows runner minutes on a private repository cost twice the Linux rate.

## Handing installers to testers

Post the installers with their checksum file. The installers are unsigned, so Windows SmartScreen asks testers to
confirm. They install the Preview identity `com.frameshift.command.preview`, which keeps its own data, leaves the
stable app untouched and never installs production updates (`PREVIEW.md`). Raise the version in
`src-tauri/tauri.preview.conf.json` for each round so testers can tell builds apart.
