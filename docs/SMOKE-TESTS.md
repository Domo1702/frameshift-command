# Native smoke scripts

The `scripts/*-smoke.mjs` scripts drive a packaged Windows build through Tauri WebDriver with synthetic journals and an
isolated database under `.tools/`, then assert on what the app shows. They complement the automated gates (Vitest,
Rust tests and Playwright, see `README.md`); none of them runs in CI.

They need Windows, a built app, `tauri-driver` and a matching Microsoft Edge WebDriver. Set `TAURI_DRIVER` and
`EDGE_DRIVER` when the drivers are not at the scripts' default paths.

## When to run them

All 46 scripts are kept (maintainer decision D6 in `code-audit.md`, 2026-11-30).

| Kind | Scripts | Run |
| --- | --- | --- |
| Routine | `native-smoke.mjs` | After every packaged build, before handing it out |
| Upgrade and release | `app-updates-smoke.mjs`, `release-upgrade-smoke.mjs`, `signals-upgrade-smoke.mjs` | Release acceptance |
| Feature | every other `*-smoke.mjs` (42); the file name names the area | When that area changes |

`native-smoke.mjs` defaults to `src-tauri/target/release/frameshift-command.exe`. Set `NATIVE_TEST_APP` to an extracted Preview executable to test its payload. The harness directs both app identities to test storage and verifies the database path. Screenshots and the receipt are under `.tools/native-smoke-<timestamp>/evidence/`.

## Retiring a script

Retire a script only once its unique checks are covered elsewhere (a Vitest, Rust or Playwright test, or another
smoke script). Delete it in its own commit and say in the message which tests now cover it.

## Known gaps

Tracked as finding 79 in `code-audit.md`:

- Seven feature scripts still default to executables from the retired per-feature Previews under
  `.tools/<feature>-preview/` (`console-dashboard`, `hge-operations`, `mining-console`,
  `navigation-preview`, `ship-readings`, `ships-studio`, `system-search`). Until they are updated, point them at the
  combined Preview (`.tools/preview/FrameShift-Command-Preview.exe`, produced by `scripts/build-preview.ps1`).
- Other smoke scripts still write their screenshots into `docs/screenshots/`. Under decision D7 new captures belong in
  release evidence, not in git; Playwright specs already write to `test-results/screenshots/`.
- It is not yet known which scripts still pass.
