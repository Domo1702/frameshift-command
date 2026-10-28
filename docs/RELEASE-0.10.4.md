# FrameShift Command 0.10.4

Resolves rocky-ice argon species using precise gravity limits and corrects Capillum's permitted body types. The user's four-genus case now resolves Vesicula, Bullarum, Pumice and Capillum at 14.89 M Cr base value. Unique supported DSS matches are labelled Species inferred; personal biological identification and collected values remain distinct.

[Technical comparison](exobiology-argon-correction.md) and [Preview validation](exobiology-argon-verification.json). Colour variants and live-game acceptance remain outside the automated checks. Stable build/native/updater receipts are added during publication.

Install using Settings → Check for updates or the [official installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.4). Close FrameShift for manual installation. The production identity, data format and updater key are retained. Updater artifacts are cryptographically signed; Windows Authenticode signing is not configured.

For rollback, close FrameShift, retain a private backup of the data folder shown in Diagnostics, and reinstall v0.10.3. Journal files remain read-only.

Validation: TypeScript, 515 frontend tests, two focused Rust prediction tests, 14 focused browser tests and final display acceptance passed before promotion. The signed stable build passed 20 native Explorer workflows across eight window sizes. Installer signature and tampered-installer rejection passed. [Release validation](release-0.10.4-validation.json), [native receipt](release-0.10.4-explorer-native.json).

Published to both private and public repositories from source/tag 5ff834288dace7192e7a91793becace866b4d8b2. The older v0.10.2 executable detected and downloaded v0.10.4 with cryptographic verification; v0.10.4 reports up to date. No installer was executed. Publication receipts: [public](release-0.10.4-public-publication.json), [private](release-0.10.4-private-publication.json), [updater](release-0.10.4-updater-verification.json) and [public README](release-0.10.4-public-readme.json).
