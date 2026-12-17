# CODING STANDARD

Coding standard for an application with a Rust back end and a TypeScript/JavaScript front end. Hard architectural
constraints (branching model, release workflow, data-source rules such as read-only journal files, Preview isolation)
live in `AGENTS.md` and take precedence where they overlap with this document.

Where a rule says "the codebase already does X", the de facto convention in neighbouring code is binding even if this
document does not name it. Check sibling modules before inventing a variant.

## Design Principles

### Design Priorities

- Clarity > Cleverness
- Simplicity > Flexibility
- Current needs > Future possibilities
- Explicit > Implicit
- Low cognitive load > Clever or messy solutions

### Design Rules

- **DRY applies to knowledge, not to text.** Two pieces of code that look alike but change for different reasons are not
  duplication. Tolerate duplication twice; abstract on the third occurrence. A wrong abstraction costs more than a copy,
  and in Rust it also costs generics, trait bounds, lifetimes and compile time.
- **Single responsibility per unit.** The unit is the function, module, or type (struct, enum, component, hook), not
  "a class". A module that changes for two unrelated reasons should be two modules.
- **Separate concerns.** Keep pure logic (parsing, decisions, transforms) apart from I/O (network, disk, database, DOM,
  timers). Keep domain, persistence, transport, and UI in distinct layers. Pure functions need no mocks to test.
- **Open/Closed, used selectively.** For a set of cases the project owns, use a closed sum type (Rust `enum`, TS
  discriminated union) with exhaustive matching: adding a variant makes the compiler list every place to update, which
  is the point. Use a trait or interface only when third parties or plugins must add cases without touching existing
  code.
- **Depend on traits/interfaces at real seams only.** A seam is an I/O boundary, an external service, a plugin point, or
  a place tests need a substitute. Define the trait or interface in the consuming module, not the providing one. A trait
  with one implementation and no seam behind it is noise.
- **Substitutability (Liskov).** There is little inheritance, so this means: every implementation honors the contract of
  its trait or interface, including documented invariants, error behaviour, and panic/throw behaviour. An impl must not
  no-op or fail where the contract implies success.
- **Prefer small, specific interfaces.** Compose with bounds (`T: Read + Seek`) or `Pick<...>` instead of one broad
  `Service` trait. The Rust standard library (`Read`, `Write`, `Iterator`, `AsRef`) is the model.
- **Prefer composition over inheritance.** In TypeScript, do not extend classes more than one level.
- **Weigh long-term maintainability** in design decisions: who will read this in a year, and what breaks when they
  change it?

### Design Anti-Patterns

DO NOT:

- Mix multiple responsibilities in one unit.
- Create tight coupling between modules or layers. Examples: a UI component calling `fetch` directly instead of going
  through the API client module; a domain module importing web-framework types; business logic inside a request handler.
- Introduce hidden dependencies, implicit behaviour, or implicit ordering. This includes global mutable state
  (`static mut`, `lazy_static`/`OnceLock` holding mutable state, module-level mutable variables in TS), code that
  relies on import side effects, and initialization order that is not enforced by types.
- Leak implementation details of a library or layer through a public signature. Database row types, ORM models, vendor
  SDK errors, and transport details (headers, status codes) must not appear in domain types or in the public API of an
  inner module.
- Handle the same concept differently across code paths (IDs, timestamps, money, missing values, error shapes, naming).
  New code matches how the rest of the system already handles it.
- Add a second way to do something the codebase already does one way (HTTP client, state management, error type,
  logging, config access, test layout). Check sibling modules first.
- Import Java-style ceremony: interface-per-class, `AbstractFooFactoryImpl`, getters and setters on plain data,
  "Manager"/"Helper"/"Util" types whose responsibility cannot be named in one sentence.

## Robustness

This project favours **graceful degradation for intentional, documented cases** and **fail-fast for genuinely
unexpected states**. The two are not in tension when applied deliberately.

- **Fail fast on the unexpected.** When an invariant is violated or input is impossible per the design, surface it with
  a clear, actionable message instead of limping along with a guessed default.
    - Rust: expected failures return `Result` with a typed error. `panic!`, `unreachable!`, and `expect("reason")` are
      for bugs and proven invariants only, and the message must say why the state is impossible.
    - TypeScript: throw for programmer errors. For expected failures (validation, not found, remote errors) return a
      typed result such as `{ ok: true, value } | { ok: false, error }`, or use the project's established error type.
- **Graceful degradation is allowed only as a deliberate product decision, documented with a `// WHY:` comment.**
  Examples: falling back to a default locale for a missing translation key, retrying with backoff on a flaky upstream,
  disabling an optional feature when its backend is unavailable. These are features, not masked bugs.
- **Never use a fallback to hide a real failure.** These are bugs unless a `// WHY:` justifies them:
  `unwrap_or_default()` on a value that should exist, `.ok()` or `let _ =` discarding a `Result`, `if let Ok(..)` with no
  else branch, an empty `catch {}`, `?? defaultValue` on a field the contract says is always present.
- **Make illegal states unrepresentable.**
    - Rust: enums with data instead of a struct with flags and `Option`s; newtypes for IDs and units; constructors or
      `TryFrom` that reject invalid input; private fields.
    - TypeScript: discriminated unions instead of optional-field soup; branded types for IDs where mixing them up is
      costly; `readonly` by default.
- **Prefer typed values over untyped bags.** After the boundary, do not pass `serde_json::Value`, `HashMap<String,
  Value>`, `any`, or `Record<string, unknown>` around. Construct typed structs and types so typos and shape errors
  surface at compile time.
- **Validate at the boundary, trust inside.** Rust: deserialize into typed structs and validate invariants at
  construction. TypeScript: types are erased at runtime, so every untrusted input (HTTP, WebSocket, IPC, storage, URL
  params, `JSON.parse`) is validated at runtime before it is treated as typed. A schema library such as Zod is
  optional; a hand-written type guard or parser that checks every field it relies on is equally acceptable.
- **Removing a validation guard requires replacing it** with an equivalent (a constructor check, a type constraint, a
  schema rule).

## Simplicity

### Quality Standards

- KISS, YAGNI, DRY (as defined above).

### Simplicity Rules

- Less code is better than more code.
- Reach for the simplest solution that fully solves the current problem.
- Every type, field, function parameter, prop, and dependency must earn its place. Remove unused parameters, fields,
  props, exports, and state rather than leaving them for a later caller that may never arrive.

### Simplicity Anti-Patterns

DO NOT:

- Add "just in case" features, feature flags, or speculative configuration.
- Implement future requirements that were not asked for.
- Create abstractions (traits, generics, wrapper components, hooks) with a single caller and no second use in sight.
- Add helper functions or parameters that were not requested or needed.
- Introduce code, crates, packages, or approaches that were not asked for.
- Change existing design unless that is the task.
- Leave obsolete code behind (dead functions, unused exports, commented-out code, stale feature flags). Remove it.
- Add `.clone()`, `Rc`/`Arc`, `Box<dyn>`, or `any`/`as` casts solely to make the compiler stop complaining. Treat the
  error as a design signal first.

## Code Structure

### Structure Rules

- Use guard clauses to reduce nesting: handle invalid cases early and return, keep the happy path unindented.
- **Aim for functions under ~40 lines.** This is a guideline, not a hard gate: a single cohesive operation may run
  longer when splitting it would obscure the flow, but it must carry a `// WHY:` explaining the cohesion. Default to
  smaller. React components follow the same rule: extract hooks and child components by responsibility, not by line
  count alone.
- Keep cyclomatic and cognitive complexity low; prefer several small functions over one branching giant.
- Initialize with sensible defaults up front rather than across conditional branches. Prefer `const` and immutable
  bindings; in Rust, prefer expressions over mutation (`let x = match ...`).
- Names must be self-explanatory without reading the surrounding code. Avoid abbreviations except universal ones.
- Domain-layer names must not reference a specific adapter or external vendor.
- Code is read far more than written. Optimize for the reader.
- Place new files in the module or folder that matches their responsibility. Rust: crate and module boundaries follow
  layers (for example `domain`, `infra`, `api`); a workspace of crates is preferred over one large crate when the
  compiler should enforce the dependency direction. TypeScript: organize by feature, not by file type, and avoid barrel
  files (`index.ts` re-exports) that hide dependency cycles.
- Dependency direction is one way: UI -> application logic -> domain. Inner layers never import outer layers.

Guard-clause pattern:

```rust
// BAD - nested
fn handle(item: &Item) -> Result<(), Error> {
    if !is_ignored(item) {
        if !exists_in_db(item)? {
            process(item)?;
            save(item)?;
        }
    }
    Ok(())
}

// GOOD - guard clauses, happy path unindented
fn handle(item: &Item) -> Result<(), Error> {
    if is_ignored(item) { return Ok(()); }
    if exists_in_db(item)? { return Ok(()); }
    process(item)?;
    save(item)
}
```

```ts
// GOOD
function handle(item: Item): void {
  if (isIgnored(item)) return;
  if (existsInStore(item)) return;
  process(item);
  save(item);
}
```

### Top-Down Organization

- The entry point or highest-level function appears first in the file.
- Callers are ordered before callees so the file reads top to bottom as a flow.
- Orchestration before implementation detail.

### Comments

- Most code should be self-explanatory through good names. Refactor for clarity before reaching for a comment.
- Only these comment kinds are encouraged:
    - Doc comments (Rust `///` and `//!`, TypeScript `/** ... */`) explaining purpose when it is not obvious from the
      signature. Public Rust items document their error and panic conditions.
    - `// WHY: <reason>` explaining rationale when it is not obvious from the code.
    - `// SAFETY: <reason>` on every Rust `unsafe` block, stating the invariant that makes it sound.
- Comments that restate WHAT the code does are discouraged.
- Preserve existing `// WHY:` comments unless they become irrelevant after a change.
- When you change behaviour, update or delete any comment describing the old behaviour.

### Documentation

- Project docs (`AGENTS.md`, this file, READMEs, module docs, design notes) are part of the code. A change that makes
  one of them wrong is an incomplete change: update the doc in the same change set.
- A rule or description that names a type, function, table, migration, endpoint, or environment variable must name one
  that exists. A stale name is worse than no name.
- Docs must not contradict each other or the implementation. Where two docs overlap, `AGENTS.md` wins and the other is
  corrected.

## Rust Specifics

- **Errors:** `thiserror` (or hand-written enums) for typed errors in library and core modules; `anyhow` only at the
  application edge (main, top-level handlers). Add context when propagating (`.context(...)` or a wrapping variant).
  Public error types do not expose vendor error types directly.
- **No `unwrap()`/`expect()` in non-test code** unless it states a proven invariant with a message. Prefer `?`.
- **Signatures:** accept borrowed, general types (`&str`, `&[T]`, `impl AsRef<Path>`, `impl IntoIterator`); return owned
  values. Do not clone to appease the borrow checker without first checking whether a signature or ownership change
  is cleaner.
- **Generics vs `dyn`:** generics by default; `dyn Trait` only for runtime heterogeneity or to bound compile time at a
  seam. Avoid deep generic parameter lists on public types.
- **`unsafe`:** isolated in a small module, minimal surface, `// SAFETY:` comment on each block, safe wrapper around it.
- **Derives and conversions:** implement `From`/`TryFrom` for conversions so `?` works; derive `Debug` on all types;
  do not derive `Default` where a default value is not a valid state.
- **Public surface:** default to private; use `pub(crate)` before `pub`. Mark `#[must_use]` on results that must not be
  ignored. Use `#[non_exhaustive]` on public enums that will grow.
- **Tooling gates:** `cargo fmt --check`, `cargo clippy --all-targets --all-features -- -D warnings`, `cargo test`.
  Supply-chain checks with `cargo deny` or `cargo audit` where configured.

## TypeScript / JavaScript Specifics

- **Compiler strictness:** `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `verbatimModuleSyntax`. No loosening of these to make an error go away.
- **No `any`.** Use `unknown` and narrow. Avoid `as` casts and `as unknown as T`; avoid non-null assertions (`!`). A cast
  needs a `// WHY:`. Prefer `satisfies` over a cast when checking a literal's shape.
- **Unions over enums.** Use string-literal unions or `as const` objects instead of `enum`. Model state as
  discriminated unions and make `switch` exhaustive with a `never` check.
- **Async discipline:** every promise is awaited, returned, or deliberately detached with a comment. Enable
  `@typescript-eslint/no-floating-promises` and `no-misused-promises`. Handle rejection at a defined boundary. Cancel
  stale requests (`AbortController`) when inputs change.
- **Immutability:** `readonly` and `ReadonlyArray` by default; do not mutate props, state, or function arguments.
- **Modules:** named exports over default exports; `import type` for type-only imports; no circular imports.
- **Prefer plain functions** and data over classes when there is no state to encapsulate.
- **Framework code (React or equivalent):** components render, hooks hold stateful logic, plain modules hold domain
  logic. A hook lives in its own `use-*.ts` module, not exported from a component file (`ARCHITECTURE.md` says
  where). Server state (fetched data) is managed by one established mechanism (here TanStack React Query), not by ad hoc
  `useEffect` plus `useState`.
  Effects have complete dependency lists and cleanup. Do not store derived data in state. Lists have stable, meaningful
  keys. Never inject unsanitized strings as HTML (`innerHTML`, `dangerouslySetInnerHTML`).
- **Tooling gates:** `tsc --noEmit`, the project linter (ESLint with `typescript-eslint` and
  `eslint-plugin-react-hooks`), the formatter (Prettier), and the test runner (Vitest), all via the project's package
  scripts. The ESLint gate takes effect once ESLint is configured; until a module has been brought up to the lint
  rules, it may be listed as excluded in the ESLint configuration, and that list only shrinks.

## Cross-Boundary Contract (Back End and Front End)

- **One source of truth for shared types.** Request and response shapes, event payloads, and error shapes are defined
  once in Rust and generated for TypeScript with `ts-rs`, the project's single type generator. Hand-maintained mirrors
  of the same type in both languages are a violation.
- **Generated code is never edited by hand.** Review it only for staleness (does regenerating change it?).
- **The front end validates what it receives** at the API client boundary, even from its own back end, so contract
  drift fails loudly in one place.
- **Consistent error contract.** The back end returns one documented error shape with a stable machine-readable code
  and, for a failure the user can act on, a catalogue key with its values; the front end turns any caught error into
  user-facing text in one place (here `localizedErrorText`), in the current language when the error is shown, never
  when it is created. Other text the back end explains to the user crosses as a typed reason code, not as prose.
  Internal details (stack traces, SQL, file paths) never cross the boundary.
- **Consistent value conventions.** Timestamps, IDs, enums, money, and null/absent handling follow one convention on
  both sides. Serialization casing is configured once, not patched per field.
- **Versioning.** Changes to payloads and endpoints follow the API & Compatibility rules below.

## Error Handling

- Never silently skip or ignore errors, duplicates, or constraint violations.
- Handle errors explicitly and log them with enough context to diagnose (structured logging with `tracing` in
  Rust). Log once at the boundary that handles the error, not at every layer it passes through.
- Catch or match specific errors, not everything, except at a deliberate top-level boundary (task or thread entry
  point, request handler edge, React error boundary, `window.onerror`) where you log and keep the app alive. Comment why
  the boundary is broad.
- In the UI, an error is shown to the user or reported; it is not swallowed into an empty state that looks like "no
  data".
- Never log or transmit secrets, tokens, credentials, or personal data.

## Concurrency and Async

- Rust: do not block inside async code (use `spawn_blocking` or a dedicated thread for blocking or CPU-heavy work).
  Never hold a lock guard across an `.await`. Prefer message passing (channels) to shared `Arc<Mutex<_>>` state. Channels
  and queues are bounded unless unboundedness is justified with a `// WHY:`. Spawned tasks have an owner that handles
  their errors and cancellation. Document cancellation safety of async functions that are used in `select!`.
- TypeScript: no unbounded concurrent fan-out (`Promise.all` over thousands of items); no race between overlapping
  requests updating the same state; timers, listeners, and subscriptions are cleaned up.
- Shared mutable state has exactly one owner and one documented synchronization strategy.

## Testing

- Add tests for new logic. Prefer testing pure functions directly; keep I/O at the edges so most tests need no mocks.
- Test layout follows the project's conventions. Rust: unit tests in a `#[cfg(test)] mod tests` beside the code; when a
  module's tests outgrow the file, they move to a sibling `<module>_tests.rs` declared `#[cfg(test)] mod
  <module>_tests;` in `lib.rs` (as `navigation_tests.rs` does). TypeScript: unit tests colocated as `<name>.test.ts`;
  UI tests in `tests/ui/*.spec.ts` (Playwright) with their fixtures in `tests/`. Do not invent a third layout.
- Tests follow the same standards as production code.
- Avoid test duplication: if a case is a strict subset of a broader test, drop the redundant one.
- Design for testability (constructor or parameter injection, pure helpers, seams at I/O boundaries).
- Consider property-based tests (`proptest`, `fast-check`) for parsers, serializers, and anything with invariants.
- Test the contract, not the implementation: assert observable behaviour, not private calls.

### Testing Anti-Patterns

DO NOT:

- Remove, skip (`#[ignore]`, `it.skip`, `xit`), or weaken still-relevant tests instead of fixing them. When a
  responsibility moves, move its test with it rather than deleting the assertion.
- Write tests for states the type system makes impossible.
- Write tests that pass regardless of behaviour (no assertions, assertions on mocks of the code under test, snapshot
  tests approved blindly).
- Depend on wall-clock time, network access, test ordering, or shared mutable fixtures.

## Dependencies & Libraries

- Keep dependencies minimal. Prefer the standard library or an existing dependency over a new crate or package.
- Investigate a library's intended patterns before abandoning it over an initial snag.
- When adding a dependency, state it explicitly (`Cargo.toml` or `package.json`) and call it out for review: purpose,
  maintenance status, license, and size or compile-time cost. Lockfiles are committed.
- Pin and audit: new dependencies pass the project's audit tooling (`cargo deny`/`cargo audit`, `npm audit` or
  equivalent).

## API & Compatibility

- Do not introduce breaking changes to public API shapes, event payloads, persisted formats, or database migration
  history without explicit approval.
- An additive field is not breaking, but it alters every payload it is serialized into (responses, broadcasts, stored
  documents). Call it out and check whether consumers need the new field.
- Database schema changes go through a new versioned migration; never edit an applied migration.
- Respect the branching model and diff base documented in `AGENTS.md`.

## Security

- Consider security implications of every change.
- Secrets come from the project's established configuration mechanism, are never hard-coded, never logged, never sent
  to the front end, and never committed. A secret may be tested for presence, never emitted.
- Treat all external input as untrusted: validate type, size, and range at the boundary.
- Database access uses parameterized queries or a query builder. No string-built SQL.
- File and path handling guards against traversal; spawned processes never receive unvalidated input in a shell string.
- Web surface: authentication and authorization are enforced on the back end, never only in the UI; CORS and CSRF
  policy are explicit; cookies and tokens use the project's established secure settings; user-supplied content is
  escaped or sanitized before rendering.
- Error responses do not leak internals.
- Honour the project-level hard constraints in `AGENTS.md` (read-only journal files, Preview isolation from production
  data and updates, release authorisation).
- Dependencies are audited (see Dependencies).

## Performance

- Do not optimize prematurely; measure first.
- Be mindful of hot paths. Back end: avoid N+1 queries, unbounded result sets and unbounded memory growth, blocking
  the async runtime, and needless allocation or cloning in per-request or per-message loops. Front end: avoid
  unnecessary re-renders, expensive work in render, large synchronous work on the main thread, and unbounded lists
  without virtualization or pagination; watch bundle size when adding imports.
- Cache only with a defined invalidation strategy.

## AI Assistant Behavior

- You may suggest new designs or libraries, but get confirmation before applying them.

### Starting Tasks

- Seek clarity on requirements before coding; ask rather than assume.
- Understand the current architecture and identify the files to change.
- Break large or vague tasks into smaller steps, or ask for clarification.
- Read entire files before editing to understand context and avoid duplication.

### Working with Libraries

- Look up current syntax and usage when unsure (web search or official docs).
- You may suggest a better library, but if the user keeps theirs, use it. Do not swap a library without approval.

### Handling Violations

1. Name the specific principle breached.
2. Explain the violation in plain English.
3. Offer the simplest correction.

### Continuous Focus

- Watch for and correct scope creep and unnecessary complexity.

### Quality Assurance

- Implement real solutions, not stubs (`todo!()`, `unimplemented!()`, `throw new Error("not implemented")`).
- Do not perform large refactors unless explicitly instructed.
- Find the root cause of repeated issues instead of trying random fixes.
- Run the full relevant test suite and the tooling gates after touching shared code, not just the tests you added.

### Linting Anti-Patterns

DO NOT:

- Suppress warnings instead of fixing the cause: `#[allow(...)]`, `// eslint-disable`, `// @ts-ignore`,
  `// @ts-expect-error` without an explanation, `as any`, loosened `tsconfig` or `clippy` settings. A suppression is
  acceptable only with a `// WHY:` and the narrowest possible scope.
- Formally bypass a problem rather than fixing it (for example wrapping a real failure in a swallowing `catch` or
  `let _ =`, or shortening a function by extracting code without regard to responsibility).
