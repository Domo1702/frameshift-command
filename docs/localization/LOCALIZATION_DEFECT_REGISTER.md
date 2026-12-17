# Phase L7 defect register

| Severity | Finding and reproduction | Resolution or remaining work |
| --- | --- | --- |
| P2 | The browser accepted `de-!!` as German and ignored `pt_BR` in the preference list. The Rust desktop resolver rejects malformed subtags and supports the underscore alias. | Validate bounded browser locale tags before lookup and accept the supported alias. The catalogue test covers falling through to the next valid locale. |
| P2 | A cached WAV with a valid-looking header and an incomplete payload passed the cache check. | Validate PCM16 mono format, RIFF and data extents, sample rate and frame alignment. Invalid cache entries take the existing regeneration path. |
| P2 | The Russian native dashboard showed English rank, unavailable telemetry and body counts. Its customize and equipment labels also mixed English with Russian. | Localize the observed labels and keep body counts numeric until display. Add reviewed-by-code draft copy in the six catalogues. |
| P2 | Broader translation quality remains unreviewed. The packaged Russian screenshot exposed awkward onboarding wording and English interpolation in the artwork description. | Native-speaker review and a complete screen-by-screen visual pass remain queued. |
| P3 | Strict Clippy flagged the L6 process builder for taking both the pack and a model directory derived from it. | The builder now derives the model directory from the pack. Strict Clippy passed. |
| P3 | The baseline Prettier check flags 415 files on this Windows worktree. Many tracked files have LF in Git and CRLF in the checkout. | Check changed files separately. The repository-wide baseline needs a dedicated formatting or checkout-policy decision. |
| P3 | The two Engineering Workbench tests intermittently timed out on a concurrent baseline run. | The same tests passed when run alone and on the throttled Vitest repeat. |
| P3 | The complete fresh-server Playwright run had one Explorer 1366×768 timeout. | The isolated test passed three consecutive repeats. The full-run timeout remains recorded. |

| Severity | Identified | Corrected | Remaining |
| --- | ---: | ---: | ---: |
| P0 critical | 0 | 0 | 0 |
| P1 high | 0 | 0 | 0 |
| P2 medium | 4 | 3 | 1 |
| P3 low | 4 | 1 | 3 |

Linux availability, physical game and audio-device testing, installer registration, and release signing are acceptance prerequisites. The [release gates](LOCALIZATION_RELEASE_READINESS.md) track those evidence gaps.
