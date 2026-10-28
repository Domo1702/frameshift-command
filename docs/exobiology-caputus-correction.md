# HMC Tussock Caputus correction

The reported planet was a high-metal-content world with three DSS genera (Bacterium, Stratum, Tussock), thin 100% carbon dioxide, 182.125748 K, 1.649251 m/s² gravity, 3878.853271 Pa pressure and a recorded K parent star. The body meets the existing Caputus temperature, regional, pressure and star checks. The base occurrence table nevertheless rejected it because Caputus was restricted to rocky bodies.

The previous v0.10.4 correction concerned rocky-ice argon species; it did not correct this separate HMC omission. The Caputus rule now permits both rocky and high-metal-content bodies. Other species rules and numerical limits are unchanged. The older DSN summary table omits Tussock from its HMC section, so it is not sufficient evidence to exclude this reported case. The user's OD comparison and independently collected HMC observations corroborate the correction (https://edcas.de/codex/tussock).

Anonymous shared fixtures reproduce the exact environmental result: Bacterium Aurasus, Stratum Tectonicas and Tussock Caputus (23,483,200 Cr base). A 179 K counterexample excludes Caputus. Both frontend and Rust prediction engines consume the same fixtures. Browser acceptance verifies three Species inferred badges, no unknown genus row, no Identified claim and empty samples. The live journal was read only; no personal journal file or Commander identity is included in fixtures.

Validation: 41 focused frontend tests, two focused Rust tests and two browser tests passed. The combined Preview build runs TypeScript validation. Screenshot: [corrected overview](screenshots/exobiology-caputus/overview-1064x921.png). Native and live-game acceptance have not been run for this incremental correction. Unique supported DSS matches remain inferences until a biological observation identifies the species. Exhaustive agreement with every OD species override and colour variant is not claimed.

This correction is on Preview only. Stable v0.10.4/public distribution have not been changed by this task.
