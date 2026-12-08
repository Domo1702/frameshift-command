# Translation contributions

Export one locale and namespace per packet and inspect it before sharing through the approved channel. An export includes catalogue copy and curated context, with no repository metadata or journal reads. Community distribution of a packet or recording requires the corresponding sharing approval.

1. Import an incoming packet with `npm run i18n:import -- --input <packet.json>`. Current translated values and the English/context fingerprint detect concurrent edits. Obsolete or duplicate keys, malformed bytes, new markup, wrong arguments and attempts to edit approved rows produce an error.
2. Read the resulting changes, render the target application and obtain review for the affected text. Scope evidence to its key, locale, Preview build, scenario and reviewer conclusion. If wording changed since export, issue a fresh packet.
3. Generate an unapplied patch with `--patch <new-file.patch>`. Inspect it and run `git apply --check -- <file.patch>`. Apply it through the ordinary source review process when approved.
4. Record acceptance in the review register with a SHA-256 of the UTF-8 translated value and an evidence reference. A correction to an already reviewed string requires a maintainer to withdraw its existing approval through review and update the record.
5. Run `npm run i18n:check`, the affected app tests and review the Git diff before merge. The packet and patch are transient review material. The catalogue diff, approval record and reviewed evidence establish the audit trail.

Keep the approved locale status in the registry and update it only when its required review is complete. [Native review](LOCALIZATION_NATIVE_SPEAKER_REVIEW.md) · [Tool commands](LOCALIZATION_TRANSLATION_TOOLING.md)
