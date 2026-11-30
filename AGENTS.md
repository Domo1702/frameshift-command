# FrameShift Command workflow

The user requires stable and development source branches and one public distribution repository:

- `master`: approved stable private source.
- `2.0.0`: the sole development branch for all new features, upgrades, improvements and fixes, including Tactical HUD and integrations.
- `preview`: the existing shared Preview channel.
- `Domo1702/frameshift-command-releases`: public stable downloads/updater feed, not a third source branch.

Commit and push all updates directly to `2.0.0` in reviewable commits. Run tests and builds on `2.0.0` or from a detached checkout of the exact commit being tested or packaged. Creating a branch for a feature, update or build requires an explicit user request. Use the combined Preview application and data identity. Preserve existing Preview features when adding another feature.

Build the combined Preview through `scripts/build-preview.ps1` / `npm run desktop:preview`, using `src-tauri/tauri.preview.conf.json` and identity `com.frameshift.command.preview`. Legacy feature build scripts forward to this builder. Preview remains isolated from production data and production update installation.

Do not merge into `master`, change the production updater feed or publish a public release without the user's release authorisation. Read `docs/PREVIEW.md` for the current channel and acceptance details. Journal files must remain read-only.
