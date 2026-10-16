# FrameShift Command 0.6.0

Approved for stable publication by the user after testing the private Trading Preview. Source remains private. Public delivery contains only the Windows installer, updater signature and latest.json; production master is updated to the verified release.

## Changes

- Commodity Market Search with Buy, Sell, Trade Routes and My Cargo; sourced Spansh/EDData adapters, scoped cache and consent-aware fallback.
- Cargo-aware route estimates, docked station commodity data, mining seller handoffs, factual market questions, saved routes and Commander-specific market alerts.
- Shared sidebar styling across all pages; Galaxy Intelligence: System Search, HGE Finder, Missions, Traders, Materials, Commodities. Operations: Engineering, Ships & Builds, Mining, Components, Fleet Carrier. Utilities: AI Search, Market Alerts, Galaxy Map, Settings.
- Data, backup export and full diagnostics now live inside Settings. Build Information displays the actual application version.
- Journal tracking, existing profiles, replay isolation, planning data, layouts and production automatic updates remain supported.

## Validation

- TypeScript and optimized production frontend build: passed.
- Frontend: 328 tests across 44 files passed. The first sandbox run could not create its temporary cache; the rerun with required filesystem access passed.
- Rust: 51 tests passed.
- Browser: all 50 tests passed, including the shared sidebar and Data access.
- Packaged production Windows: real Spansh market query/cache/consent, all four trading tabs, nine native window sizes, docked Market.json, Cargo journal records, constrained routes, factual questions, saved alert restart, undocking, Commander separation and replay isolation passed. Synthetic journal/Market.json bytes remained unchanged except explicit fixture appends; test storage is isolated.
- Installer updater signature, production public key match, trusted comment and tamper rejection: passed.
- Existing public artwork and reference assets preserved byte-for-byte.

See [native verification](release-0.6.0-native-verification.json), [signature verification](release-0.6.0-signature-verification.json), [build receipt](release.json), and [native screenshots](screenshots/release-0.6.0/native). Both private/public releases and the anonymous update feed were verified. All three uploaded asset checksums match. An isolated 0.5.0 native app automatically detected 0.6.0, displayed the release notes, preserved update preferences after restart, and downloaded/verified the signed installer without executing it. The 0.6.0 app correctly reports up to date. See [private publication](release-0.6.0-private-publication.json), [public publication](release-0.6.0-public-publication.json), and [native updater verification](release-0.6.0-updater-verification.json).

## Install and rollback

Production users can use the in-app updater or the public installer. Close Trading Preview when switching back to production. The stable app uses the existing production identity and data directory; the separate preview is retained independently. Journals are read without modification.

For rollback, close the app, retain a database backup using Settings > Data, and install the prior 0.5.0 installer from its existing release if required. Keep the production database backup; do not replace production data with the preview database.

## Limits

Community market reports are incomplete and can be stale. Provider requests cover bounded pages. Cargo cost basis and unobserved station details remain unknown rather than estimated as facts. Straight-line route estimates do not constitute an in-game plotted route. The public EDData endpoint was unavailable during earlier integration inspection, so live fallback availability remains unverified. The optional paid OpenAI request was not run; the deterministic factual market flow was tested. Installer lifecycle, live gameplay and non-default Windows scaling remain user acceptance checks. Windows Authenticode signing is not configured; updater artifacts are cryptographically signed.
