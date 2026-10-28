# FrameShift Command 0.10.6

Tidies Explorer overview text, especially Current System, and makes route discovery visible in a dedicated column. Planet entries lead with the body name and retain their system beneath. Known / New / Unknown describe the relevant recorded discovery flag; system-only stops explicitly describe the arrival star. They do not establish prior landings or first footfall. System Copy, route navigation, scan information and horizontal route numbers are retained.

[Layout details](explorer-overview-tidy.md) and [Preview acceptance](explorer-overview-tidy-verification.json). TypeScript, five route-summary tests and 13 browser checks passed before promotion, including responsive geometry, long labels, discovery scope and clipboard/navigation regressions. The audited Exobiology model and existing data format are unchanged. Stable native/signing/updater receipts are added during publication.

Install using Settings → Check for updates → Update now, or close FrameShift and run the [official installer](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.6). Production data, layouts, identity and updater trust are retained. Updater artifacts are cryptographically signed; Windows Authenticode signing is not configured.

To roll back, close the app, retain a private backup of the data directory shown in Diagnostics and reinstall v0.10.5. Journals remain read-only. Preview stays isolated from production.

The signed stable package passed 20 native Explorer workflows across eight window sizes. Signature verification and tampered-installer rejection passed. [Validation](release-0.10.6-validation.json), [native acceptance](release-0.10.6-explorer-native.json).

Published to the [private source release](https://github.com/Domo1702/frameshift-command/releases/tag/v0.10.6) and [public stable release](https://github.com/Domo1702/frameshift-command-releases/releases/tag/v0.10.6), built from source commit `b6ab35b2b8579b329f482f5a98554d639b087072`. Master and Preview contain this source. Both repository READMEs describe v0.10.6.

The live production feed was verified anonymously. An isolated v0.10.2 application detected v0.10.6, displayed release notes, preserved its update preference and verified the signed download. The current v0.10.6 application correctly reports no update. No installer was executed and the user's installed application was not replaced. [Updater acceptance](release-0.10.6-updater-verification.json), [public publication](release-0.10.6-public-publication.json), [private mirror](release-0.10.6-private-publication.json), [public README](release-0.10.6-public-readme.json).
