# FrameShift Command workflow

The user requires stable and development source branches and one public distribution repository:

- `master`: approved stable private source.
- `2.0.0`: retained development history for the published 2.0.0 release.
- `2.0.1`: the active development branch for the next patch release, including outstanding fixes, branding and integration improvements.
- `2.1.0`: planned branch for the next major feature update, to be created when that work begins.
- `preview`: the existing shared Preview channel.
- `Domo1702/frameshift-command-releases`: public stable downloads/updater feed, not a third source branch.

Commit and push patch updates directly to `2.0.1` in reviewable commits. Run tests and builds on `2.0.1` or from a detached checkout of the exact commit being tested or packaged. The one exception is the Preview builder container (`npm run desktop:preview:container`, `docs/PREVIEW-BUILDER.md`): the user's own tool for intermediate installers of the working tree, uncommitted changes included, to try a change as a user would and hand it to a particular tester before committing or pushing. Agents do not run it, and its installers are never releases or updater builds. Creating a branch for a feature, update or build requires an explicit user request. Use the combined Preview application and data identity. Preserve existing Preview features when adding another feature.

Build the combined Preview through `scripts/build-preview.ps1` / `npm run desktop:preview`, using `src-tauri/tauri.preview.conf.json` and identity `com.frameshift.command.preview`. Legacy feature build scripts forward to this builder. Preview remains isolated from production data and production update installation.

Do not merge into `master`, change the production updater feed or publish a public release without the user's release authorisation. Read `docs/PREVIEW.md` for the current channel and acceptance details. Journal files must remain read-only.

## Local-first CI/CD

Before pushing, run the relevant local tooling gates; run the full suite for shared code or release candidates.
Use `scripts/verify-local.ps1` or the VS Code tasks on Windows. Do not dispatch cloud builds merely to verify routine
edits, or push repeatedly to use GitHub as a compiler. Use manual independent checks and installers for release
candidates on the exact revision; when dispatch is unavailable, use the explicit `[ci full]` and `[build preview]`
commit markers only when independent checks or an installer are needed. Preserve all existing package validation and explicit release authorization.
See `docs/LOCAL-FIRST-CI.md` for commands and triggers.

## Architecture and coding standard

Before changing code, read `ARCHITECTURE.md` (where things live, which way data flows, where a change goes) and follow `CODING_STANDARD.md` (how code is written). This file wins where they overlap. A change that makes either document wrong updates it in the same commit.

## Elite Intel integration is in active development

Deep integration between FrameShift Command 2.0.0 and Elite Intel 2.0 is an ongoing joint project. What works in play is still being worked out, so tools, payloads and the split of responsibilities between the two applications will shift and change. Treat the current protocol in `docs/ELITE-INTEL.md` as today's agreement, not a fixed design: do not build speculative generality around it, and do not add protocol on one side without agreement from the Elite Intel side. Keep `docs/ELITE-INTEL.md`, its tests and `tests/elite-intel-server.mjs` in step with every change.
