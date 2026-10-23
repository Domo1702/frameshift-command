# FrameShift Command 0.9.1 — Anaconda Mk II

This production patch adds Anaconda Mk II recognition, accurate hull data and bundled cinematic artwork to the dashboard and Ships & Builds. It includes all six armour choices, correct journal slot mapping, the 96 t size-6 Mk II cargo rack, Mk II Vessel Hangars and restricted Mining Volley Repeater mounts. Imported and exported builds preserve the specific armour and reserved slot identities. Missing live observations remain unavailable.

## Scope

The release branch is based on production master `de5c770`, with only Anaconda support commit `3714f8c` cherry-picked from the development branch. Explorer & Exobiology is excluded: its navigation, journal projection, migrations, route planner and sampling companion remain on `codex/explorer-exobiology-operations` in the separate private preview. The original exploration preview installer and isolated data identity are unchanged.

## Delivery

Version 0.9.1 retains production identity `com.frameshift.command`, the existing updater public key and the existing public update endpoint. Source stays private. The public repository receives only the Windows installer, detached updater signature and `latest.json`. No application database migration is introduced by this patch. Windows Authenticode signing is not configured; updater packages are cryptographically signed using the existing key.

Existing users can update in-app or close FrameShift Command and run the installer. A manual rollback can use the retained v0.9.0 installer after closing the app; back up the production data directory shown in Diagnostics first. Do not copy exploration-preview databases into production.

## Validation

The production-only branch passed 369 frontend tests, 56 native Rust tests and 11 focused Edge browser tests covering Mk II imagery, live switching, fitting choices, stored modules, imports/exports, component search and retained live readings. TypeScript validation and the production frontend bundle passed. Packaged native acceptance and signature verification are recorded in `release-0.9.1-native-verification.json` and `release-0.9.1-signature-verification.json`. Publication receipts verify both repository releases and the automatic update feed.

Both repositories now publish v0.9.1 with exactly the installer, signature and update manifest. Every uploaded asset checksum was verified. The private source repository continues to return 404 to anonymous requests. The real v0.9.0 executable detected v0.9.1, displayed the matching release notes and downloaded the installer through native signature verification using isolated synthetic data. Update preferences persisted and journal state remained unchanged; the installer was not executed by the validation harness. The production master update contains these publication receipts while exploration remains on its private test branch.

Game data and artwork provenance are documented in `SHIP-CATALOG-NOTICES.md` under `data/` and `anaconda-mkii-support.md` here. AI artwork is illustrative and does not represent the Commander's live paint job or fitted weapons. Unverified heat, acceleration, mass-lock and entitlement values are omitted. Community stock reports remain subject to provider coverage and freshness. The existing Vite large-chunk advisory remains.
