# Git scratch can enter the checkout

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 2,
  finding 6, "Git scratch can enter the checkout", and a problem that its
  check found: the same defect in `build` and `serve` on `origin/main`. The
  Yarn wrapper directory, which the check also found, has its own item,
  `plans/follow-ups/yarn-wrapper-inside-checkout.md`.
- **Location:**
  - `crates/mokly-git/src/checkout.rs:145`: `Checkout::new` makes the
    `mokly-git-converted-` directory in the `tempfile` default.
  - `crates/mokly-git/src/source_key.rs:73`: `checkout_key` makes the
    `mokly-filter-generation-` directory in the `tempfile` default.
  - `crates/mokly-cli/src/publication/build.rs` (`temporary_roots`,
    `configure_temporary_files`, and `create_in_root`): the roots of the
    private directory of `publish`, the `tempfile` default for an empty
    `TMPDIR`, and the inside-repository check.
  - `crates/mokly-compare/src/cache.rs:120-128`: the cache stage
    `staging/{key}` of the base sources, where the extraction writes `data`.
  - `crates/mokly-compare/src/locations.rs:62-63`: the cache directory fails
    with `UnsafeCache` when it is inside the repository.
- **Reason:** D changes `mokly-git` and `mokly-compare`, outside the diff of
  the branch that found it, and the setup is rare.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`TMPDIR`:** the Unix environment variable that names the directory for
    temporary files.
  - **Scratch files:** the temporary files that Mokly writes while it reads
    and converts the sources of the merge-base commit.
  - **Base extraction:** the step that writes the converted files of the
    merge-base commit into the source cache, when that cache has no entry
    for the commit.
  - **Cache stage:** the directory `staging/{key}` of the source cache, where
    Mokly builds a new cache entry before it renames the entry into place.
  - **Private directory:** the `mokly-publish-{random}` directory that
    `publish` makes for one run, outside the repository, for its build.
- **Background:**
  - On Linux, when `TMPDIR` is not set or is empty, `publish` creates its
    private directory in `/var/tmp` first, in `temporary_roots` of
    `crates/mokly-cli/src/publication/build.rs`. `create_in_root` refuses a
    root inside the repository with `DirectoryFailure::InsideRepository`, and
    a failure at `/var/tmp` falls back to `/tmp`.
  - The Git scratch does not follow. `Checkout::new` and `checkout_key` use
    the `tempfile` default, which is `/tmp` in both cases. With `TMPDIR` not
    set, `std::env::temp_dir()` gives `/tmp`. With an empty `TMPDIR`,
    `configure_temporary_files` sets the `tempfile` default to `/tmp`.
  - On `origin/main`, the private directory and the Git scratch both used
    `std::env::temp_dir()`. So when `/tmp` was inside the checkout, the
    inside-repository check stopped `publish` before the build and its Git
    conversion.
  - Since the branch, a Linux container that mounts the checkout at `/tmp`
    and leaves `/var/tmp` writable passes that check, and `publish`
    proceeds. A base extraction then writes `mokly-git-converted-*` into the
    checkout. In a read-only checkout, the conversion fails.
  - The section Child Environment of `docs/protocol/mokly-git.md`, around
    line 25, says: "Converted output stays in memory or in owned temporary
    storage outside the repository." The section No Writes of
    `docs/protocol/mokly-runtime.md`, around line 240, says: "No command
    writes into the repository except `build` into its output directory."
  - On `origin/main`, `build` and `serve` already write the Git scratch into
    the checkout when `/tmp` or `TMPDIR` is inside it. They have no
    allocation check.
  - The extraction of the base sources builds in its cache stage. At
    `crates/mokly-compare/src/cache.rs:128`, the cache calls the builder with
    `{stage}/data`. That path reaches `extract_sources` in
    `crates/mokly-git/src/extraction.rs:22` through `Extract::build` in
    `crates/mokly-compare/src/extraction.rs:48-54`. The cache directory fails
    with `UnsafeCache` when it is inside the repository, at
    `crates/mokly-compare/src/locations.rs:62-63`.
  - `checkout_key` salts the key of a checkout that has a Git filter
    attribute with the path of an empty temporary directory. The caller
    reaches it through `Repository::source_key`, declared at
    `crates/mokly-git/src/repository.rs:107`. `getrandom` is a dependency of
    `mokly-compare`, at `crates/mokly-compare/Cargo.toml:30`. `mokly-git` has
    no random source of its own.
  - A process keeps only its first `tempfile::env::override_temp_dir`. A later
    call returns the earlier path as an error.
  - The same setup also puts the `yarn--*` directory of a Yarn Classic base
    install in the checkout.
    `plans/follow-ups/yarn-wrapper-inside-checkout.md` holds that problem.
- **Problem:** On Linux, `publish` stages its build outside the checkout, but
  its Git scratch still goes to `/tmp`. `temporary_roots` returns `/var/tmp`
  and then `/tmp` for the private directory, while `Checkout::new` at
  `crates/mokly-git/src/checkout.rs:145` creates its directory in the
  `tempfile` default, `/tmp`. When a container mounts the checkout at `/tmp`,
  a base extraction writes `mokly-git-converted-*` into the checkout.
- **Impact if no action:** In this setup, `publish`, `build`, and `serve`
  write converted base sources into the checkout, against two protocol
  rules. A read-only checkout makes the base conversion fail.
- **Root question:** How can Mokly keep the scratch files of its Git
  conversion outside the checkout, in every command and for every `TMPDIR`
  value?
- **Options:**
  - **E.** Refuse this setup as `origin/main` does. On Linux without a
    `TMPDIR` value, check `/tmp` against the repository before `/var/tmp`,
    and fail with the existing allocation error, `[mokly/export-invalid]`
    with `DirectoryFailure::InsideRepository` and the hint "Set TMPDIR, or
    TMP on Windows, to a writable directory outside the checkout." It changes
    the rule of `docs/protocol/mokly-upload.md:61-66` that the user approved
    on 2026-12-02: stage in `/var/tmp`, because many Linux systems keep
    `/tmp` in memory. It also changes the guide text of
    `docs/guides/cli/publish.md:42-43`. So it needs the user.
    It covers only `publish`, so it fails the goal for `build` and `serve`.
    It stays an option because it is the Small way to restore the refusal of
    `origin/main` for `publish`. Effort: Small.
  - **C.** Give the Git conversion a checked scratch root from each command
    that calls it. It also covers `build` and `serve`, and it removes the
    dependence of the Git conversion on a process-wide default. Cost: a new
    root and a new check in each command. Effort: Medium.
  - **D.** Convert each extraction batch inside the cache stage of that
    extraction, next to its `data` directory. `extract_sources` passes a
    sibling of its destination to `Checkout::new`. Salt `checkout_key` with a
    random value, so that it makes no directory: `mokly-compare` passes the
    value through `Repository::source_key`, or `mokly-git` takes `getrandom`
    too. The cache root already fails with `UnsafeCache` inside the
    repository. `build` and `serve` change too. It adds no root, no check,
    and no refusal. Effort: Medium.
  - **F.** D, and a rule that keeps production code off the process-wide
    `tempfile` default, such as a clippy `disallowed-methods` entry in a new
    root `clippy.toml`. The rule also hits the two Serve writers of that
    default, `crates/mokly-server/src/asset_file.rs:30` and
    `crates/mokly-server/src/asset_streams.rs:73`. `cargo clippy --all-targets`
    would also report about 320 test calls in about 150 files, so the rule
    needs an exception for tests. A new lint needs the user. Effort:
    Medium.
- **Left out:**
  - Check the scratch root of `publish` against the checkout, and use the
    private directory when the root is inside it. This is option A of the
    source finding. It needs a second `tempfile::env::override_temp_dir`,
    which conflicts with option B of
    `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md`, and it
    covers only `publish`.
  - Put all scratch files of `publish` in its private directory. This is
    option B of the source finding. It has the same conflict, and it covers
    only `publish`.
  - A refusal in the Git adapter for every command. It breaks the rule to
    fail only when the output would be wrong or unsafe.
  - Change nothing. It fails the goal.
- **Wider fix:** F. Only a rule that keeps production code off the
  process-wide default stops the next writer. It needs the user, so the
  branch that applies D records F as its own item.
- **Previous examples:**
  - `db48e4738` fixed a Windows path comparison that could miss a base cache
    inside the repository.
  - `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md` records the
    same default in `build` and `serve` for an empty `TMPDIR`.
- **Related:**
  - `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md`: the same
    class and the same writers. Its option B sets the process-wide
    `tempfile` default, and a process keeps only its first override, so a
    fix here must not redirect the Git scratch through that default. D does
    not use it.
  - `plans/follow-ups/yarn-wrapper-inside-checkout.md`: the same cause and the
    same setup, for the `yarn--*` directory of a base install. D does not
    cover it. Option E here is its option A.
  - `plans/follow-ups/git-conversion-directory-follows-umask.md`: the same
    writer. D moves the conversion into the cache stage, under the cache
    directory, so after D the function of its option C covers only the
    private directory of `publish`.
  - `plans/follow-ups/publish-private-directory-mode-unchecked.md`: its
    option C, one allocator for every writer of private data, names the Git
    conversion directory. After D, that directory is part of the cache stage.
  - `plans/follow-ups/windows-shared-tmp-exposes-publish-build.md`: its option
    D gives the Git conversion directory an owner-only access list on
    Windows. After D here, the conversion runs under the cache directory in
    `%LOCALAPPDATA%`, so that part of its D is no longer needed.
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: the same
    writers and the same section No Writes. D moves the conversion out of the
    system temporary directory, which changes the writers that the write
    rule of that item names.
  - `plans/follow-ups/base-batch-error-path.md`,
    `plans/follow-ups/base-batch-byte-limit.md`, and
    `plans/follow-ups/base-batch-fallback-processes.md`: the same batch code
    of `extract_sources` in `crates/mokly-git/src/extraction.rs`, whose
    calls of `checkout` D changes. The changes do not depend on each other.
  - `plans/follow-ups/eager-base-warm-readiness-cost.md`: the same function.
    Its option D derives the source key from one settings sample, at
    `crates/mokly-git/src/source_key.rs:62-80`, where D here replaces the
    salt directory.
  - `plans/follow-ups/windows-canonical-paths.md` and
    `plans/follow-ups/evidence-metadata-fifo-open.md`: the same mechanism. The
    option B of the first and the option D of the second add
    `disallowed-methods` rules, and F here would add another to the same
    root `clippy.toml`. Each needs the approval of a lint.
  - `plans/follow-ups/verbatim-prefix-helpers.md`: it changes
    `inside_repository` in `crates/mokly-compare/src/locations.rs`, the check
    behind the `UnsafeCache` result that D relies on.
  - `plans/follow-ups/publish-directory-hint-misleads-system-services.md`: E
    here refuses with the hint that that item rewrites, so the quote in E
    must follow its answer.
  - `plans/follow-ups/lookup-heap-test-misses-small-tables.md`: a shared
    approach. Its option E adds a `disallowed-*` rule to the same new root
    `clippy.toml`, and each needs the approval of a lint.
- **Recommendation:** D. The cache check that already runs before every
  extraction confines both Git writers in every command, with no new root,
  check, or refusal.
- **Action:** fix after merge, apply D, because the likelihood is Rare and D
  changes `mokly-git` and `mokly-compare`, outside the diff of the branch.
