# Empty `TMPDIR` puts scratch files in the checkout

- **Severity:** High. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 1: the
  wider fix of finding 2, "Empty `TMPDIR` puts Git files in checkout", which
  was its option D and is option B here, and the problem outside the scope
  that the check of that finding found.
- **Location:**
  - `crates/mokly-cli/src/entry.rs:97-105` and `:117-141`: the command
    dispatch of `main`, first for `connect` and then for the other commands,
    where option B installs the default.
  - `crates/mokly-git/src/checkout.rs:145`: `Checkout::new` makes the
    `mokly-git-converted-` directory.
  - `crates/mokly-git/src/source_key.rs:73`: `checkout_key` makes the
    `mokly-filter-generation-` directory.
  - `crates/mokly-server/src/asset_file.rs:30`: `CaptureWriter::new` makes
    the copy of an authored asset and of a gzip answer.
  - `crates/mokly-server/src/asset_streams.rs:73`: `TemporaryAssets::capture`
    makes the copy of a generated asset.
  - `crates/mokly-cli/src/publication/build.rs` (`configure_temporary_files`
    and `tempfile_override`) and `crates/mokly-cli/src/entry_publish.rs`
    (`run`): the fix of the branch for `publish` only.
- **Reason:** The fix changes the start of `build` and `serve`, which the
  branch that found it does not change, and the defect needs an unusual
  setting.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **`TMPDIR`:** the Unix environment variable that names the directory for
    temporary files.
  - **`tempfile` default:** the directory where the `tempfile` crate creates
    an entry when the caller names none: `std::env::temp_dir()`, unless the
    process called `tempfile::env::override_temp_dir` before.
  - **Base extraction:** the step that writes the converted merge-base files
    into the source cache when the base side needs them on disk and no entry
    exists.
  - **Unnamed temporary file:** a file with no directory entry, which the
    system frees when its last handle closes.
- **Background:**
  - On Unix, Rust 1.98.1 `std::env::temp_dir()` returns the value of
    `TMPDIR` when the variable is set, also when it is empty. On Linux, a run
    with `TMPDIR=` returned the empty path `""`. The Rust documentation gives
    the same rule for every Unix. On macOS, Rust uses a per-user directory
    only when `TMPDIR` is not set.
  - `tempfile` 3.27.0 joins a relative base to the current directory, in
    `create_helper` in `src/util.rs` of the crate. The empty path is
    relative, so an empty `TMPDIR` makes the working directory of the process
    the `tempfile` default.
  - Four writers of the core use the `tempfile` default:
    - `Checkout::new` holds the converted files of one batch of a base
      extraction. `build`, `serve`, and `publish` with comparisons run a base
      extraction.
    - `checkout_key` makes an empty directory and removes it at once. Its
      path salts the cache key of a checkout that has a filter attribute.
    - `CaptureWriter::new` and `TemporaryAssets::capture` make the unnamed
      temporary files that the asset answers of Serve send. Each authored or
      generated asset answer and each gzip answer sends such a copy.
  - `mokly connect` also uses the `tempfile` default for its private run
    folder `mokly-connect-{random}`, in `RunnerInputs::new` at
    `crates/mokly-cli/src/connect/runner/settings.rs:48-52`, which
    `crates/mokly-cli/src/entry_connect.rs:214` calls. The folder holds the
    state of the agent runner and, while a turn runs, the credential file of
    that turn. Nobody ran `connect` with an empty `TMPDIR`.
  - `prepare_connect_environment` in `crates/mokly-cli/src/entry.rs` changes
    only the search variables of the children of `connect`, so an empty
    `TMPDIR` reaches serve under `connect` unchanged. On 2026-12-07 the
    orchestrator did not choose a list of named variables for each child of
    `connect`, because serve and each turn run work-tree code by design.
  - On Linux, `tempfile::tempfile()` first opens the base with `O_TMPFILE`.
    For the empty path that open fails with `ENOENT`. Then `tempfile` creates
    a named `.tmp` file in the working directory and unlinks it at once.
  - The section Child Environment of `docs/protocol/mokly-git.md`, around
    line 25, says: "Converted output stays in memory or in owned temporary
    storage outside the repository."
  - The section No Writes of `docs/protocol/mokly-runtime.md`, around line
    240, says: "No command writes into the repository except `build` into its
    output directory." It names the caches and the unnamed copies of asset
    responses as the only other files that Mokly writes.
  - On 2026-12-02 the branch `calummoore/conductive-publish-memory-headroom-ec6m`
    fixed the defect for `publish` on Linux only. At the start of `run` in
    `crates/mokly-cli/src/entry_publish.rs`, it calls
    `configure_temporary_files` in `crates/mokly-cli/src/publication/build.rs`.
    On Linux, when `TMPDIR` is set but empty, that function sets the
    `tempfile` default to `/tmp` with `tempfile::env::override_temp_dir`.
  - Only the first call of `tempfile::env::override_temp_dir` in a process
    takes effect. A later call returns the earlier path as an error.
  - The design call of the branch on 2026-12-02: on Linux, an empty `TMPDIR`
    counts as not set, as in Node, Python, and systemd.
  - On macOS, `publish` takes its private directory from
    `std::env::temp_dir()`, through `SystemDirectories::host` and
    `temporary_roots` in `crates/mokly-cli/src/publication/build.rs`. With an
    empty `TMPDIR`, it fails with the allocation error, which names the empty
    path, before it writes a scratch file.
  - The grade is Medium, not the High of the source finding. That finding was
    about `publish`, which the branch fixed. For `build` and `serve`, the
    failure is visible, and a `TMPDIR` that is not empty works around it.
- **Problem:** With `TMPDIR` set but empty, `build` and `serve` create their
  scratch entries in the working directory. On 2026-12-02, on Linux with
  `TMPDIR=`, the call of `Checkout::new` made
  `{working directory}/mokly-git-converted-5DYwcI`, and
  `tempfile::tempfile()` made and unlinked `{working directory}/.tmpSKlpEZ`.
  In a read-only working directory, both calls failed with "Permission
  denied (os error 13)".
- **Impact if no action:** Started inside a checkout, `build` and `serve`
  write converted base sources and asset copies into it. In a read-only
  checkout, the base extraction fails, and Serve answers each asset request
  with 500 `render-failed` and "The asset could not be rendered. Try again."
- **Root question:** How does every Mokly command keep its scratch files
  outside the working directory when `TMPDIR` is set but empty?
- **Options:**
  - **A.** Change nothing. `build` and `serve` keep the defect, against the
    two protocol rules above. Effort: Small.
  - **B.** Install the default once in `crates/mokly-cli/src/entry.rs`,
    before the command dispatch, for every command. On Unix, when `TMPDIR` is
    set but empty, set the `tempfile` default to the directory that Rust uses
    when `TMPDIR` is not set. That is `/tmp` on Linux, and on macOS the
    per-user directory of `confstr(_CS_DARWIN_USER_TEMP_DIR)`. `mokly-cli`
    already depends on `libc` under `cfg(unix)`, in
    `crates/mokly-cli/Cargo.toml:72-74`. Move the call of
    `configure_temporary_files` out of `entry_publish::run`, so that the
    process makes the call once. B does not change `SystemDirectories::host`,
    so `publish` on macOS still refuses an empty `TMPDIR`. Test the pure
    choice with a unit test, as the branch does for `publish`. A process test
    for `build` can follow
    `publish_with_empty_tmpdir_keeps_cold_git_scratch_outside_the_checkout`
    in `crates/mokly-cli/tests/publish_cleanup_tests.rs`. Cost: one
    process-wide default for every command. Effort: Small.
  - **C.** Refuse an empty `TMPDIR` in every command, with an error that
    names the variable. Cost: a new rejection, which needs the user, and it
    reverses the design call of the branch for Linux `publish`. Effort: Small.
  - **D.** Add one function to `mokly-platform` that gives the temporary
    root, with an empty `TMPDIR` read as not set. Each of the four writers
    passes that root to the `_in` form of its `tempfile` call. Cost:
    `mokly-server` gets a new dependency on `mokly-platform`, and a later
    writer that calls the `tempfile` default repeats the defect. Effort:
    Medium.
- **Left out:**
  - Fix only the two Git call sites. B covers them and the two Serve writers
    with one change, so B is better on every point.
  - Pass the private directory of `publish` to the Git adapter. It covers
    only `publish`, which the branch already fixed, so it fails the goal.
  - Set `TMPDIR` in the environment of the process. `std::env::set_var` is
    unsafe in a process with threads, and Git and the Node sidecars inherit
    the changed value. B gets the same result without a change of the
    environment.
- **Wider fix:** B. It sets the right default once for every writer of every
  command, also for a later writer that calls the `tempfile` default.
- **Previous examples:**
  - On 2026-12-02 the branch
    `calummoore/conductive-publish-memory-headroom-ec6m` fixed the same
    defect for Linux `publish` only.
  - `db48e4738` fixed a Windows path comparison that could miss a base cache
    inside the repository.
- **Related:**
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: the same
    writers and the same section No Writes of `docs/protocol/mokly-runtime.md`.
    That item states which files Mokly writes outside the repository. This
    item keeps those files outside it.
  - `plans/follow-ups/authored-requests-need-temporary-space.md`: the same
    writer, `CaptureWriter::new`. In a read-only checkout with an empty
    `TMPDIR`, each authored request fails as that item describes for full
    temporary storage. Its option B removes the copy from bodyless requests.
  - `plans/follow-ups/authored-file-failure-answer.md`: the same failed
    copy. That item decides what Serve answers and prints when it cannot
    make an asset copy.
  - `plans/follow-ups/git-conversion-directory-follows-umask.md`: the same
    writer at `crates/mokly-git/src/checkout.rs:145`, and a shared home.
    Option D here and option C there both add a function to
    `mokly-platform` for the temporary storage of that writer. One change
    can do both.
  - `plans/follow-ups/publish-private-directory-mode-unchecked.md`: a shared
    home under option D here. Its option C, one allocator for every private
    directory in `mokly-platform`, can also give the temporary root of option
    D here.
  - `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md`: a shared
    home under option D here. Its option D adds the Windows access list to
    the same `mokly-platform` function.
  - `plans/follow-ups/verified-copy-error-side.md`: the same function,
    `TemporaryAssets::capture`. That item types another failure of the same
    copy. The two fixes do not depend on each other.
  - `plans/follow-ups/git-scratch-inside-checkout.md`: the same class and the
    same Git writers, when `/tmp` or `TMPDIR` is inside the checkout. Its
    option D moves the Git scratch into the cache stage, so B here then
    covers only the Serve copies. A process keeps only its first
    `tempfile::env::override_temp_dir`, so that item must not redirect the
    Git scratch through the default that B sets.
  - `plans/follow-ups/yarn-wrapper-inside-checkout.md`: the same class,
    temporary files in the checkout, for the `yarn--*` directory of a base
    install, and the same section No Writes.
  - The plan orchestrator's call of 2026-12-08 on the deleted item `connect-start-loads-work-tree-code.md`, option G, a design call that Cal can reverse, under his rule of 2026-12-08 that a question about work not yet on `origin/main` is a fix or a design call, not a question for him: the program that starts `connect` starts it from a folder outside the work tree with an absolute `--config`, passes only absolute `PATH`, `LD_` and `DYLD_` entries, none inside the work tree, and a branch sandbox starts it right after the clone, before the install; the section "Secrets" of `docs/protocol/mokly-connect.md` states these start rules.
    A weak link, a similar cause, an empty value that resolves in the working
    folder. The call changes no code, but it changes one fact here: `connect`
    now starts outside the work tree, so with an empty `TMPDIR` its own run
    folder from `RunnerInputs::new` lands in that start folder, outside the
    checkout. Serve still starts in the folder of the configuration, at
    `crates/mokly-cli/src/connect/serve/launch.rs:97-105`, so its scratch
    files still land in the checkout.
  - `plans/follow-ups/connect-secrets-readable-in-proc.md`: a weak link, the
    same file `crates/mokly-cli/src/entry.rs`. Option B here adds a step
    before the command dispatch of `main`, near the start step of
    `connect` that option A there adds.
  - Cal's answer of 2026-12-08 to the deleted item `program-lookups-search-relative-entries.md`, option G: every start of a program by name in Mokly finds the program through `mokly_platform::programs`, only on the absolute entries of `PATH`, and the render runtime has no fallback to the bare name `node`. A weak link, a similar cause: an empty `PATH` entry
    resolves in the working folder, as an empty `TMPDIR` does. The program
    lookups now skip such an entry, and no writer here skips an empty
    `TMPDIR` yet.
- **Recommendation:** B. It fixes every writer of every command in one
  place, with the rule that the branch already uses for `publish`.
- **Action:** fix after merge, apply B, because B changes `build`, `serve`
  and `connect` outside the branch that found it, and the scope freeze of
  agents-panel decision 181 C of 2026-12-05 sends a problem outside the
  changes of a branch to a follow-up item. The severity is High since
  2026-12-07, because the run folder of `connect` holds the credential file
  of each running turn, and in the checkout a commit of an agent can take it.
