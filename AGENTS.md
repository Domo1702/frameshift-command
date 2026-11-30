# FrameShift Command workflow

The user requires stable and development source branches and one public distribution repository:

- `master`: approved stable private source.
- `2.0.0`: shared development branch for the next major release, including Tactical HUD and integrations.
- `preview`: the shared development/test branch. Explorer, Exobiology and Powerplay coexist here.
- `Domo1702/frameshift-command-releases`: public stable downloads/updater feed, not a third source branch.

Collect new 2.0 features on `2.0.0`; use `preview` for the existing shared preview. Do not create per-feature branches, separate preview applications or per-feature data identities unless the user explicitly asks. Keep changes in reviewable commits. Preserve existing preview features when adding another feature.

Build the combined Preview through `scripts/build-preview.ps1` / `npm run desktop:preview`, using `src-tauri/tauri.preview.conf.json` and identity `com.frameshift.command.preview`. Legacy feature build scripts forward to this builder. Preview remains isolated from production data and production update installation.

Do not merge into `master`, change the production updater feed or publish a public release without the user's release authorisation. Read `docs/PREVIEW.md` for the current channel and acceptance details. Journal files must remain read-only.
