# Tactical HUD Phase 5 — Adaptive HUD

Open **Settings → Tactical HUD → Adaptive HUD**. Choose **Automatic** to let recent game observations select a layout. Select a **Lock** option to keep a particular layout. During a watched game session, a temporary layout applies for 60 seconds or until you end it. Existing saved modes and layout positions are kept. [Completion report and internal installers](PHASE-5-COMPLETION-REPORT.md)

The Status page shows vehicle, movement, activity, confidence, the requested mode, the selected layout and actual visibility separately. Its evidence list identifies the source of each observation. The last 32 transitions for the current Commander are shown from up to 96 stored entries. Diagnostics export includes decisions, evidence and redacted transition history.

## Evidence and timing

| Class | Evidence | Compatible context and lifetime |
| --- | --- | --- |
| Mining | Valid prospector result, refinement, or cracked asteroid | Main ship in normal space. The default lifetime is 180 seconds. Mining equipment, hardpoints and cargo alone cannot select this layout. |
| Exobiology | A reported genetic sampler stage with species and body identity | Planetary exterior, SRV, or a ship at the same body. The default lifetime is 300 seconds. A landing, suit or station disembark alone cannot select it. |
| Combat | Reported attack or positive bounty/bond award | Main ship or fighter in normal space. The default lifetime is 30 seconds. A lock, wanted scan or deployed hardpoints alone cannot initiate Combat. |
| Travel | Jump journals or Status supercruise/hyperspace | Travel defaults to Minimal. Journal jump evidence lasts 15 seconds. |
| Exploration | FSS discovery with a reported body count | Eligible ship context. This is general exploration evidence and expires after 60 seconds. |
| Trading | Reported commodity purchase or sale | Docked or on foot at a station. The default lifetime is 90 seconds. |
| Station activity, idle and unknown | Validated Status context or insufficient current evidence | General presentation with a configurable fallback. |

Strong compatible observations can confirm immediately when the prior activity is invalid or the minimum hold permits. Ordinary candidates require two seconds by default. The minimum ordinary layout duration is ten seconds and the switching cooldown five. Same-kind observations keep one bounded entry and duplicate timestamps cannot renew its lifetime. Source age uses corrected game time at receipt and monotonic elapsed time afterward. Session, system, body and travel boundaries invalidate incompatible observations. A short gap in Status can retain the known activity while the visibility gate hides it.

An audit read 80 recent journals and retained only aggregate counts. It found 140 prospector, 753 refinery, 3 cracked-asteroid, 208 organic scan stage, 658 attack, 200 bounty, 32 faction bond, 990 jump start, 754 jump, 423 FSS discovery and 73 market transaction events. This supported the accepted event set. The raw sample was read only. [Frontier Player Journal v37](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf) · [Current journal reference](https://elite-journal.readthedocs.io/en/latest/) · [Status](https://elite-journal.readthedocs.io/en/latest/Status%20File.html) · [Combat](https://elite-journal.readthedocs.io/en/latest/Combat.html) · [Additional journal reference](https://doc.elitedangereuse.fr/)

## Interruption and visibility

Choose **Notifications only**, **Hybrid defensive assistance**, **Full Combat interruption**, or **Disabled**. Hybrid uses the existing right-hand support slot for a compact defensive card. It keeps the other activity panels and honours existing panel visibility. Manual locks allow that card only when explicitly enabled. Full Combat replacement applies to Automatic mode. The default attack window is 12 seconds plus 10 seconds for restoration stability. Another verified attack renews the window. Restoration re-evaluates the source activity and context. Module sessions have their own lifecycles.

The existing visibility settings still control menus, focus, minimization, hyperspace, SRV and on-foot eligibility. Emergency hide takes precedence over all suggestions and lasts until explicit Resume or a complete FrameShift restart. Game or renderer reconnection alone does not clear it. A committed layout carries its presentation generation through the frame exchange. The supervisor withholds a stale layout while waiting for the matching snapshot. The native renderer still consumes a version-2 scene.

## Preferences and replay

**Detection** controls evidence lifetimes, switching timing, interruption and optional routine visual filtering. Warning and critical routing stays under the existing categories and visibility policy. Enable the System diagnostics category as well as activity-change notices to receive those announcements. **Layouts** maps activities to a panel arrangement and to existing saved layout profiles. These mappings change presentation only. The existing Layout editor controls independent panel placement and optional panels.

**Replay** uses the same Rust engine and scene composer as production with an isolated clock and state. Play, pause, step and reset the mining/attack/travel and station/planetary sampling scenarios. The desktop preview includes a galaxy-map suppression control.

Phase 5 adds local settings and a bounded history preference in the existing SQLite store. It adds no tables, dependencies, game-process hooks or external classifiers. The existing Elite Intel protocol stays in service. Future adapters should send a scoped requested mode and report the accepted effective layout, visibility reason and presentation revision through the same resolver. A voice contract, ship-specific module-profile switching and VR rendering are deferred. [Elite Intel contract](../ELITE-INTEL.md) · [IPC](OVERLAY-IPC-PROTOCOL.md) · [Visibility](VISIBILITY-RULES.md) · [Licensing](LICENSING.md)
