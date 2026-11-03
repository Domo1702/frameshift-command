# Combat session totals and duration

Combined Preview **0.12.1-preview.3** fixes the zero bounty/session display on normal travel. Source remains on `preview`; stable Master/public v0.12.0 is unchanged. All combined Preview features and movable Combat panels remain included.

The previous logic used the same departure boundary for local target observations and the entire combat session. Entering supercruise archived the award counters, emptied the current summary and restarted its timer on the next event. Pressing Start on an already active session also emptied its counters. Read-only checks of the installed state confirmed awards were recorded and archived, rather than absent from the journal.

Combat now retains its original start time and cumulative bounty/bond awards and redemptions through supercruise, docking, hyperspace travel and carrier travel. Departure still clears local target/asteroid observations and collector estimates. Mining retains its existing session boundaries. Logout/login, actual ship replacement or own loss closes a combat outing; Stop and Reset keep their explicit behaviour.

While combat is active, **Session running** replaces the disabled Start button. A repeated Start command also leaves the active session unchanged. **Reset session** archives the existing summary and explicitly starts a fresh one. **History → Completed Combat Sessions** displays retained start/end dates and separate award/redemption totals. This is session accounting, not an inferred unredeemed bounty wallet.

No journal edits, production database edits, full-state migration or automatic backfill are introduced. Manual reset cutoffs are preserved. Sessions already reset under the older logic are not added to the new current total; retained completed summaries and individual events remain available in History, subject to the existing retention limits.

## Verification

TypeScript, **735 frontend tests**, **150 backend tests** (one local benchmark ignored) and **17 browser cases** passed. New regressions cover awards across travel, cleared contacts, separate redemption totals, repeated Start, explicit Reset, historical rebuild cutoff preservation, ship changes, running timer, completed summaries and navigation. The packaged Windows check is recorded in [native acceptance](combat-session-native.json), using isolated synthetic data; it also checks restart, Commander/replay isolation and read-only journals. Installer execution and live gameplay remain manual.

Close Preview, then install `.tools/preview/delivery/FrameShift Command Preview_0.12.1-preview.3_x64-setup.exe`. The production app and data remain separate. To return to the previous Preview, close it and reinstall its saved installer; no database schema change is required.

![Completed-session summaries in History](screenshots/combat-session/completed-history.png)
