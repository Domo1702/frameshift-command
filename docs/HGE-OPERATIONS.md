# HGE Finder — arrival-focused operations preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


Version **0.9.0-preview.3**, local branch `codex/hge-finder-operations-preview`, based on verified preview 2 commit `4c269f6`. This extends the current System Search preview and retains its history-indexing performance fix.

## Using the redesigned page

**Confirmed in current system** stays above search. Green cards represent journal-discovered HGEs in the current system/visit. Threat, spawning faction and observation time appear when reported. A signal confirms its existence; its material drop remains unknown until visited. Lifetime is calculated from the original journal observation, never from opening this page. Unknown lifetimes remain unknown. Expired observations are hidden until the checkbox is enabled. Jumping clears the active signal view through the existing journal visit handling; historical events remain in the database.

**Find candidate systems** uses the existing material/state/allegiance rules. The reference follows the journal location until manually entered; the crosshair resumes following the current system. Radius choices remain 100, 250, 500, 1,000 and 5,000 LY. Additional filters contains the functional permit exclusion. Search submits the selected conditions; Refresh repeats the displayed query when its filters still match. Changed filters do not silently relabel old distances.

Predicted cards show destination, distance, matching faction, reported allegiance/state, material, source observation age and cache classification. **Nearby & recent** preserves the existing combined distance/age ranking. Distance and Observation age are separate optional sorts. All sorts apply to the loaded provider page, bounded to 50 reports; four cards display per local page. Provider pagination retains the 20-page limit. Index counts are not counts of verified destinations.

**Copy System** copies only the destination name. **View Details** opens a centered accessible popup containing matching factions and separate observation, retrieval and cache-expiry times. Escape closes it and restores focus. **Open System Search** carries the selected destination into the existing intelligence workspace.

Material, faction and arrival-notification links reveal the appropriate section. Filters and the last successful report persist per Commander and live/replay scope in `frameshift-hge-operations-v1`. Existing radius preferences are reused. Provider failures leave the last successful report available and visibly identify the failure. Abandoned requests cannot replace a later context, including switching away and back to an earlier reference.

## Install and rollback

Close an earlier **System Preview**, then run `.tools/hge-preview/FrameShift Command System Preview_0.9.0-preview.3_x64-setup.exe`. Alternatively run `.tools/hge-preview/FrameShift-Command-HGE-Preview.exe`. The installer is locally built and unsigned. It has not been automatically installed during QA; the packaged executable is tested directly.

The preview reuses the compatible `com.frameshift.command.system-preview` identity, preserving preview 2 preferences while keeping production separate. Its database uses the preview Tauri application-data directory; its WebView uses the corresponding separate local application-data directory. Production automatic update installation is disabled, and this build creates no updater artifacts. Production source version remains 0.8.0.

Select the normal Elite Dangerous journal folder in Settings if it is not already connected. Journals are read without modification. This build does not copy production layouts or databases into the preview. Existing provider consent remains required. Replay cannot issue external searches.

For rollback, close the preview and run the retained preview 2 installer or executable under `.tools/system-preview/`. Production continues to run independently. Before testing, optionally back up the preview data and WebView directories reported by Diagnostics while the preview is closed. For an exact restoration, restore that backup with the preview closed; never replace the production data directory. The new HGE workspace key is additive and is ignored by preview 2.

## Validation and limitations

Actual native captures and measured outer/client sizes are under `docs/screenshots/hge-operations/native/` and `hge-operations-native-verification.json`. Browser captures cover all eight supported sizes under `docs/screenshots/hge-operations/`. Build hashes and final test counts are recorded in `hge-operations-preview-build.json`.

TypeScript and the optimized Windows preview build passed. The frontend suite passed **362 tests in 49 files**; the final focused timer/persistence/arrival rerun passed 16 tests. **79 distinct browser checks passed**: 78 in the full run and the existing 3D viewer test on an isolated rerun after one timeout. All seven HGE checks passed again after the final spacing adjustment. Rust source is unchanged; Rust tests were not rerun for this presentation feature.

Native acceptance produced **22 screenshots** and tested eight outer sizes: 1200×960, 1080×960, 1920×1080, 1600×900, 1366×768, 900×900, 760×1000 and 560×600. Primary client sizes were 1184×921, 1064×921 and 1904×1041 after native chrome. No horizontal page overflow was observed; narrow dialogs scroll while keeping their actions visible. With 1,000 visited systems, native HGE tab switching measured 117 ms from Dashboard, 57 ms from Materials, 40 ms from Ships & Builds and 23 ms from System Search. Returning to System Search measured 17 ms. These are local synthetic-history measurements, not provider response times.

The approved Option 3 hierarchy is retained: shallow cinematic header, confirmed cards, compact filters, then predicted cards. Existing bundled artwork and application shell are reused. Short/narrow windows scroll vertically instead of reducing text to fit every card into one viewport. Some mockup details intentionally differ: the unsupported populated-only filter is absent, combined ranking is labelled honestly, and unknown faction/lifetime/source information is explicit.

Community coverage can be incomplete or stale. No prediction guarantees an HGE or a material drop. A refreshed cache entry is not a new local discovery. Native acceptance uses synthetic journals and seeded synthetic cache reports; it verifies the real executable, commands, SQLite, clipboard, timers and watcher without contacting external providers or bundling user journal data. Live provider availability and the unsigned NSIS installation flow require user acceptance. No Rust source, journal parser or provider rules changed in this feature.

No source push, master merge, public release or production update-feed change is part of this delivery.
