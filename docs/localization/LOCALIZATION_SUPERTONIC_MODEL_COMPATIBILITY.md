# Supertonic model compatibility

The pinned Supertonic 3 INT8 model and the installed style indices cover the same six model language codes on both platforms. FrameShift maps British English to `en`, German to `de`, French to `fr`, Spanish to `es`, Russian to `ru` and Brazilian Portuguese to `pt`. These codes select model language without promising a regional accent. [Supertone model card](https://huggingface.co/Supertone/supertonic-3) · [Sherpa Supertonic reference](https://k2-fsa.github.io/sherpa/onnx/tts/supertonic.html)

The name and ID of each of the 45 existing styles stay available. The acceptance sweep used one known-valid speaker ID across all six locales. Qualification of every style and regional pronunciation requires listening review. The previous pack manifest and upstream archives retain their release identity and archive hashes.

The Supertonic 3 weights use BigScience OpenRAIL-M. The upstream sample code uses MIT. Sherpa-ONNX source uses Apache-2.0 and ONNX Runtime uses MIT. eSpeak NG licensing still applies to the upstream components that include it. Runtime and model archives remain explicit upstream downloads or original user imports. The license assessment for public distribution of the exact bundled voice-style provenance remains open. See [runtime attribution](../../data/voices/ATTRIBUTION.txt).
