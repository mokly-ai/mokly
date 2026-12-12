# Huge page switch cost unknown on `always` hosts

- **Severity:** Low. **Effort:** Medium. **Confidence:** Low. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-core-frees-memory-without-ibql`, at the request of
  the performance orchestrator.
- **Location:** `ProcessHugePages` in `crates/mokly-cli/src/allocator.rs:48`,
  with `turn_off_by_default` at line 52, and `turn_off_for_process` in
  `crates/mokly-platform/src/huge_pages.rs:20`.
- **Reason:** One run cannot settle the cost, and the official check measures
  only the THP mode `madvise`.

- **Terms:**
  - **THP:** transparent huge pages, the 2 MiB pages that Linux can give to the
    memory of a process in place of 4 KiB pages.
  - **THP mode:** the host setting in
    `/sys/kernel/mm/transparent_hugepage/enabled`. The mode `madvise` gives
    huge pages only to memory that a process marks with
    `madvise(MADV_HUGEPAGE)`. The mode `always` gives them to all anonymous
    memory.
  - **Core:** the `mokly` Rust process of the crate `mokly-cli`, without the
    Node sidecar processes that render the entries.
  - **Peak use:** 7,956 MiB minus the lowest `MemAvailable` of a run.
    `MemAvailable` is the kernel's estimate in `/proc/meminfo` of the memory
    that new work can use without swapping.
  - **ABBA order:** the order A, B, B, A for each two pairs of runs, so that a
    steady change of the host speed affects both arms alike.
- **Background:**
  - E2B is the hosted sandbox service that runs each Mokly Cloud build. Its
    build template `mokly-build-v11` runs the THP mode `madvise`, with kernel
    6.1.189. Root on an E2B sandbox can switch the mode with
    `echo always > /sys/kernel/mm/transparent_hugepage/enabled`.
  - Since the branch `calummoore/conductive-core-frees-memory-without-ibql` of
    2026-12-03, the core turns THP off for its own process at its start on
    Linux. It sets the Linux process flag `PR_SET_THP_DISABLE`, which child
    processes inherit.
  - When the core set the flag itself, the children that it starts through
    the shared process-tree hook of `mokly-platform` clear it before they run.
    So they keep the host setting. These are the Node sidecars with their
    esbuild, the package managers, and full-tree Git.
  - A valid `MIMALLOC_ALLOW_THP` value such as `1` keeps THP on for the core.
    So one binary can run both arms: the default against
    `MIMALLOC_ALLOW_THP=1`. Those children run with the host setting in both
    arms, so the arms differ only in the THP setting of the core.
  - The decision of 2026-12-03 to turn THP off set the bar of its official
    check. The check runs three interleaved pairs of untimed Conductive PR
    #709 builds against `main` on `mokly-build-v11`. The build may be at most
    1% slower on the mean. That template runs the mode `madvise`, so the check
    measures no host in the mode `always`.
  - On 2026-12-03, one E2B sandbox of `mokly-build-v11` ran these builds:
    - Each run was an untimed
      `mokly build --config mokly.config.json --base 9d94cdcc` of Conductive
      PR #709, at head `fa86dd8b1`. Conductive is a large Mokly catalogue in
      the repository `Firna-AI/conductive`.
    - Each run had a fresh `XDG_CACHE_HOME`, and the page cache was dropped
      before it.
    - The arms were `main` 406de1f5f and prototypes of the change of that
      branch.
  - In the mode `madvise`, two pairs ran in the order main, prototype,
    prototype, main:
    - `main` took 349.4 and 325.3 s, and the prototype took 338.9 and
      337.9 s. The prototype was 0.3% slower on the mean.
    - The peak use was 6,216 and 6,153 MiB for `main`, and 5,328 and
      5,135 MiB for the prototype.
  - In the mode `always`, five runs had three arms:
    - The order was prototype, reset, main, reset, prototype.
    - In the prototype arm, every child kept the flag of the core. In the
      reset arm, the sidecars cleared it before they ran, like the merged
      core.
    - The prototype took 330.7 and 340.3 s, a mean of 335.5 s. The reset arm
      took 326.1 and 322.3 s, a mean of 324.2 s. `main` took 317.0 s in its
      one run.
    - So the switch of the core itself may cost about 2% there, 324.2 against
      317.0 s. Only one `main` run supports that figure.
    - At its lowest point, `main` kept 835 MiB of freed memory in partly used
      huge pages. Its lowest `MemAvailable` was 1,690 MiB, against 2,612 MiB
      for the reset arm.
  - The host got faster during the session. The total user CPU time of a
    build fell from 1,075 to 975 s across the runs, whatever the arm.
  - In the mode `madvise`, the sidecars and esbuild held no huge pages in the
    reset arm either, so the reset arm and the prototype differ in nothing
    there. Still, one run of each took 334.3 and 348.5 s, 4% apart. So only
    interleaved runs in one sandbox compare.
- **Task:**
  1. Start one E2B sandbox of `mokly-build-v11`. Set its THP mode to `always`
     as root.
  2. Build the core from `main` after the branch
     `calummoore/conductive-core-frees-memory-without-ibql` merged. Use the
     command, the fresh cache, and the dropped page cache of the runs above.
  3. Run at least three interleaved pairs in ABBA order: the default against
     `MIMALLOC_ALLOW_THP=1`.
  4. Record the wall time of each run, the mean of each arm, the spread, and
     the lowest `MemAvailable` of each run.
  5. When the switch of the core costs more than 1% on the mean, write a
     decision item with options. One option keeps THP for the core only in
     the mode `always`. Give the memory cost of each option, from the
     `always` runs above and the new runs.
- **Impact if no action:** Builds on hosts in the mode `always` may stay about
  2% slower, and nobody weighs that cost against the memory that the switch
  frees there.
- **Needs:** An E2B key, a sandbox of `mokly-build-v11` for about one hour,
  and read access to `Firna-AI/conductive`.
- **Done when:** The pairs and their result are recorded in this item, or in a
  decision item that replaces it.
- **Related:**
  - [connect-agents-keep-thp-off.md](./connect-agents-keep-thp-off.md): the
    same THP design. Each agent that `mokly connect` starts keeps THP off,
    while the design gives the host setting to the other third-party
    children. A result here can change which processes turn THP off, and so
    the answer there.
