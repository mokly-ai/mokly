# Failed base reads lose their cause as unknown

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from the branch
  `conductor/rust-rebuild-150-process-tree-stops`. The root-cause trace of
  finding 8 found it.
- **Location:** `crates/mokly-source-interface/src/error.rs:97` to line 114,
  `crates/mokly-catalogue/src/config.rs:34` to line 61, in `Loader::load`,
  and `:176` to line 182, in `source_failure`,
  `crates/mokly-compare/src/git_failures.rs:16` to line 56,
  `crates/mokly-cli/src/changes_diagnostics.rs:35` to line 40, and
  `crates/mokly-compare/tests/engine_support/mod.rs:192` to line 202, in
  `prepared_graph`, which `prepare` calls at line 180.
- **Reason:** The code is older than the branch that found it, and the fix
  changes a diagnostic that a protocol page specifies.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Source tree:** the read boundary of a catalogue, either the working
    tree or a base `GitTree`, defined in `crates/mokly-source-interface`.
  - **Catalogue caller:** a function in `crates/mokly-catalogue` that turns a
    failed source read into a `config-invalid` issue.
  - **Stored failure:** the first fatal failure that a base `GitTree` keeps,
    or its first limit when no fatal failure occurs.
  - **Conversion failure:** a checkout filter or conversion of a base file
    that fails, reaches its time limit, or passes a byte bound.
- **Background:**
  - `GitTree::failed`, at `crates/mokly-compare/src/git_failures.rs:16` to
    line 56, turns each failed base read into a `SourceError`.
  - It turns a conversion failure into `SourceError::Unavailable`, with the
    safe message "base resource {path} is unavailable: {cause}". A conversion
    failure never becomes the stored failure.
  - It turns each other failure into `SourceError::Internal`, which wraps the
    typed Git error. It also keeps that failure as the stored failure.
  - `SourceError::code`, at `crates/mokly-source-interface/src/error.rs:97` to
    line 114, returns "unknown" for each error that is not `Io`.
  - The config loader, `Loader::load`, passes each failed read at
    `crates/mokly-catalogue/src/config.rs:57` and line 61 to
    `source_failure`, at line 176 to line 182. It formats the path and that
    code as a `config-invalid` issue. So a failed base read gives
    "mokly.config.json: unknown".
  - The issue holds only that text, so its cause is lost.
  - More catalogue callers build the same text from `code()`:
    - `project` at `config.rs:154`, with the code at line 169, runs in each base load. It receives base Git failures.
    - `validate_inputs` at `config_inputs.rs:43`, with the code at line 164, and `confined`, through `confined_at` at `:201`, with the code at line 225, receive base Git failures only when
      the base configuration has a setting that they check.
    - The first checks `watch.rules[].paths`. The second checks `renderer`,
      `moduleResolution.packageRoots`, and each local path of a `stylesheets`
      rule. A local path is not a URL and does not start with `$`.
    - The error arm of `configuration_alias` at `config_paths.rs:228-230` receives no base read. `GitTree::project` returns
      its input path unchanged, so `configuration_alias` returns at
      `config_paths.rs:217-219` before any read.
    - `find` at `config.rs:136`, with its failed read at line 145, runs only without an explicit file. The base `loader.load` call in
      `crates/mokly-cli/src/changes_base_sources.rs:102` passes one, so only the test
      fixture below reaches it.
    - `crates/mokly-catalogue/src/discovery_walk.rs:90` and `:120` handle
      directory and file lookup failures.
      `crates/mokly-catalogue/src/discovery_folders.rs:122` handles a
      `_folder.json` read failure. Each can receive a base Git failure.
    - `preparation.rs:128` and `:170` run in the base preparation. They
      receive base Git failures.
    - `discovery.rs:116` reads only an output path. The base `discovery.discover` call at
      `changes_base_sources.rs:127` passes none, so it receives no Git failure.
  - In a build, `crates/mokly-compare/src/base_classification.rs:134-145`
    reports the stored failure before the catalogue error. A genuine Git
    failure then fails the command as `git-failed`, with its cause.
  - A conversion failure is not the stored failure. In `build` and
    `publish`, `crates/mokly-cli/src/changes_policy.rs:22` to line 27 then
    makes Changes unavailable with the reason "base validation failed".
  - `crates/mokly-cli/src/changes_diagnostics.rs:35` to line 40 builds the
    detail, and `diagnostics` at `crates/mokly-cli/src/changes_output.rs:132`
    to line 165 prints it, with the detail line at line 149 to line 155: "base {commit}: [mokly/config-invalid] mokly.config.json:
    unknown". The safe conversion message is lost.
  - `build` and `publish` print that detail line with no hint, at
    `changes_output.rs:132` to line 165. This follows
    `docs/protocol/mokly-base-preparation.md:108-110`
    ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
    "Internal failures remain comparison failures."), which makes
    base diagnostics detail lines.
  - Serve prints the same failure as a `review-invalid` error block, at
    `crates/mokly-cli/src/serve_changes.rs:223` to line 236. Its detail holds
    the same "unknown" text.
  - In rich mode, that block ends with the hint "Fix the reported comparison
    input and retry.", the hint of `Code::ReviewInvalid` at
    `crates/mokly-cli/src/codes.rs:117`.
  - Serve rich mode also prints a `! Changes unavailable` line with that
    detail, through `changes_unavailable` at
    `crates/mokly-cli/src/serve_output.rs:228` to line 237.
  - Serve gives no "base validation failed" reason. Only
    `crates/mokly-cli/src/build_changes.rs:79` and `:132` reach
    `changes_policy::unavailable`, through `changes_diagnostics::unavailable`,
    which calls it at `crates/mokly-cli/src/changes_diagnostics.rs:98`.
  - That path shows no `base-conversion` warning, because
    `base_classification.rs:243-245` adds those warnings only to a successful
    result.
  - `crates/mokly-cli/src/build_output.rs:212-218` prints a
    `config-invalid` issue of the head build. Head reads use the working tree,
    so no base read reaches that output.
  - The test fixture `prepared_graph`, at
    `crates/mokly-compare/tests/engine_support/mod.rs:192` to line 202, which
    `prepare` calls at line 180, loads a base `GitTree` without its stored
    failure. So a Git failure in a compare test shows only "unknown".
  - The macOS CI of commit `3960484b`, which is not in the local repository
    at `4c31c0cb8`, showed this in the test
    `referenced_resource_edits_stay_ready_and_missing_targets_fail`. Its log
    held this error:

    ```text
    Catalogue { source: Config(Issue { code: ConfigInvalid, message: "mokly.config.json: unknown", ... }) }
    ```

  - The trace inferred its cause from the code: a Git child that exited
    before attachment. The log did not show it.
  - The code is the same on `origin/main` before this branch.
    `SourceError::code` dates from the Rust rebuild `d935e6a6` of 2026-10-25.
  - The protocol rules for this case:
    - `docs/protocol/mokly-base-preparation.md:52` to line 55
      ([Sources](../../docs/protocol/mokly-base-preparation.md#sources): "The
      diagnostic names the requested path or ..."): genuine Git
      command and object failures remain fatal `git-failed` errors. A failed
      conversion makes that resource unavailable with a `base-conversion`
      warning.
    - `docs/protocol/mokly-base-preparation.md:107-110`
      ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
      "A fatal failure inside a grouped attempt ..."): a fatal failure
      takes precedence over historical validation. Base diagnostics name the
      full base commit and the original terminal code.
    - `docs/protocol/mokly-git.md:156-157`: a failed conversion makes
      that resource unavailable with a `base-conversion` warning.
    - `docs/protocol/mokly-root-discovery.md:30` to line 32
      ([Traversal And Races](../../docs/protocol/mokly-root-discovery.md#traversal-and-races):
      "Other read or projection errors fail with ..."): other read or
      projection errors of a walk fail with `config-invalid`. The text names
      the path and the error code, "`unknown` if absent".
    - `docs/protocol/mokly-terminal-errors.md:108` to line 117: a rich error
      shows the original safe detail. `MOKLY_DIAGNOSTIC=1` appends the core
      cause chain, which an issue built from text does not have.
    - `docs/protocol/mokly-terminal-errors.md:132`: the hint of
      `config-invalid` is "Fix the reported configuration value and retry."
- **Problem:** A catalogue caller reduces a failed base read to "unknown".
  For a conversion failure, `build`, `publish`, and Serve then show no cause.
  A compare test that fails on a Git read shows no cause either.
- **Impact if no action:** A user cannot tell why Changes is unavailable when
  a base file fails conversion. The next CI failure of a base Git read needs a
  new trace to find its cause.
- **Root question:** How should a failed base read keep its cause when a
  catalogue caller reports it?
- **Options:**
  - **A.** In the test fixtures that prepare a base `GitTree`, report the
    stored failure before the catalogue error, as
    `base_classification.rs:134-140` does.
    - It changes no product behaviour.
    - The conversion case of a user stays as it is.
    - Effort: Small.
  - **B.** Give `SourceError` a safe detail: the message of `Unavailable`, or
    the portable code. Print that detail in each catalogue caller.
    - A user then sees the conversion message under `config-invalid`.
    - A Git failure in a test still shows "unknown", because the text of
      `Internal` names the private source path.
    - It changes the text that `docs/protocol/mokly-root-discovery.md:30` to
      line 32
      ([Traversal And Races](../../docs/protocol/mokly-root-discovery.md#traversal-and-races):
      "Other read or projection errors fail with ...") specifies for a walk
      error.
    - Effort: Medium.
  - **C.** Keep the typed `SourceError` inside the catalogue error, not only
    its code.
    - In `build` and `publish`, the base path then reports a conversion
      failure as "base resource unavailable", with its safe message.
    - `changes_policy.rs:19` to line 21 already gives that reason to a typed
      conversion error. Serve never uses that reason policy.
    - A compare test then shows the Git cause in its error.
    - It changes the code and the reason that a user sees for a failed
      conversion of a base catalogue file.
    - It changes the walk text that `docs/protocol/mokly-root-discovery.md:30`
      to line 32
      ([Traversal And Races](../../docs/protocol/mokly-root-discovery.md#traversal-and-races):
      "Other read or projection errors fail with ...") specifies.
    - Effort: Medium.
- **Shared assumptions:**
  - Public JSON keeps a source-tree path private. Source: the comment at
    `crates/mokly-source-interface/src/error.rs:41`. Its reason holds, so
    every option keeps it.
  - A fatal Git failure takes precedence over historical validation. Source:
    `docs/protocol/mokly-base-preparation.md:107-108`
    ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
    "A fatal failure inside a grouped attempt ..."). Every option keeps it.
- **Left out:**
  - Print the full text of each `SourceError`. The text of `Internal` names
    the private source path and can hold Git output. B gives the safe part at
    the same cost.
  - Change nothing. Users and tests keep losing the cause, so it fails the
    goal.
- **Wider fix:** C. A typed source error keeps its cause across the catalogue
  boundary, so no caller can drop it.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/rich-base-diagnostics-width.md`: the same printer,
    `changes_output::diagnostics`, which prints the detail line that loses its
    cause here. A change of the printer for one item must keep the other item
    true.
  - `plans/follow-ups/cli-documents-no-minimum-git.md`: a weak link. That
    item links this one: its options can use the typed cause that option C
    here keeps for their reason.
  - `plans/follow-ups/library-texts-still-print-as-input.md`: a weak link,
    the same type. Since 2026-12-09, `CatalogueError::text` gives the text of
    each catalogue error as fixed words and input values. Under option C
    here, the typed `SourceError` inside a catalogue error still prints as
    one input part, because `mokly-source-interface` does not depend on
    `mokly-model`. Option D of that item gives `SourceError` its parts.
    Neither item waits for the other.
- **Recommendation:** C. It keeps the cause for users and tests, and it
  reports a failed conversion as the base preparation page asks.
- **Action:** ask the user, because C changes the code and the reason that a
  user sees, and a protocol page specifies them.
