# Supertonic runtime

The managed pack is `supertonic-3-int8-sherpa-1.13.8`. The app uses CPU inference, two threads by default, ten flow steps and the existing profile speed, volume and output routing.

On Windows the pinned CLI accepts narrow arguments. Its own diagnostic echo showed altered Cyrillic and accented Latin characters even when generation succeeded. FrameShift now starts its executable in a worker mode that accepts a bounded UTF-8 request on stdin. The worker explicitly loads the verified ONNX Runtime DLL before the Sherpa C API DLL, then gives Sherpa the UTF-8 utterance and model language code. Explicit loading is necessary on hosts that have an older system ONNX Runtime. Model paths are relative to the verified model directory and WAV output uses a Windows-native path. [Pinned C API](https://github.com/k2-fsa/sherpa-onnx/blob/v1.13.8/sherpa-onnx/c-api/c-api.h)

New Windows imports extract the additional 4,605,952-byte C API DLL from the existing runtime archive. An existing verified pack can import the original Windows runtime archive or download that same archive from Voice Library. The model and voice styles stay in the installed pack. The old CLI is available for existing ASCII English playback until the runtime update is installed. Offline provisioning still uses the original pinned archives and the existing manifest validation.

Linux passes the model language code and UTF-8 text to the pinned CLI as a single positional argument. Playback uses the existing desktop audio path. Native Linux runtime and package validation are pending.
