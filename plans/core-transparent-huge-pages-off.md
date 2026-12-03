# Core turns off transparent huge pages

Status: Active. On branch `calummoore/conductive-core-frees-memory-without-ibql`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

The `mokly` core uses mimalloc 3.3.2 as its global allocator. mimalloc marks
each memory range that it maps with `madvise(MADV_HUGEPAGE)`, and it returns
freed memory to the system in 64 KiB slices. On a Linux host in the
transparent huge page (THP) mode `madvise`, the kernel backs those ranges with
2 MiB huge pages. A huge page stays allocated until all of it is free or until
memory pressure splits it. So a large build keeps freed memory that no process
maps and that `MemAvailable` does not count. On 2026-12-03, workspace 499
measured 714 to 942 MiB of it at the lowest point of untimed Conductive #709
builds on the E2B template `mokly-build-v11`, with `main` 1a86f5182. With
`MIMALLOC_ALLOW_THP=0`, it was 0, and the peak use fell from 6,273 to 6,561 MiB
to 5,489 and 5,570 MiB.

Decision of 2026-12-03, by the performance orchestrator under Cal's delegation
for performance work, option B of workspace 499's item: on Linux, the `mokly`
process turns THP off for itself at its start, for every command. The change
updates the allocator paragraph of `docs/architecture/rust-core.md` and the
purge-delay paragraph of `crates/mokly-cli/README.md`. The rejected option was
to change nothing. The decision sets its own bar for the official check: on
E2B `mokly-build-v11`, three interleaved pairs of untimed Conductive #709
builds against `main`, the peak use at least 8% lower on the mean, the lowest
`MemAvailable` higher in every pair, the build at most 1% slower on the mean,
and the output byte-identical. The pairs of this change measure against `main`
406de1f5f (#681), the `main` of the official check.

This change does not touch the purge delay, the mimalloc version, the sidecar
count, or the build template. It resolves
`plans/follow-ups/build-publish-transparent-huge-pages.md`, so it deletes that
item and updates the items that link to it.

Contract owners:

- The allocator paragraph of the [Rust core architecture](../docs/architecture/rust-core.md).
- The [CLI README](../crates/mokly-cli/README.md) and its
  [tests README](../crates/mokly-cli/tests/README.md).

## Design calls

Each call below is my call under the decision test of the
`decisions-and-findings` skill. No call changes a requirement, and in each one
option is clearly best on the evidence. The performance orchestrator asked to
see the mechanism and its comparison with `mi_option_set` before the code is
final. A fresh options check merged its options into each call on 2026-12-03.
Its report is in `.context/core-transparent-huge-pages-off/options-check-report.md`.

### 1. How the core turns THP off for all of its memory

- **Root question:** How does the core keep freed memory out of partly used
  huge pages, for all of its memory from the first allocation, in every THP
  mode, without a build time cost?
- **Facts:**
  - mimalloc reads its options before `main`. Its first allocation reserves an
    arena of 1 GiB (`arena_reserve`), commits it, and marks it with
    `MADV_HUGEPAGE` (`prim/unix/prim.c:412-421`). Later arenas follow, 1 GiB
    each, and get the same mark.
  - `MIMALLOC_ALLOW_THP=0` makes mimalloc call `prctl(PR_SET_THP_DISABLE, 1)`
    once in its init (`prim.c:223-231`), and skip the `madvise` calls.
  - Since Linux 5.0, the kernel checks the `PR_SET_THP_DISABLE` flag of the
    process at each page fault and in khugepaged, for every mapping, marked or
    not. A page that faults after the call gets no huge page. Older kernels
    applied the flag only to new mappings. The flag passes to child processes
    across `fork` and `execve`.
- **Options:**
  - **A.** Call `prctl(PR_SET_THP_DISABLE, 1, 0, 0, 0)` first in `main`, on
    Linux. The arenas keep their marks, but each page that faults after the
    call gets a small page. Only the pages that faulted before `main` can be
    huge. It works in the THP modes `madvise` and `always`. Child processes
    inherit the flag. Effort: Small.
  - **B.** Call `mi_option_set(allow_thp, 0)` at the start of `main`. mimalloc
    then skips `madvise` for new arenas only. The first arena keeps its mark,
    so up to 1 GiB of the core still gets huge pages. mimalloc calls `prctl`
    only in its init, so B never calls it. In the mode `always`, B changes
    nothing. It fails the goal. Effort: Small.
  - **C.** Build mimalloc with its `no_thp` Cargo feature (`MI_NO_THP`). It
    removes the `madvise` call at compile time, also before `main`. In the
    mode `always`, the kernel still gives the core huge pages. Effort: Small.
  - **D.** At the start of `main`, execute the binary again with
    `MIMALLOC_ALLOW_THP=0` when the variable is absent. It costs one more
    `execve` for each command, and every child and every nested `mokly` run
    then reads the variable as an explicit choice. Effort: Medium.
  - **E.** A Linux constructor in `.init_array.00100` sets the flag before
    mimalloc's constructor and before the first allocation. Linkers sort
    entries with a priority before the plain `.init_array` entries, where
    mimalloc's constructor is. It also covers the pages before `main`. Cost: a
    `link_section` static and code that runs before the Rust runtime starts,
    a pattern that is new in the repository. Effort: Medium.
  - **F.** Compile mimalloc with `MI_DEFAULT_ALLOW_THP=0`. mimalloc then runs
    the measured `MIMALLOC_ALLOW_THP=0` path itself. `libmimalloc-sys` 0.1.49
    has no feature for the define, so it must come through
    `CFLAGS_{target}`, which hides a developer's own `CFLAGS` for every C
    crate of that target. Effort: Medium.
  - **G.** A plus the `no_thp` feature. No mapping gets the mark. Then
    `MIMALLOC_ALLOW_THP=1` cannot turn THP back on, against call 3. Effort:
    Small.
- **Left out:**
  - `MIMALLOC_ALLOW_THP=0` in the npm shim or the cloud runner. A direct start
    of the native binary keeps the waste.
  - The THP mode `never` or more memory in the build template. They help only
    cloud builds, and Cal decided on 2026-12-01 that Mokly must be fast
    everywhere.
  - `allow_thp=2`, whole-page purges. Workspace 499 measured 770 and 813 MiB
    of hidden memory with it. It fails the goal.
  - A short purge delay. A delay of 0 gained 283 MiB in one run of 2026-12-02,
    against 571 MiB for THP off. It fails the goal.
  - `PR_THP_DISABLE_EXCEPT_ADVISED` of Linux 6.18. mimalloc marks its arenas,
    so they keep huge pages. It fails the goal.
- **Wider fix:** E. It acts before any allocation, so it still holds if more
  memory faults before `main` later.
- **Call:** A, on 2026-12-03. It removes the waste for every page that faults
  after `main` starts, in every THP mode, with one system call. The pair of
  Milestone 1 showed at most 4 MiB of huge pages in the core, the pages from
  before `main`, so E would gain at most 4 MiB.

### 2. Which child processes keep the flag

- **Root question:** Which processes that the core starts, from its own
  helpers to a browser that it opens, run with the THP setting of the host in
  place of the setting of the core?
- **Facts:**
  - The sidecars, the package managers, and full-tree Git start through the
    `setsid` hook of `mokly-platform` (`crates/mokly-platform/src/unix.rs`).
    The sidecars also run the `PR_SET_PDEATHSIG` hook of
    `crates/mokly-sidecar/src/process_parent.rs`. esbuild runs as a child of a
    sidecar. Plain-group Git starts without a hook. Serve starts `xdg-open`
    without a hook, and a browser that it starts can outlive Mokly.
  - In the mode `madvise`, Node and esbuild get no huge pages, because they do
    not call `madvise(MADV_HUGEPAGE)`. So the flag changes them only in the
    mode `always`, in time and in memory.
- **Options:**
  - **A.** The children keep the flag. No code. On a host in the mode `always`,
    the children lose huge pages. Effort: Small.
  - **B.** The sidecar spawner clears the flag in its `pre_exec` hook, when the
    core set it. Effort: Small.
  - **C.** Every spawner clears the flag, plain-group Git included. Plain-group
    Git then needs a hook, which makes each of its spawns fork the core in
    place of `posix_spawn`. Effort: Medium.
  - **D.** The shared `setsid` hook clears the flag, when the core set it, and
    the `xdg-open` spawn gets the same reset. It covers the sidecars and their
    esbuild, the package managers, full-tree Git, and the browser. Effort:
    Medium.
  - **E.** Mark only the core's own mappings with `MADV_NOHUGEPAGE` in place
    of the process flag. A mapping mark ends at `execve`, so no child changes.
    It needs a patched mimalloc. Effort: Large.
- **Left out:** `PR_THP_DISABLE_EXCEPT_ADVISED` for the children. Node and
  esbuild mark no memory, so for them it acts like A on newer kernels only.
- **Wider fix:** E. No current or later spawner can pass the flag on.
- **Rule for the call, set before the data:** inheriting at most 1% slower on
  the mean of the runs in the mode `always`: A. More than 1% slower: D. The
  reset faster but with more memory: ask the performance orchestrator.
- **Data, 2026-12-03:** In the mode `madvise`, the sidecars and esbuild held
  0 MiB of huge pages also with a reset, so E2B builds do not depend on this
  call. In the mode `always`, on the E2B sandbox and `main` 406de1f5f,
  inheriting was 3.5% slower than the sidecar reset on the mean of two runs
  each (335.5 s against 324.2 s). The reset kept 121 MiB more memory at the low
  point (lowest `MemAvailable` 2,612 against 2,734 MiB). One `main` run in the
  same mode took 317.0 s, with a lowest `MemAvailable` of 1,690 MiB.
- **Decision:** D, on 2026-12-03, by the performance orchestrator, for Cal.
  The data hit the third branch of the rule, a faster reset that uses more
  memory, so the call went to him with the recommendation D. Reason: the
  decision covers the `mokly` process, and Mokly must be fast everywhere. D
  keeps the children as fast as today on `always` hosts and keeps most of the
  memory gain there. E would protect better, but a patched allocator is out of
  scope. A Linux test reads the `THP_enabled` line of a child.

### 3. How a user keeps THP for the core

- **Root question:** How does a user keep THP for the core when they want it,
  and which values count as that choice?
- **Options:**
  - **A.** Skip the `prctl` call when the environment holds
    `MIMALLOC_ALLOW_THP` with any value, matched in any case as mimalloc
    matches it. An invalid value then keeps THP on, unlike the purge delay.
    Effort: Small.
  - **B.** At the start of `main`, set the default of the mimalloc option
    `allow_thp` (index 43) to 0 with `mi_option_set_default`. Then call
    `prctl` only when `mi_option_get` returns 0. A valid value in the
    environment keeps priority, and an invalid value gets Mokly's default, as
    for the purge delay. mimalloc also stops marking new arenas. Cost: a
    hard-coded index, like the purge-delay index, that a mimalloc upgrade must
    check again. Effort: Small.
  - **C.** No opt-out. A user who prefers THP has no switch. Effort: Small.
  - **D.** A new `MOKLY_*` variable. It adds a public variable to the help
    contract, its guide text, and its test. Effort: Medium.
- **Left out:** A value parser in Rust. B gives the same result through
  mimalloc's own parser.
- **Wider fix:** B. One parser, mimalloc's own, decides for the purge delay
  and for THP.
- **Call:** B, on 2026-12-03. The first call was A. B applies the rule that
  the README states for the purge delay, with mimalloc's own parser.

## Milestone 1: Measurement before the code

Depends on: none

- [x] One E2B pair in the mode `madvise`, `main` against a prototype of design
      call 1: the hidden memory, the core's huge pages, the lowest
      `MemAvailable`, the peak use, and the time. Evidence:
      `.context/core-transparent-huge-pages-off/evidence/`.
- [x] E2B runs in the mode `always`: the prototype against the prototype with
      the sidecar reset of design call 2, option B. Evidence:
      `.context/core-transparent-huge-pages-off/evidence/summaries-406d-always.jsonl`.
- [x] Apply the answer of the performance orchestrator to design call 2: D.
- [x] Send the mechanism, the comparison with `mi_option_set`, and the pair to
      the performance orchestrator.

## Milestone 2: Documentation

Depends on: 1

- [x] `docs/architecture/rust-core.md`: the allocator paragraph says that on
      Linux the binary turns THP off for its process at its start.
- [x] `crates/mokly-cli/README.md`: the allocator paragraph and the Key Code
      entry of `src/allocator.rs`.
- [x] `crates/mokly-cli/tests/README.md`: the new probe value.
- [x] Delete `plans/follow-ups/build-publish-transparent-huge-pages.md`, and
      update the nine items that link to it.
- [x] Split the Memory Bounds section of `docs/architecture/rust-core.md` into
      `docs/architecture/memory-bounds.md`, because the doc passed 250 lines.
- [x] Change the child sentence of the docs to D, and name the new
      `mokly-platform` module in its README.

## Milestone 3: The switch

Depends on: 1

- [x] Red test first: a debug probe prints the THP flag of the process, and a
      Linux test expects the flag on by default and off with
      `MIMALLOC_ALLOW_THP=1`.
- [x] The switch in `crates/mokly-cli/src/allocator.rs`, called first in
      `main`.
- [x] The child reset of design call 2, D: the shared `setsid` hook of
      `mokly-platform` and Serve's browser start clear the flag in the child
      when the core set it. A Linux integration test reads a child's
      `THP_enabled` line.
- [x] A follow-up item that measures the core's own cost on `always` hosts
      with more runs, as the performance orchestrator asked.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 2, 3

- [x] Byte proof against `main`: the full Conductive #709 output and
      `examples/basic`. Evidence:
      `.context/core-transparent-huge-pages-off/evidence/`.
- [x] Run the targeted tests, the repository suite, and every suite of the
      complete gate named in `AGENTS.md`. Blocked on this machine: the image
      builds of `cloud-infrastructure`, and three known flaky API-start
      timeouts of `cloud-rust` that pass alone. CI runs both. Evidence:
      `.context/core-transparent-huge-pages-off/ledger.md`.
- [x] Commit with Conventional Commits and push the branch. Send the SHA to
      the performance orchestrator.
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
