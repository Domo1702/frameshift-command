# Local-first CI/CD

Development remains on the private `2.0.0` branch. Routine pushes no longer execute cloud check or Windows Preview installer jobs (skipped workflow entries may still appear). Run the relevant gates locally before pushing. No release authorization, protected branch rule,
public distribution repository or updater setting is changed.

## Windows / VS Code

From the repository root, install locked dependencies with `npm ci` and install the browser once with
`npx playwright install chromium`. Install the existing Rust, Tauri and native HUD build prerequisites described in
the project documentation. Keep Node 24 and the stable Rust toolchain with rustfmt and clippy.

Use **Terminal > Run Task** and select:

- **FrameShift: Quick verification** — localization, formatting, TypeScript, lint, Vitest and Rust formatting.
- **FrameShift: Full verification** — Quick plus dependency audit, frontend build, Rust Clippy/tests and Playwright.
- **FrameShift: Build Windows Preview** — existing combined Preview builder; local installer only, no publishing.

Equivalent command: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-local.ps1 -Mode Full`
(substitute Quick or Preview as needed). The script stops at the first failing command. If Rust API types change,
run the existing `npm run types` command, review the generated files and commit the intentional updates; the full
cloud check verifies clean regeneration. Do not use the Preview task as a substitute for full validation.

## GitHub Actions

| Workflow | Automatic execution | Manual execution |
| --- | --- | --- |
| Checks | PRs targeting 2.0.0, preview or master; pushes to preview/master; explicit `[ci full]` on 2.0.0 | Yes, when dispatchable |
| Windows check | Relevant native/Rust PRs; explicit `[ci full]` on 2.0.0 | Yes, when dispatchable |
| Windows Preview installer | Only explicit `[build preview]` on 2.0.0 | 2.0.0, when dispatchable |
| Linux build | None | Existing supported branch-specific build |

Markdown-only PRs retain the Checks workflow and skip expensive jobs after classification; unclassified changes
run all checks. Integration pushes and manual checks run all gates. Existing Windows PR path filters remain limited
to native/Rust-related changes. Check the repository's required status contexts before changing these filters.

For a release candidate, run full independent checks on the exact commit, then dispatch Windows Preview installer
and Linux build from the Actions tab with branch `2.0.0`. Preserve the existing package validation, source receipts
and SHA-256 checksums. These builds do not publish. Explicit authorization is required before stable merges or
public distribution. GitHub only offers manual dispatch for workflows present on the default branch. The current master has Linux build,
but not the other three workflows. When dispatch is unavailable, use an explicitly marked push on `2.0.0` instead:

```powershell
# After local checks, from an otherwise clean 2.0.0 working tree:
git commit --allow-empty -m "ci: independent validation [ci full]"
git push origin 2.0.0
# After independent validation succeeds, only when an installer is needed:
git commit --allow-empty -m "build: Windows Preview [build preview]"
git push origin 2.0.0
```

An empty marker commit has the same source tree as its parent, but a different commit SHA; package and validation
receipts must record their actual source revision. To validate and build the same revision in one run, use both
markers on one commit, then review the results before any distribution. The Linux workflow is manually dispatchable
from the Actions tab on `2.0.0`. The stable branch's existing workflows are not changed by this development commit.

Use npm and Cargo download caches; large Rust build output is deliberately not cached to avoid cache storage
pressure and stale platform-specific builds. Existing check concurrency cancels obsolete runs; manually requested
installer builds are not cancelled by new development pushes unless GitHub concurrency replaces a pending run. Playwright artifacts are uploaded on failure only.

Review [Actions](https://github.com/Domo1702/frameshift-command/actions) and
[account billing](https://github.com/settings/billing) after the change. Self-hosted runners and spending limits
are separate account/host decisions, not required for local verification.
