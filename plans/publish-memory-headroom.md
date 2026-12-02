# Publish memory headroom

Status: Active. On branch `calummoore/conductive-publish-memory-headroom-ec6m`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

`mokly publish` stages its private build directory under the system
temporary directory. In the cloud build template `mokly-build-v11`, that
directory is `/tmp`, a tmpfs, so the staged output of a Conductive pull
request (1.7 GB, 26,017 files) takes memory that the build needs. On
2026-12-02 the performance orchestrator measured the lowest MemAvailable of a
Conductive `publish` at 174 MiB with 567 MiB of swap, against 586 MiB and
less than 25 MiB of swap for `build`. The change moves the staged output to
disk, and then measures what else holds memory near the end of a `publish`.

User decisions:

- 2026-12-02, Cal, in the task message: stage the publish output on disk,
  either when the temporary directory is a memory file system or always.
  The fix lives in the CLI, because the cloud runner sets no `TMPDIR` and
  belongs to another workspace. Keep the rules of the current code: outside
  the repository, a directory that this publication owns, the retained output
  of a failed publish, and cleanup that removes only the created directory.
- 2026-12-02, Cal: after the staging change, measure the memory split near the
  end of a `publish` (the render cache during the upload, the retained pages of
  the core, mimalloc huge pages) and send it before any further change.
- 2026-12-02, the performance orchestrator under Cal's delegation, on the
  split: disk staging alone gave +575 MiB at the lowest MemAvailable in one
  run, against a goal of +1,000 MiB. Transparent huge pages (THP) off for the
  core gave +571 MiB more, and a purge delay of 0 gave +283 MiB.
  - Option C: turn off THP for the core in `build` and `publish`, with a
    `prctl` call in the allocator setup, only if same-sandbox pairs show for
    each command a mean time at most 1% slower and no pair more than 3%
    slower. Otherwise ship disk staging only (option A), and record the THP
    numbers and the purge delay in a follow-up item. Rejected: THP off in
    `publish` only (option B), because C also removes the cost from `build`.
    Rejected in this branch: a short purge delay (option D). Serve keeps its
    allocator setup.
  - The orchestrator approved the files outside the first list:
    `crates/mokly-cli/src/entry_publish.rs`,
    `crates/mokly-cli/src/entry_build.rs`, and the allocator paragraph of
    `crates/mokly-cli/README.md`.
  - The protocol text of decision 1 is approved as written. Mode 0700 is a fix
    of its own, and the pull request description names it.
  - Time checks run both arms in one sandbox, with the page cache dropped
    between the arms. The report gives the numbers of every pair.
- 2026-12-02, the performance orchestrator: the THP rule failed for `publish`
  (+1.14% on the mean), so option A stands. The follow-up item records the THP
  pairs and the purge delay. THP off becomes an option again if a later
  parallel change needs the memory. The official check of option A uses a new
  rule, set before its data, because the +1,000 MiB bar assumed THP off: the
  lowest MemAvailable at least 250 MiB higher on the mean and higher in every
  pair, swap not higher in any pair, the build part at most 1% slower on the
  mean, and the staged files equal apart from `exportedAt` and its marker
  entry.
- 2026-12-02, the performance orchestrator: the fallback list of the upload
  contract becomes "`TMPDIR` on Unix, or `TMP` or `TEMP` on Windows, and
  otherwise the platform default, which is `/tmp` on Linux", because the
  approved list was not exact on macOS and Windows without these variables.
- 2026-12-02, the performance orchestrator, on review round 1: the contract
  sentence on the private directory's mode becomes "On Unix, `publish` creates
  the private directory with mode 0700, so that only its owner can read it. A
  volume that ignores Unix modes, such as VFAT, applies its own mode instead."
  Rejected for this branch: a check that refuses a directory whose mode the
  volume ignores, because that is a new rejection, which needs Cal's decision;
  a follow-up item records it. On Windows, the contract names the operating
  system's temporary-directory lookup and links Microsoft's `GetTempPath2`
  rules, because a `SYSTEM` process ignores `TMP` and `TEMP`.

Design calls:

- 2026-12-02, my call, option A of decision 1: on Linux, when `TMPDIR` is
  not set, `publish` creates its private directory under `/var/tmp`, the
  directory for large temporary files of the file-system hierarchy and of
  systemd. When `publish` cannot create the directory there, it uses the
  system temporary directory, as today. An explicit `TMPDIR`, and every other
  platform, keep the system temporary directory. Reason: the convention
  needs no file-system probe, the location does not depend on mount details,
  and the change moves nothing for macOS and Windows, whose temporary
  directories are on disk.
- 2026-12-02, my call, from the options check: on Linux an empty `TMPDIR`
  counts as not set, as in Node, Python, and systemd. Every failure at
  `/var/tmp` falls back, the two checks inside the repository included, and
  an error names the last directory that `publish` tried, so its text stays as
  today.
- 2026-12-02, my call, from the options check: on Unix the private directory
  gets mode 0700. Today it follows the umask, usually 0755, so other local
  users can read the staged catalogue. A kept build in `/var/tmp` also
  survives a reboot. Mode 0700 makes the private directory of the
  requirements private.

### 1. Where publish stages its private build

- **Severity:** High. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-cli/src/publication/build.rs:62`
- **Terms:**
  - **Private directory:** the directory `mokly-publish-{random}` that
    `SystemDirectories::create` makes for one `publish`. The build installs
    the site in its `site` folder, and the upload reads the files back from it.
  - **tmpfs:** a Linux file system that keeps its files in memory and swap.
- **Background:** `SystemDirectories::create` puts the private directory under
  `std::env::temp_dir()`: `TMPDIR` on Unix, or `/tmp` when it is not set. It
  rejects a temporary root inside the repository, keeps the directory after a
  failed publish, and removes only the stored path after a successful one. In
  `mokly-build-v11`, `/tmp` is a 3.9 GB tmpfs and `/var/tmp` is on the ext4
  disk. Debian 13, Fedora, and Arch also mount `/tmp` as tmpfs by default.
- **Problem:** the staged output of a large catalogue fills memory: 1,333 MiB
  of shared memory for Conductive PR #709, with the lowest MemAvailable at
  174 MiB and 567 MiB of swap.
- **Impact if no action:** a Conductive publish runs near out of memory, and
  a catalogue whose output passes the tmpfs size fails.
- **Root question:** where should `publish` stage its private build, so that
  the staged output takes no memory that the build needs?
- **Options:**
  - **A.** On Linux without `TMPDIR`, create the private directory under
    `/var/tmp`, and fall back to the system temporary directory when
    `/var/tmp` cannot hold it. `TMPDIR` and other platforms stay as they are.
    A failed build stays on disk after a reboot. Effort: Small.
  - **B.** As A, but use `/var/tmp` only when a file-system probe finds that
    the system temporary directory is a tmpfs or a ramfs. It changes nothing
    for a Linux `/tmp` on disk, but adds a Linux-specific probe and its test
    seam. Effort: Small.
  - **C.** Without `TMPDIR`, create the private directory under the Mokly
    cache directory on every platform. One rule for all platforms, but a
    build that waits for recovery is not cache data, and the cache cleanup
    can delete what a stopped process left behind. Effort: Medium.
  - **D.** Put the rule of A in one shared function for large temporary
    files, for example in `mokly-platform`, and use it also for the Git
    conversion batches and the Serve asset copies. `build`, Serve, and the
    Git protocol text change too, for writers that hold at most 48 MiB or
    one response. Effort: Medium.
- **Left out:**
  - Set `TMPDIR` in the cloud runner or the template: Cal placed the fix in
    the CLI.
  - Stage beside the checkout, in the parent of the repository: A is better
    on every point. The parent can be read-only or shared, and for a
    submodule or a nested worktree it is inside another working tree.
  - No staging, with the upload reading from memory: the upload contract reads
    each file back from the installed output, and the retained output of a
    failed publish must stay.
  - A choice by free space or by output size: the directory and its line
    come before the build, so the output size is not known yet.
  - Change nothing: it fails the goal.
- **Wider fix:** A. It does not need to know which memory file system causes
  the problem. D covers more writers, but each of them holds little memory.
- **Previous examples:** Earlier work reasoned about a `/tmp` in memory:
  `plans/follow-ups/scratch-directory-parent-lint.md`, the generated-asset
  rules in `docs/protocol/mokly-imported-styles-assets.md`, and
  `crates/mokly-server/delivery.md`. The sidecar probes for tmpfs in
  `packages/mokly/src/sidecar/capture-volumes.ts`, a precedent for B.
- **Recommendation:** A. It follows the file-system hierarchy and systemd rule
  for large temporary files, needs no probe, and changes nothing on macOS and
  Windows. The options check of 2026-12-02 kept A, with the conditions in the
  design calls below.
- **Action:** fix now, apply A, because Cal's decision of 2026-12-02 chose
  disk staging and left the variant to this workspace.

Contract owners:

- [Upload contract](../docs/protocol/mokly-upload.md): the private directory.
- [Terminal errors](../docs/protocol/mokly-terminal-errors.md): the allocation
  error and the `Mokly publish build` line.
- The [publish guide](../docs/guides/cli/publish.md).

## Milestone 1: Documentation and protocol

Depends on: none

The upload contract states where the private directory lives, with the
decision and the rejected alternative. The publish guide says the same for
users. Cal reviews the protocol text before the pull request opens.

- [x] Send the protocol text to the performance orchestrator.
- [x] Update `docs/protocol/mokly-upload.md` with the location rule of the
      private directory and its decision.
- [x] Update `docs/protocol/mokly-terminal-errors.md`: the allocation error
      names the system temporary directory, the last directory that `publish`
      tries.
- [x] Update `docs/guides/cli/publish.md` with the location rule.
- [x] Replace the fallback list of `docs/protocol/mokly-upload.md` with the
      phrase that the orchestrator approved on 2026-12-02.

## Milestone 2: Stage the publish build on disk

Depends on: 1

`SystemDirectories::create` chooses the parent of the private directory by the
rule of Milestone 1. The choice is a pure function, so a unit test covers each
case without disk access. The existing integration tests keep the explicit
`TMPDIR` behaviour and its errors.

- [x] Add red unit tests for the parent choice and the fallback: explicit
      `TMPDIR`, empty `TMPDIR`, `/var/tmp` usable, `/var/tmp` unusable, and
      every directory unusable.
- [x] Implement the choice, the fallback, and the 0700 mode in
      `crates/mokly-cli/src/publication/`.
- [x] Extend the integration test of the default directory: without `TMPDIR`
      on Linux, the printed directory is in the canonical `/var/tmp`, and on
      Unix the private directory has mode 0700.
- [x] Update `crates/mokly-cli/README.md` when an entry point changes. No entry
      point changed.
- [x] Prove the same published files and bytes on Conductive PR #709 and on
      `examples/basic` against `main`. In both, only `mokly-upload.json`, by
      its `exportedAt` timestamp, and its marker entry differ; the `build`
      output of Conductive is identical. Evidence:
      `.context/publish-memory-headroom/basic-proof/` and
      `.context/publish-memory-headroom/final-pairs.txt`.
- [x] Measure the change in `mokly-build-v11` against `main`: two same-sandbox
      `publish` pairs gave +510 and +276 MiB at the lowest MemAvailable, swap
      from 205 and 285 MiB to 0, and a build part −0.88% on the mean. Evidence:
      `.context/publish-memory-headroom/final-pairs.txt`. The orchestrator's
      official check runs separately.

## Milestone 3: Memory split near the end of a publish

Depends on: 2

Split the memory that the core and the sidecars hold near the end of a
Conductive `publish` with disk staging: the render cache, the freed pages that
mimalloc keeps, and its transparent huge pages. Send the split to the
performance orchestrator and wait for its answer before any further change.

- [x] Measure the split in `mokly-build-v11` and send it. Evidence:
      `.context/publish-memory-headroom/r1-split.txt`.

## Milestone 4: Transparent huge pages off in build and publish

Depends on: 3

The core turns off THP for itself and its child processes at the start of
`build` and `publish` on Linux, unless `MIMALLOC_ALLOW_THP` is set. This
milestone applies only when the time rule of the decision of 2026-12-02
passes. Otherwise it records a follow-up item instead.

- [x] Run four same-sandbox pairs for each command, THP on against THP off,
      and apply the rule: each command's mean time at most 1% slower, and no
      pair more than 3% slower. Result of 2026-12-02: `publish` +1.14% on the
      mean, worst pair +2.53%, so the rule failed. `build` −0.21%, worst pair
      +1.90%. THP off raised the lowest MemAvailable by +966 MiB in `publish`
      and +889 MiB in `build`. Evidence:
      `.context/publish-memory-headroom/thp-pairs.txt`.
- [x] When the rule passes: add the THP switch. The rule failed, so the branch
      does not keep the switch. Its patch is
      `.context/publish-memory-headroom/m4-thp-off.patch`.
- [x] When the rule fails: record the THP numbers and the +283 MiB of the purge
      delay in a follow-up item:
      `plans/follow-ups/build-publish-transparent-huge-pages.md`.

## Milestone 5: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`. The
      gate at `9cc1e3608` passed every suite through `cloud-helm` and the
      infrastructure tests; the workload image builds of `cloud-infrastructure`
      could not run on this machine (BuildKit socket, disk), and
      `cloud-desktop` passed alone. Evidence:
      `.context/publish-memory-headroom/LEDGER.md`.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to the
      performance orchestrator for its official check.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
