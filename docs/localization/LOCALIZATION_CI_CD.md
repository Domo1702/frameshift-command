# Localization in CI

The existing **Checks** workflow runs `npm run i18n:check` and the Node translation packet tests beside dependency audit, Prettier, TypeScript, ESLint and Vitest. Its other jobs run Playwright, Linux Clippy, Rust tests and generated type verification.

Playwright starts its own Vite server in CI with file watching and live reload disabled. Fixture loads, navigation and runtime language changes still execute through the application.

**Windows Preview installer** builds `2.0.0-rc.1` from the private branch and extracts the NSIS payload to verify notices and the native helper. **Linux build** can run the combined Preview job on `2.0.0` via workflow dispatch. It uses Ubuntu 22.04, Xvfb for native HUD transport and DEB startup, Rust regression tests, and package inspection for all three formats. The resource checker compares bundled notice bytes. The browser and native checks exercise locale payloads embedded in the application. The artifact manifest records the source commit, version, SHA-256, size and signing state.

Extended native speech checks use existing verified assets. Keep manual listening, clean installer lifecycle, game focus and native Linux display/audio evidence with the release checklist. Public distribution requires explicit approval. [Release gates](LOCALIZATION_RELEASE_GATES.md) · [Artifact manifest](LOCALIZATION_ARTIFACT_MANIFEST.md)
