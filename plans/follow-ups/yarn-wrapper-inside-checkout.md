# Yarn wrapper directory can enter the checkout

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-publish-memory-headroom-ec6m`, review round 2: a
  problem that the check of finding 6, "Git scratch can enter the checkout",
  found. It has its own item, so that
  `plans/follow-ups/git-scratch-inside-checkout.md` holds one root question.
- **Location:**
  - `crates/mokly-compare/src/manager_environment.rs:32` and `:42-43`:
    `TMPDIR`, `TEMP`, and `TMP` on the allowed list of inherited variables of
    a base install.
  - `crates/mokly-compare/src/manager_command.rs:125`: `variables`, the
    names that Mokly sets for a base install. It sets none of these three.
  - `crates/mokly-compare/src/install.rs:84-121`: the install byte bound over
    the install entry, and the removal of the download caches.
  - `docs/protocol/mokly-base-install-processes.md:24-25`: the protocol lists
    `TMPDIR` among the inherited variables of an install.
  - `crates/mokly-publish/src/checkout.rs:81-91`: the clean-checkout check of
    `publish`, with `--untracked-files=all`.
  - `crates/mokly-cli/src/publication/build.rs` (`temporary_roots` and
    `create_in_root`): the allocation of the private directory, which since
    the branch tries `/var/tmp` first on Linux.
- **Reason:** Each fix changes a rule that a protocol page states, so the user
  decides.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Base install:** the package-manager install of the dependencies of the
    merge-base commit. It runs only when the base needs JavaScript rendering
    and its dependency inputs differ from those of the working tree. Its
    lifecycle scripts run only when `review.baseInstallScripts` or
    `--base-install-scripts` turns them on.
  - **Install entry:** the cache directory of one base install, where the
    manager writes the dependencies and its download caches.
  - **Yarn wrapper directory:** the `yarn--{time}-{random}` directory with
    `node` and `yarn` shims that Yarn Classic makes in the system temporary
    directory before it runs a lifecycle script.
  - **Private directory:** the `mokly-publish-{random}` directory that
    `publish` makes for one run, outside the repository, for its build.
  - **Tier three:** the fallback of `docs/protocol/mokly-base-dependencies.md`
    that renders the base with the dependencies of the working tree.
- **Background:**
  - A base install starts from an allowed list of inherited variables, which
    holds `TMPDIR`, `TEMP`, and `TMP`, at
    `crates/mokly-compare/src/manager_environment.rs:32` and `:42-43`. On
    Unix, the names match exactly. `variables` at
    `crates/mokly-compare/src/manager_command.rs:125` sets other names, but
    none of these three.
  - Node's `os.tmpdir()` on Unix reads `TMPDIR`, then `TMP`, then `TEMP`, and
    otherwise gives `/tmp`. An empty value counts as not set.
  - Yarn Classic 1.22.22 makes the wrapper directory with `os.tmpdir()`, in
    `makeTempDir` and `getWrappersFolder` of `node_modules/yarn/lib/cli.js`,
    at lines 1834-1840 and 34043-34066. `npm ci` installs that file from
    `package.json:127`. It makes the directory only when a lifecycle script
    runs, and no code of that file removes it.
  - Yarn Berry 4.18.1 also makes `xfs-*` directories in the system temporary
    directory for its scripts, through `mktempPromise`, and removes them when
    the script ends. Only a Berry install that Mokly stops leaves one.
  - So when the system temporary directory is inside the checkout, for
    example in a container that mounts the checkout at `/tmp`, a Yarn Classic
    base install that runs a lifecycle script leaves a `yarn--*` directory in
    the checkout.
  - The section No Writes of `docs/protocol/mokly-runtime.md`, around line
    240, says: "No command writes into the repository except `build` into its
    output directory."
  - On `origin/main`, `build` and `serve` already write there in this setup.
    `publish` refused it: `SystemDirectories::create` put the private
    directory in `std::env::temp_dir()` and stopped with
    `DirectoryFailure::InsideRepository` when that directory was inside the
    repository.
  - Since the branch, on Linux, when `TMPDIR` is not set or is empty,
    `publish` tries `/var/tmp` first. So it proceeds when `/tmp` is inside the
    checkout and `/var/tmp` is usable. A `TMPDIR` inside the checkout still
    stops the allocation.
  - After the build, `publish` checks the checkout again, at
    `crates/mokly-cli/src/publication/command.rs:120-135`, with
    `git status --porcelain=v1 -z --untracked-files=all` at
    `crates/mokly-publish/src/checkout.rs:81-91`. `entry_publish.rs` passes
    no owned paths. So an untracked `yarn--*` directory probably fails the
    publish with `git-uncommitted`. Nobody ran this.
  - `docs/protocol/mokly-upload.md:106-107` says: "Git-ignored files and
    Mokly-owned caches and temporary paths never count." The code does not
    treat the wrapper directory as such a path.
  - In the same setup, the project's own Yarn Classic install with scripts
    also writes `yarn--*` into the checkout. That directory already fails the
    first clean-checkout check of `publish`, unless the user ignores
    `yarn--*` in Git. A user who ignores it also hides the directory of the
    base install, and `publish` passes.
  - The install measures every byte under the install entry against its byte
    bound: `size_root` at `crates/mokly-compare/src/install.rs:88-89`, and the
    size check at `crates/mokly-compare/src/commands.rs:125-131`.
    `Install::build` removes the download caches after the managers succeed,
    at `crates/mokly-compare/src/install.rs:94-121`. After a failed or
    stopped install, the cache rules of `docs/protocol/mokly-base-cache.md`,
    lines 49-50 and 55-56, remove the partial data.
  - The grade is Low, because the setup already makes the project's own Yarn
    write into the checkout, and an entry for `yarn--*` in `.gitignore`
    covers both.
- **Problem:** When the system temporary directory is inside the checkout, a
  Yarn Classic base install that runs a lifecycle script leaves its
  `yarn--*` directory in the checkout, because the install keeps the
  inherited `TMPDIR`, `TMP`, and `TEMP`, and Yarn 1.22.22 never removes the
  directory.
- **Impact if no action:** The checkout gets an untracked directory, against
  the write rule. A `publish` in this setup probably fails its second
  clean-checkout check, unless Git ignores `yarn--*`.
- **Root question:** How does a base install keep the temporary files of its
  package manager outside the checkout?
- **Options:**
  - **A.** Refuse the setup in `publish` as `origin/main` does. On Linux
    without a `TMPDIR` value, check `/tmp` against the repository before
    `/var/tmp`, and fail with `[mokly/export-invalid]` and its hint "Set
    TMPDIR, or TMP on Windows, to a writable directory outside the checkout."
    It changes the rule of `docs/protocol/mokly-upload.md:61-66`, which the
    user approved on 2026-12-02: stage in `/var/tmp`, because many Linux
    systems keep `/tmp` in memory. It also changes the guide text of
    `docs/guides/cli/publish.md:42-43`. It covers `publish` only. It is
    option E of `plans/follow-ups/git-scratch-inside-checkout.md`. Effort:
    Small.
  - **B.** Give each base install `TMPDIR`, `TMP`, and `TEMP` inside its
    install entry, for every manager, and remove that directory with the
    download caches in `Install::build`. It covers every command and also
    ends the `yarn--*` directories that Yarn leaves in a normal temporary
    directory. Cost: it changes the inherited variables that
    `docs/protocol/mokly-base-install-processes.md` gives lifecycle scripts,
    and their temporary files count against the install byte bound, so an
    install that passes today can stop at the bound. Effort: Medium.
  - **C.** When the system temporary directory is inside the repository,
    render the base with tier three and a `base-dependencies` warning, and
    run no install. It covers every command with no refusal. Cost: the base
    then uses the dependencies of the working tree, and the new fallback
    reason changes `docs/protocol/mokly-base-dependencies.md`. Effort: Medium.
- **Left out:**
  - Change nothing. It fails the goal. A `TMPDIR` outside the checkout, or an
    entry for `yarn--*` in `.gitignore`, works around it, and the user can
    drop this item instead.
  - Remove `yarn--*` directories after the install. In a shared temporary
    directory, Mokly cannot tell its own directory from that of another
    process, so it can delete files that it does not own.
  - Exclude the wrapper directory from the status check through the owned
    paths of `publish`. Its name is random, and `Options::owned_paths` at
    `crates/mokly-cli/src/publication/command.rs:37` takes pinned paths,
    "never names guessed from Git output".
  - Refuse in every command. It breaks the rule to fail only when the output
    would be wrong or unsafe.
- **Wider fix:** B. One temporary directory that each install owns keeps the
  temporary files of every manager and script inside the install entry.
- **Previous examples:**
  - None found for a package manager that writes into the checkout through
    the temporary directory.
  - `plans/follow-ups/git-scratch-inside-checkout.md` records the same cause
    for the Git scratch.
- **Related:**
  - `plans/follow-ups/git-scratch-inside-checkout.md`: the same cause and the
    same setup. Its option D moves the Git scratch, but not this directory.
    Its option E is option A here, so one answer can settle both.
  - `plans/follow-ups/empty-tmpdir-puts-scratch-in-checkout.md`: the same
    class, temporary files in the checkout, and the same section No Writes.
  - `plans/follow-ups/runtime-write-rule-temporary-storage.md`: the same
    section No Writes. In every setup, a Yarn Classic install with scripts
    leaves `yarn--*` in the system temporary directory, which the write rule
    of that item does not name. B here moves it into the install entry.
  - `plans/follow-ups/publish-private-directory-mode-unchecked.md`: the same
    `create_in_root` and the same paragraph of
    `docs/protocol/mokly-upload.md`. Its Background and its options rely on
    the order `/var/tmp` then `/tmp`, which A here changes.
  - `plans/follow-ups/publish-directory-hint-misleads-system-services.md`: A
    here refuses with the hint that that item rewrites.
  - `plans/follow-ups/connect-children-inherit-search-variables.md`: a weak link, only if its option G reuses the list of
    allowed variables of a base install.
- **Recommendation:** B, for every manager. It covers every command without a
  refusal, keeps the base install exact, and ends the leftover directories
  in every setup.
- **Action:** ask the user, because A changes the approved rule of the upload
  contract, B changes the install environment that
  `docs/protocol/mokly-base-install-processes.md` states, and C adds a
  fallback reason, and no recorded decision covers any of them.
