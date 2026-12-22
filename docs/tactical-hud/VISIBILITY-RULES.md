# Visibility rules

The Rust parent gates gameplay using the existing live journal watcher. It reuses the read-only Status.json pass and looks at the latest LoadGame, Shutdown, Died or Resurrect boundary in the configured journal directory. The native window process start must match the active journal session. The helper checks the same identity before drawing. An unchanged Status.json can remain valid while the same window and journal session are active.

1. Emergency hide remains latched until explicitly cleared.
2. The feature opt-in must be enabled.
3. The game window must be detected.
4. Live status and the process/session match must be valid.
5. Ship and fighter contexts are eligible. The Visibility controls allow SRV rendering by default and offer an opt-in for exterior on-foot rendering. Taxi, social interiors and multicrew are excluded.
6. Configured reported GUI interfaces and hyperspace charging or transit suppress rendering.
7. Minimized windows always suppress rendering. Loss of focus suppresses by default.
8. The requested overlay mode must permit display.
9. Render the selected layout or the fixture-selected Automatic layout.

A manual activity remains selected across suppression and recovery. Native notice expiry continues while hidden.

HUD Settings offers two independent controls. **Keep HUD visible when game loses focus** uses the existing
focus-loss visibility preference and still requires a valid game window and session. **Configuration Mode**
temporarily displays the desktop demonstration scene independently of the gameplay gates, including when
the game is closed or the HUD is disabled. Emergency hide takes precedence. Saving, cancelling, leaving
HUD Settings or losing the editor heartbeat releases the override. See [HUD Settings](HUD-SETTINGS.md).

| GuiFocus | Reported interface |
| --- | --- |
| 0 | No reported GUI focus |
| 1 / 2 / 4 | Internal, external and role panels |
| 3 | Communications |
| 5 | Station services |
| 6 / 7 / 8 | Galaxy map, system map and Orrery |
| 9 / 10 | Full Spectrum Scanner and surface mapping |
| 11 | Codex |

Escape, external cameras and some main-menu transitions can have no distinct report. Validate these views with the gameplay checklist and use emergency hide if the game's signals leave the HUD visible. [Frontier Player Journal v37, Status File](https://hosting.zaonce.net/community/journal/v37/Journal_Manual_v37.pdf)
