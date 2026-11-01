# Option 01 notifications — v0.11.0

Included in stable v0.11.0 and combined Preview 6. The Preview 3/4 measurements and
screenshots below describe the original design changes; see
[current stable acceptance](RELEASE-0.11.0.md).

**Updated in Preview 0.11.0-preview.4:** the Exobiology scan banner now shares the full heading, icon rail, spacing and evidence badge of the other notifications. It shows “Possible Exobiology” or “Species identified”, followed by the body and species. Unknown species retain “Signals only”. This replaces Preview 3's earlier minimal body-only heading. Technical scanner/source text and estimates remain omitted from scan overlays. [Actual two-species banner](screenshots/exo-banner-consistency/game-440-2.png) · [Preview 4 receipt](exo-banner-consistency-verification.json).

Implements the approved reference-style discovery cards on `preview`, in the existing combined Preview identity. Large outline icons, bold white Segoe UI headings, a narrow left stripe, fine borders and category-tinted dark backgrounds replace the older severity-coloured cards.

| Category | Predicted / reported | Confirmed / recorded |
|---|---|---|
| Exobiology | Light mint `#8fe3b0` | Deep emerald `#15965b` |
| Mining | Pale yellow `#ffe58a` | Deep gold `#b99014` |
| HGE | Light apricot `#ffbd83` | Burnt orange `#c45a17` |

Urgency no longer determines a card's colour. Mixed external mining reports remain in the lighter shade. A journal-delivered FSS/DSS prediction does not become a confirmed species: only supported personal identifications select the deeper shade. Samples are recorded findings. Explicit evidence labels accompany the colour on ordinary cards; the deliberately minimal scan overlay remains body/species-only.

The existing app popup and game overlay share the renderer. Dashboard HGE/Mining rows share the category palette and use white headings and outline icons. The three dashboard squares and single current-system Exobiology possibility summary are preserved; detailed findings remain in Explorer. Findings still clear on the next system visit as before.

Available information is retained: destination/body, descriptions, grouped mining resources and recorded reserve evidence, estimated values, species/variant and sample progress, conditional five-times bonus total, and available scan body type/distance/terraformability. Collection cards add the existing catalogue's genus sample-separation distance when known. Confirmed HGE cards show a live remaining-signal timer only when an actual expiry is recorded; this is independent of the popup's 3/5/10-second lifetime.

No new geological detection, personal/species Codex prediction rules, drop guarantees, arbitrary probabilities, first-footfall eligibility or unrecorded body facts are invented. Existing Codex/valuable-body notices keep their actual recorded event information. This change implements the selected visual layout and displays available data; it does not assert complete OD Explorer feature parity.

General overlay sizes remain 360×220, 440×260 and 520×300 CSS pixels. The sample-card heights increase from 172/184/208 to **196/208/232** to accommodate the readable heading and separation field. Scan overlays retain their existing adaptive height and species-only content. Existing opacity, placement, duration, consent, categories, history, priority, deduplication, journal read-only handling, replay isolation and Windows/Kokoro speech are retained.

[Actual application card examples](screenshots/notification-reference/option-01-actual.png) · [Sample card](screenshots/notification-reference/sample-game-440.png) · [Build/native receipt](notification-reference-verification.json).

Validation: TypeScript and the combined installer build passed, along with **680 frontend tests**, **126 Rust tests** (two existing opt-in tests skipped), **29 browser checks**, a final **37-test focused wording/metadata run**, and **19 packaged Windows regression checks**. Browser checks cover eight main-window sizes, existing 360/440/520 overlay widths, sample clipping, species-only content, timers, navigation and visit cleanup. Packaged checks rendered Exobiology, HGE and Mining notifications with white headings and correct evidence tones, and retained speech, minimisation, cancellation, replay isolation and quiet restarts. [Native HGE popup](screenshots/notification-reference/native-confirmed-hge.png) · [Native Mining popup](screenshots/notification-reference/native-pristine-mining.png).

Implementation commit: `8dac0e2b359ca867f2acd5861bf853307c368616`. Installer SHA-256: `63435ca151bb79b60150614eb68d03a99371a7adb57b22bb788a078ecad7036c` (50,667,781 bytes).

Install stable v0.11.0 through Settings → Check for updates or the official
installer. For isolated testing, close Preview and install the current combined
Preview 6; its data remains separate. No installer is executed automatically.
Export a private backup before downgrading either channel; never replace
production data with a Preview database.

Automated screenshots and native tests use synthetic records in isolated SQLite/journal/WebView directories. Native playback/renderer acceptance does not certify physical audio or actual Elite Dangerous foreground/exclusive-fullscreen overlays; those remain user acceptance checks.
