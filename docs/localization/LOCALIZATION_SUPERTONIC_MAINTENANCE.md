# Supertonic maintenance

The pinned pack is `supertonic-3-int8-sherpa-1.13.8`. It includes quantized duration predictor, text encoder, vector estimator and vocoder, the Unicode index and configuration, and the style table. The pack manifest records the original archive sizes and hashes, extracted-file hashes and target layouts. Voice library provisions the runtime and model into the application data directory from the approved downloads or original archives. The Preview installer delivers the application, notices and bundled voice style table. [Pinned manifest](../../data/voices/supertonic-v1.json) · [Voice setup](../local-ai-voices.md)

`en-GB` maps to `en`, `de-DE` to `de`, `fr-FR` to `fr`, `es-ES` to `es`, `ru-RU` to `ru`, and `pt-BR` to `pt`. Windows uses the application C-API worker and Linux uses the pinned local CLI. The style table contains 45 selectable styles. Sherpa-ONNX is Apache-2.0 and Supertonic 3 and the voice styles have BigScience OpenRAIL-M use restrictions and notice obligations. Keep model assets outside installer history and review redistribution terms before supplying archives to others. [Third-party notices](../../THIRD-PARTY-NOTICES.txt) · [Model licence](../../data/licenses/Supertonic-3-OpenRAIL-M.txt)

The pinned Sherpa download includes an MIT text in `model/LICENSE`. Supertone documents MIT coverage for its sample code and OpenRAIL-M coverage for the model. The packaged OpenRAIL-M notice therefore matters even when the downloaded archive also contains the MIT text. [Supertone model card](https://huggingface.co/Supertone/supertonic-3#license) · [Sherpa-ONNX 1.13.8 licence](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/LICENSE)

Use an existing verified pack and an unused output directory.

```sh
npm run i18n:speech:accept -- --pack /path/to/pack --out /path/to/new-results
```

On Windows add `--app <extracted-Preview.exe>`. The script verifies the local file identities, generates three fixture phrases per locale, checks WAV extents and signal, and writes hashes and elapsed inference timings. The app’s Rust tests exercise localized rendering with arguments, canonical terminology, normalization, queue priority, generation cancellation, deduplication, and errors. The isolated desktop procedure covers playback, pack recovery, output devices and locale changes. [Native acceptance](LOCALIZATION_SPEECH_ACCEPTANCE_TESTS.md) · [L6 and L7 timings](LOCALIZATION_SPEECH_PERFORMANCE.md)

Before upgrading, keep the known-good archives and back up the Preview profile. For a candidate version, review its license, pin new hashes, check the ABI and supported codes, and test old voice IDs, cache compatibility, six-language playback, offline restart, failure recovery and matched-hardware timing. Restore the paired app build and verified old pack to roll back. Change preserved voice IDs only with a reviewed migration.
