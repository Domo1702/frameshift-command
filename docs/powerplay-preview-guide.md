# Powerplay Operations preview

> **Preview builds today.** This page records how the feature was first delivered in its own Preview build. All features now ship together in the single combined Preview: build it with `npm run desktop:preview` (or `scripts/build-preview.ps1`); its identity is `com.frameshift.command.preview`. The older `scripts/build-*-preview.ps1` scripts forward to that builder, and the per-feature identities named below are no longer built. See [PREVIEW.md](PREVIEW.md).


> Historical standalone preview guide. Superseded by the [shared Preview](PREVIEW.md), which includes Explorer/Exobiology and Powerplay together.

Version **0.10.0-powerplay-preview.1**, based on approved production **0.9.1**. Source branch: `codex/powerplay-operations-preview`. This preview does not include the separate Explorer project.

## Install and open

Run `FrameShift Command Powerplay Preview_0.10.0-powerplay-preview.1_x64-setup.exe` and keep its separate default installation directory. Launch **FrameShift Command Powerplay Preview**, identified by its orange PREVIEW badge and versioned window title. The installer is unsigned; Windows may request confirmation. It uses the installed Microsoft WebView2 runtime, or the installer bootstrapper if missing.

The preview has its own application identity, `com.frameshift.command.powerplay-preview`, installation/uninstall entry, SQLite database, preferences and WebView data. Its default data folders are under `%APPDATA%\com.frameshift.command.powerplay-preview` and `%LOCALAPPDATA%\com.frameshift.command.powerplay-preview`. Production uses a different identity. Production update installation is disabled in this build.

Select your Elite Dangerous journal folder in Settings, then choose the Commander profile in the header. The preview imports its own copy of observations into its own database and watches subsequent events. It reads the game journals without changing them. Initial history import and the one-time Powerplay index migration can take longer than subsequent visits to the tab.

## Four views

**My Power:** journal-observed pledge, loyalty rank, merit balance, reference progress, recent activity, current-system evidence and a limited signature-module reference. Personal pledge is separate from the system controller. Total merit balances replace earlier balances; they are never summed as awards. Collecting or delivering units does not establish a merit award. Unknown activity attribution remains Unattributed. View all / filter opens indexed history with session, dates, system, activity and Power filters.

**Systems:** search your recorded observations using a recorded reference location, distance, controlling Power, state, freshness and ordering. Select a row for compact intelligence; Full intelligence opens a centered scrollable modal with coordinates and evidence. Copy System and the existing System Search, Mining and Commodities handoffs use real recorded names. Unknown-coordinate records cannot pass a radius filter. Existing System Search provider consent remains in force.

**Targets:** investigate acquisition, reinforcement, undermining or defence candidates from available observations. These categories describe transparent rules, not guaranteed opportunities. Save a target, choose Saved in the target-type filter and search to revisit it. Notes (up to 500 characters), manual priority, filters and selected internal view persist per Commander. Saved records remain available when their source is absent. Manual priorities are your plan, not a computed strategic rating.

**Strategy:** select a recorded system and inspect the bounded support network. Nodes are laid out schematically; links use actual three-dimensional coordinates and independently encoded 20/30 LY reference rules. Only current-cycle PP2 observations with coordinates and a known controller qualify for support links. Zoom, reset and select nodes with mouse or keyboard. Removing/downgrading an observed anchor recomputes its known alternatives. Headquarters are not removable. The result is potential loss of *observed* support, not a forecast that a system will fall. Weekly boundaries expire short-lived conclusions without clearing personal merits.

## Data limits and privacy

No authorised searchable galaxy-wide Powerplay API/licence was established. The provider interface exists, but galaxy-wide search, external control-point trends and full cascade forecasting are explicitly unavailable. The module works offline using personal observations and does not silently upload Commander identities or journal history. It does not scrape EDPowerPlay endpoints, subscribe to EDDN, plot game routes, claim rewards or leave a Power.

Rank thresholds and a limited signature-module list are versioned references; recorded rank is authoritative. Starter requirements, current station stock, complete perks/care packages and a live server cycle identifier are not inferred. Thursday 07:00 UTC is labelled a reference tick schedule. Old observations remain inspectable and are labelled stale. Missing control points, controller, coordinates or merit baselines remain unknown.

Artwork is existing bundled FrameShift decoration. Third-party Power portraits/logos and the illustrative data in the mockups are not bundled. Acceptance screenshots use conspicuously named SYNTHETIC test Commanders and systems.

See [source and licensing audit](powerplay-sources.md) and [acceptance results](powerplay-acceptance.md) for implementation boundaries, testing and actual Windows screenshots.

## Return to production

Close the preview and launch the existing **FrameShift Command** production shortcut. Production is unchanged and does not need reinstalling. To remove the preview, uninstall **FrameShift Command Powerplay Preview** only; retain its separate data if you want to keep test notes. Do not select the production data directory for a developer data override. No production release, updater feed or master merge is part of this delivery.
