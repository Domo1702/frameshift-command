# Speech performance

The Windows sweep starts a fresh process for each sample with pinned Supertonic 3 INT8, speaker 0, two CPU threads, ten flow steps and speed 0.85. Elapsed time spans process launch through a valid WAV. Inference and model initialization are included together. Every output was non-silent, mono 16-bit PCM at 44.1 kHz.

| Locale | WAVs | Median cold time | Median duration | Median real-time factor |
| --- | ---: | ---: | ---: | ---: |
| en-GB | 11 | 1.553 s | 4.64 s | 0.34 |
| de-DE | 11 | 1.873 s | 4.57 s | 0.47 |
| fr-FR | 11 | 1.754 s | 5.67 s | 0.49 |
| es-ES | 11 | 1.557 s | 5.37 s | 0.30 |
| ru-RU | 11 | 1.811 s | 6.21 s | 0.29 |
| pt-BR | 11 | 1.654 s | 5.13 s | 0.32 |

The existing architecture keeps no model resident. Warm playback means a verified WAV cache hit. The app’s local metrics expose generation elapsed time, locale, cache use and sampled Windows peak working set. Timing for Linux, isolated model loading, CPU utilization, concurrent gameplay and drive-specific latency remains open.
