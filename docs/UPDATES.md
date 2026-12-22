# Application updates — 0.2.0

The installed Windows app checks three seconds after startup and every six hours while open. A newer release shows an Update available notice across pages with its version, expandable plain-text release notes, Update now and Remind me later. **Settings → Data & Updates → Application Updates** provides a manual Check for updates button, the last successful check time and a saved automatic-check toggle. Turning off automatic checks still permits a manual check. Dismissing a notice hides it for the session; a manual check or a different version brings it back.

The app downloads only after Update now is clicked. Progress supports both known and unknown file sizes. The official Tauri updater verifies the artifact signature before installation; a failed download or signature never reaches the install call. Windows installation closes the app, uses the existing NSIS update mode and requests restart. Settings, builds, journal records and saved WebView preferences use the same application identifier and storage locations. Existing 0.1.24 and earlier installations require one manual installation of 0.2.0 because they contain no updater.

An offline check reports an error in Settings without blocking local features. A previously discovered update remains available after a temporary check failure. Checking, downloading and installing are mutually exclusive; duplicate clicks do not start multiple operations. Browser preview performs no updater requests and has disabled native update controls.

## Distribution and privacy

Source and public stable releases are hosted in [`Domo1702/frameshift-command`](https://github.com/Domo1702/frameshift-command). The updater requests the public [latest.json feed](https://github.com/Domo1702/frameshift-command/releases/latest/download/latest.json) and installer bytes over HTTPS. No GitHub login or account token is embedded in the app. These requests reveal the normal network address and software request headers, without sending commander, location, inventory, journal data or AI credentials. These software checks are separate from the EDSM, Spansh and AI settings, and also apply in simulated replay.

Existing 2.0.0 installations still use the legacy `frameshift-command-releases` feed compiled into that version. Keep that repository available until a signed 2.0.1 `latest.json` and installer are published there as a one-time bridge, or users install 2.0.1 manually. The bridge manifest must point to a signed 2.0.1 installer in the legacy repository. After 2.0.1 is published, newer releases can use the single-repository feed above. Do not remove the legacy repository before the bridge and download links are verified.

The public verification key is embedded in `tauri.conf.json`. Signatures are mandatory and the native version comparator rejects equal/older versions. Renderer code cannot configure arbitrary endpoints or signing keys. Update signature signing is separate from Windows Authenticode signing; this build still has no Windows publisher certificate.

## Building and publishing

The existing signing key and DPAPI-protected password are in ignored `.tools/update-signing`. File ACLs allow the current Windows user only. `scripts/build-desktop.ps1` loads them into the build process and clears the environment afterward. It also supports externally supplied `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, for a separately provisioned publisher. No secrets belong in Git or a release asset.

Preserve the original signing key and its password securely. The local password file is tied to the current Windows account/machine; copying it alone to another machine does not make it usable. Keep a secure backup/recovery method before moving publisher machines or removing the ignored tools directory. A new signing key cannot sign updates for existing installations that trust the old public key. `initialize-updater-signing.ps1` is for initial provisioning and refuses to replace an existing key.

For future releases, increase the versions consistently in package/lock, Cargo/lock, Tauri configuration and visible/exported version strings. Write reviewed release notes, run appropriate checks, then:

```powershell
./scripts/build-desktop.ps1
node scripts/publish-update.mjs --notes=docs/release-notes-VERSION.txt
# Review generated docs/release.json and target/release/bundle/nsis/latest.json.
node scripts/publish-update.mjs --notes=docs/release-notes-VERSION.txt --publish
```

The publisher obtains existing GitHub credentials only in memory on the publishing machine. It verifies account identity and administration access to the source repository; allows only the installer, its signature, latest.json and the optional Linux packages; verifies uploaded sizes/digests; and publishes the draft only after the assets are complete. It refuses to replace a newer release and refuses mismatched existing artifacts. Signature files and metadata are public and contain no signing secret.

## Verification

Ten added controller/UI tests cover startup and six-hour timing, opt-out, manual checks, concurrent operations, dismissal/new versions, offline retry, release notes as text, progress, signature failure and installation ordering. The full 89-test frontend suite, 31 backend tests and five affected Edge flows pass.

`scripts/app-updates-smoke.mjs` launches a preserved 0.1.25 executable with synthetic journals and isolated SQLite/WebView directories. It checks the real public feed, release notes, fitted notice at 1080×1920, 560×1000 and 1440×1000, saved opt-out after reload, manual checks and a real signature-verified download. The corrected smoke invokes check/download only and never invokes install. `UPDATE_TEST_APP` selects an executable; `--current` checks that the current release has no update. Evidence is in `app-updates-verification.json` and the native screenshots.

During an earlier test, a JavaScript interception of install was ineffective, and the updater installed 0.1.26 into the normal installed-app location. This was disclosed immediately. The installed payload SHA-256 matched the payload extracted from its signed installer; the real journal database and WAL/SHM modification times remained from 2026-10-12, preceding the test. The executable was upgraded while journal data remained untouched. The smoke now avoids installation entirely. This proves the installer executed, but it is not a clean-machine or interactive restart verification of the final 0.2.0 release.
