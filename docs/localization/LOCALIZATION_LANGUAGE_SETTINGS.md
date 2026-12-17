# Language and Voice settings

## Language packs

All five additional locale packs are bundled and available. The language
controls show the native language names, and a non-English language carries a
note that native-speaker review is pending and asks for reports of wording
problems. The speech selector
shows the effective speech locale and the local Supertonic pack status.
[Language packs](LOCALIZATION_LANGUAGE_PACKS.md)

## Settings in L1

**Settings → Language & Voice** exposes application and speech language preferences, current display language and Supertonic pack availability. **Voice Announcements** retains profiles, output controls, test playback and the pack library. Settings sections keep stable identifiers during a locale switch.

| Setting | Options and behavior |
| --- | --- |
| Application language | Follow Elite Dangerous, Follow operating system, or choose English, Deutsch, Français, Español, Русский or Português (Brasil) manually. The panel shows the displayed language and explains the fallback order. |
| Speech language | Match application language or select one of the six languages independently. German UI with English speech is supported. The language panel shows the effective speech locale, its availability and the current Supertonic pack status. |
| Speech announcements | The existing controls retain the master enable switch, category options, test and stop actions. |
| Supertonic voice | The voice library retains compatible voice IDs, profile overrides, shipped styles and explicit installation. The language panel shows Supertonic availability, and the registry holds the six model codes. |
| Speed, volume and output | Reuse the master/category controls and existing platform capability checks. Windows supports selected WAV output and volume. Linux uses the default output and may lose volume control on ALSA fallback. Label unavailable controls by capability. |
| Regional display | Default to the app locale for dates/numbers/percentages. Respect local timezone for displays currently local, and UTC where explicitly in-game or operational. Defer a separate OS-regional formatting toggle until evidence of a user need. Reuse any existing unit setting where relevant, and keep ED unit symbols, conversions, rounding rules and underlying values. |

Supertonic is the sole supported speech engine for the localization design. Preserve compatible choices, provide one engine status, and offer a deliberate new selection when a legacy Windows-only voice has no equivalent. See [Supertonic architecture](LOCALIZATION_SUPERTONIC_ARCHITECTURE.md).

## Locale and journal resolution

| Language | UI locale | Normalized journal candidates | Supertonic code |
| --- | --- | --- | --- |
| English | `en-GB` | `English/UK`, `English/GB`, `en`, `en-GB` | `en` |
| German | `de-DE` | `German/DE`, `de`, `de-DE` | `de` |
| French | `fr-FR` | `French/FR`, `fr`, `fr-FR` | `fr` |
| Spanish | `es-ES` | `Spanish/ES`, `es`, `es-ES` | `es` |
| Russian | `ru-RU` | `Russian/RU`, `ru`, `ru-RU` | `ru` |
| Brazilian Portuguese | `pt-BR` | `Portuguese/BR`, `Brazilian Portuguese/BR`, `pt`, `pt-BR` | `pt` |

The alias table is proposed. The six UI languages match the publisher’s Steam listing. Frontier's manual documents lowercase `language`, a header example with `French/FR` and variations in header event spelling across its examples. Confirm alias spellings from six current, consented and sanitized journals before enabling follow-game as a default. The project already recognizes `Fileheader` in `state.rs` and maps that spelling to `FileHeader` in `hud_telemetry.rs` for HUD work. Existing state uses the header for game version/profile context. Use the existing accepted-event/DB pipeline and newest valid header by journal source chronology, with both casing forms accepted for locale detection. Avoid replay, other installation directories, Beta/legacy files outside active context and out-of-order historical import overwriting a newer live language. Bind localized values to their source header and retain provenance for older rows where known. [Frontier Player Journal manual, p. 5](https://hosting.zaonce.net/community/journal/v18/Journal_Manual_v18.pdf#page=5) · [Elite Dangerous languages](https://store.steampowered.com/app/359320/Elite_Dangerous/)

1. Manual mode resolves the valid stored locale first, with English for an unsupported or malformed saved value.
2. Follow Elite Dangerous uses the newest supported language previously resolved for the active journal source. Unknown or absent headers cannot replace a known valid reading. With no valid game reading for the active source, take the highest-ranked supported OS language, then English.
3. Follow operating system takes the highest-ranked supported system language, then English. Detect host UI languages separately from numeric/date preferences.
4. An explicit speech locale wins for speech. Match inherits the displayed application locale. Changing the effective speech locale cancels the active line and pending tests. Eligible gameplay jobs retain their place and render using the new locale. Visual alerts remain eligible.

Trim whitespace, normalize casing and underscores, canonicalize BCP 47 tags, handle recognized language-name/region aliases first, and reduce documented supported regional variants by language for UI settings. For example, `pt-PT` on the OS may use the available `pt-BR` UI with a clearly displayed resolution. Keep precise language/region provenance when judging whether a game-supplied term can be reused. Reject invalid or unsupported tags and POSIX sentinels such as `C` and `POSIX`. Preserve the exact raw header only where existing diagnostics/storage already need it. On Linux, normalize encodings/modifiers before matching. The Windows and Linux source precedence is in the [platform plan](LOCALIZATION_CROSS_PLATFORM_PLAN.md).

## Backward-compatible persistence

Rust stores `localization_v1` in the existing SQLite `preferences` table and validates the version, modes and selected locale IDs. Each committed change publishes a typed `localization-changed` revision. The OS preference is captured at startup. The newest supported live journal language is read from accepted rows for the configured directory and refreshed when a header may have changed. The browser simulator mirrors this contract with browser preferences and storage events.

On upgrade, default absent preferences to manual `en-GB` and effective English speech to preserve existing behavior. For a fresh app-data identity, default the application to **Follow operating system**. Capture whether that identity's database already exists before opening or creating it. Persist the initial locale policy through the existing preference API so subsequent launches keep the chosen default. Treat an existing database without a locale preference as an upgrade. Test first launch and restart with the production and Preview identities independently.

Every build displays a translation whose registry readiness is `available`, with per-key visual fallback to the English master; a translation still marked `preview` displays only in Preview builds. All five translations are available. They ship without native-speaker review (user decision, 2026-12-09), so for a non-English language the setting shows "Native-speaker review pending. Please report wording problems." (`settings:language.reviewPending`). All six speech locales are implemented independently. A verified Windows pack from before L6 may need the runtime update listed in Voice Library. The user can import the original runtime archive or request its download. The existing model and style files are retained.

Malformed or future versions resolve safely with a diagnostic and preserve stored data until an explicit valid edit. Leave existing keys and unrelated JSON fields intact. Preserve speech enablement, profiles, rates, levels, outputs, voice packs and storage roots. Reuse the existing legacy-to-Supertonic voice mappings where compatible. A removed provider choice stays inert in old persisted data for rollback, and legacy system-only assignments require explicit Supertonic reassignment. Keep production and Preview preference stores separate. `src-tauri/migrations/001_initial.sql`, `src-tauri/src/db.rs`, `src-tauri/src/desktop.rs`, `src-tauri/src/voice.rs`, `src-tauri/src/voice_library_desktop.rs`.

The existing preferences table makes a SQL schema migration unnecessary for L1. Test absent, malformed, old and unknown-version values, interrupted writes, rollback and supported locale changes while each settings window is open.
