# Rocky-ice argon comparison correction

The supplied images showed one named candidate plus three unresolved genera in FrameShift, versus four named species in OD Explorer. Read-only inspection located the matching scan at 1020.382315 Ls with thin argon, 91.475052 K, 226.30162 Pa, 2.665043 m/s² gravity (0.27176 G), no volcanism, antimony and a K parent star. Only anonymous physical conditions are retained in synthetic fixtures.

The base occurrence rules incorrectly rejected Bullarum, Pumice and Capillum above a rounded 0.27 G threshold before the newer 0.2755 G species context could be considered. Capillum was additionally restricted to rocky bodies. These three precise context limits now govern their gravity checks, and Capillum includes rocky-ice worlds. Other species retain their current conditions.

Primary evidence: [Canonn Fungoida](https://canonn.science/codex/fungoida/), [Canonn Osseus](https://canonn.science/codex/osseus/) and the previously audited OD context properties/provenance in data/exobiology-context.json. The Canonn Bullarum observations explicitly include rocky ice and gravity rounded to 0.28 G. The existing precise context values were retained, not replaced with an arbitrary wider limit.

Expected base values: Bacterium Vesicula 1,000,000 Cr; Fungoida Bullarum 3,703,200 Cr; Osseus Pumice 3,156,300 Cr; Tussock Capillum 7,025,800 Cr. Total 14,885,300 Cr (14.89 M in FrameShift / 14.9 M in the supplied OD screenshot).

The shared frontend/Rust fixture checks this exact four-species result and a counterexample above 0.2755 G. Browser acceptance checks all four names, inferred badges, the total and empty sample counts. Species inferred means one supported model candidate for an observed DSS genus; it is not a confirmed biological scan, exhaustive proof against unsupported species, or a credited sale. Colour variants remain outside this change.

Validation: 515 frontend tests passed, both focused Rust prediction tests passed, and 14 focused browser checks passed. TypeScript/combined Preview build and final display acceptance are recorded in the build receipt. Stable Master/public release remain v0.10.3; this correction is in the combined Preview.

[Build receipt](exobiology-argon-verification.json) · [Browser screenshot](screenshots/exobiology-argon/overview-1064x921.png). Native Windows smoke testing and live-game acceptance remain outstanding; the installer has not been installed automatically.
