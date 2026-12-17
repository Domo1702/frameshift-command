# Live Mining and Combat — private Preview 0.11.1-preview.1

**Promoted to stable v0.11.1 on 2 November 2026 with the user's release authorisation.**
See the [current release and publication report](RELEASE-0.11.1.md). The notes below
preserve the original isolated Preview testing and delivery record.

Implemented on `preview`, following stable source `2b4779a`. This build adds both
cockpits to the shared Preview with Explorer, Exobiology, Powerplay, carrier tools
and Windows/Kokoro speech. Stable remains v0.11.0. No public release or updater
feed was changed.

## Install and try

The local installer is
`.tools/preview/delivery/FrameShift Command Preview_0.11.1-preview.1_x64-setup.exe`.
It is an unsigned x64 Windows installer, approximately 50.5 MiB. Close Preview,
run this installer, and launch **FrameShift Command Preview**. Production does not
need reinstalling. The identity remains `com.frameshift.command.preview`; Preview
upgrades its own data and WebView directory, with production update installation
disabled. The installer was built; installation itself was not automated.

1. Select the journal folder and Commander. Journal files remain read-only.
2. Open **Mining → Live Mining**. **Locations & Searches** retains the existing
   reported sites, prospect searches, filters, favourites and Commodities handoff.
   The last chosen view is saved separately per Commander and live/replay scope.
3. Prospect an asteroid. The previous composition, core and remaining snapshot is
   replaced in full. Missing remaining/core fields are reported explicitly.
4. Open **Combat Operations**. Selecting a target fills the fields supplied at
   scan stages 0–3; losing the lock clears the current target. **Targets** retains
   recent scan reports; **Bounties** separates awards and redemptions; **History**
   shows retained events. These are not live radar contacts.
5. Use **Cockpit settings** for density, hidden panels, auto-start, retained events,
   estimates and optional alerts/speech. **Start session**, **Reset session** and
   **Stop** are local application controls, not game commands.

## What is measured

| Classification | Information |
| --- | --- |
| Live | Matching Commander/ship/system Status less than two minutes old, while watching and in the player's own ship: fuel, cargo mass, half-pip distribution, firegroup, hardpoints, shields and warning flags. |
| Last reported | Prospector composition/content/core/remaining; target scan details; hull fraction and observation time; loadout, inventory and matching body reserve observations. |
| Estimated | Optional cargo/refined value and refined value per hour, using a complete matching set of local recorded SellPrice observations no older than 24 hours. Source and time are shown; missing prices produce Value unavailable. These are not earned credits. |
| Unavailable | Continuous own shield or heat percentage, active collectors, refinery-bin fill, fragment totals, nearby contacts/distances and generic NPC kill totals. |

`MiningRefined` counts one completed cargo unit. Cargo snapshots reconcile inventory
without adding another unit. Cargo pickup events stay separate and have unknown
quantity when it was not supplied. Existing cargo is not assumed to have been
mined in the session. Bounty/bond awards and redemptions have independent counters;
only explicit PvP kills are counted as PvP kills. Own losses remain distinct.

Sessions auto-start on eligible activity by default. Mining sessions close at
system/ship/login, supercruise and supported departure boundaries. Since Preview
0.12.1-preview.3, combat sessions continue through normal travel and docking;
logout/login, ship replacement, death, Stop or Reset end the combat outing.
Start is idempotent for an active combat session. Manual controls and reset cutoffs
survive restart and historical rebuilds. Retained state is bounded: at most 200
recent operations events, 50 scan reports and 20 closed session summaries.

Asteroid artwork reuses the bundled console art; ship artwork follows the reported
hull and falls back to a neutral silhouette. Neither is a live camera or scan model.
No new watcher, game memory access, OCR, network price feed or rendering engine was
introduced. See the [source-to-UI map](operations-data-map.md).

## Notifications and speech

Cockpit notifications and speech default off. The unified notification settings
still determine app/game/both/off delivery. Combat has its own category in that
manager; the dashboard continues to have only its original three discovery panels.
Mining operations use the existing Mining category.

The backend decides which events become alerts (`src-tauri/src/alert_rules.rs`), the same rules for the
Tactical HUD cards, these popups and voice. Eligible events: reported asteroid cores; prospector scans your active
mining profile rates Recommended or better (its per-mineral thresholds); the hold reaching the profile's cargo
warning ("filling") and then full; heat warnings and heat damage; attacks; interdictions; shield changes; hull damage
to the ship you are flying (warning at 40% or less, critical at 25% or less); bounty and combat bond awards.
Pristine hotspot notices retain the existing mining discovery path and evidence
rules. Prospector reports are not announced indiscriminately. Per-kind cooldowns
limit repeated alerts. History, reconnect baselines, other Commanders and replay
never produce fresh operations announcements.

Speech uses the existing single Windows/Kokoro scheduler, profiles, output, volume,
cooldowns and cancellation. Enable global **Voice Announcements**, the Mining/Other
category and its new cockpit event option, plus **Eligible voice announcements** in
the cockpit. Mining uses its configured Mining voice; Combat uses Other. Critical
warning templates have higher scheduler priority than routine awards. Saved voice
selections, GoXLR and Windows audio defaults are unchanged.

## Validation and screenshots

The [machine-readable build receipt](operations-preview-verification.json) records
the installer checksum, test results and commits. The [packaged Windows report](operations-native-verification.json)
records live synthetic file ingestion, stages/loss, warning expiry, cargo reconciliation,
manual reset, preferences, Commander/replay switching, disconnect/reconnect and restart.
It also measures a fresh prospector update and a 25-event refinement burst; these
are local QA measurements, not guaranteed gameplay latency.

Validation passed: TypeScript, **691 frontend tests**, **141 Rust tests** (two
existing benchmarks ignored), and all **224 distinct browser cases across the full
run and focused rechecks**. Three stale browser expectations were updated; one
protected pre-existing screenshot now writes to test output. No unresolved test
failure remains. Source is saved in reviewable local Preview commits `4621215`,
`147d502`, `3b354a2`, `95945bf`, `f0ab297` and `432dc94`. This task did not push a
repository or upload a GitHub artifact; the installer location above is local.

Actual startup outer window: **1080 × 960**, with **1064 × 921** content after the
native Windows title bar/frame on this host. Both cockpits were measured here.
The eight-resolution browser/packaged WebView matrix checks 1920×1080, 1600×900,
1366×768, 1080×1920, 1080×960, 900×900, 760×1000 and the existing 560×600 content
minimum. WebDriver's size matrix resizes the embedded view, not the native host;
the actual outer-window measurement is recorded separately.

| View | Actual native 1080×960 outer | 1080×960 content | Wide | Minimum |
| --- | --- | --- | --- | --- |
| Mining | [Windows capture](screenshots/operations/native-actual-window-mining.png) | [Portrait half-screen](screenshots/operations/mining-1080x960.png) | [1920×1080](screenshots/operations/mining-1920x1080.png) | [560×600](screenshots/operations/mining-560x600.png) |
| Combat | [Windows capture](screenshots/operations/native-actual-window-combat.png) | [Portrait half-screen](screenshots/operations/combat-1080x960.png) | [1920×1080](screenshots/operations/combat-1920x1080.png) | [560×600](screenshots/operations/combat-560x600.png) |

All screenshots and test workloads use visibly named **SYNTHETIC OPERATIONS QA**
fixtures. Additional resolution captures are in the same screenshot directory.

Live Elite Dangerous gameplay, foreground game-overlay delivery, physical monitor/DPI
combinations and audible output through the user's GoXLR remain manual acceptance
checks. No real game journals or audio settings were changed for testing. The
existing frontend bundle-size warning remains; no new continuous 3D animation was added.

## Return to stable

Close Preview and launch production **FrameShift Command v0.11.0**. Its database,
updater and installed application remain separate. Do not copy the Preview database
over production. Back up Preview data before downgrading Preview or uninstalling it.

Production promotion requires the user's explicit approval. Stop at this private build.
