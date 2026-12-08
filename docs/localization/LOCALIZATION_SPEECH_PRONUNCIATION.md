# Speech pronunciation

Speech uses the same canonical reference resources as L3. A unique commodity or material ID/name can resolve to the requested language from the EDDI subset. Other recognizable names can use the existing bounded identity, and scientific species names use the bundled exobiology reference where identified. The game identifier and all visual names remain canonical.

The existing English `F S D` spelling stays in the navigation warning. The Russian warning uses a Russian drive name to avoid inserting Latin letters in that phrase. This is authored speech wording. A verified phonetic override dictionary requires listening evidence, which is still pending. The initial review list includes FSD, SCO, AX, NPC, SRV, proper names, scientific species, credit readout and procedural system names. No SSML or pronunciation-control syntax is required by the pipeline.

## Correcting pronunciation

1. Record the speech locale, style, phrase key, canonical item ID where applicable, and the expected reading. Use synthetic values for system names and numbers.
2. Produce a baseline recording with the pinned pack. The inference acceptance command includes the FSD warning and can be repeated after editing an authored phrase. Test interpolated terms through the corresponding in-app sample or native gameplay fixture.
3. Keep the edit in the locale’s speech template. Preserve arguments for ship, manufacturer, module, resource, biological species, numeric values and units. For a future term override, require an exact locale and canonical item match, a scoped speech-only label, and before/after review evidence. Current term resolution uses the canonical reference data.
4. Run `npm run i18n:speech` and the Rust speech tests. Verify the locale, empty/invalid text handling, and unaffected samples. Ask a native speaker to compare the clips in context before marking the finding approved.

Real inference, actual output completion and listener approval have separate evidence. [Maintenance](LOCALIZATION_SUPERTONIC_MAINTENANCE.md) · [Acceptance](LOCALIZATION_SPEECH_ACCEPTANCE_TESTS.md)
