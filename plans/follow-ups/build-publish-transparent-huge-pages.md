# Transparent huge pages lower build and publish headroom

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-publish-memory-headroom-ec6m`.
- **Location:** `MimallocPurgeDelay` in
  `crates/mokly-cli/src/allocator.rs:59-71`, the pattern that a switch follows,
  `entry_build::run` at `crates/mokly-cli/src/entry_build.rs:20`, and
  `entry_publish::run` at `crates/mokly-cli/src/entry_publish.rs:41`.
- **Reason:** THP off missed the time bar of 2026-12-02 by 0.14 percentage
  points, and nothing needs the memory that it frees yet. The pairs timed
  `MIMALLOC_ALLOW_THP=0` on the released 0.24.0 core, not the switch.

- **Terms:**
  - **Core:** the `mokly` Rust process of the crate `mokly-cli`, without the
    Node sidecar processes that render the entries.
  - **mimalloc:** the global allocator of the core at
    `crates/mokly-cli/src/main.rs:100`, version 3.3.2 from `libmimalloc-sys`
    0.1.49 under `mimalloc` 0.1.52.
  - **THP:** transparent huge pages, the 2 MiB pages that the Linux kernel
    gives to memory that a process marks with `madvise(MADV_HUGEPAGE)`.
  - **MemAvailable:** the kernel's estimate in `/proc/meminfo` of the memory
    that new work can use without swapping.
  - **Same-sandbox pair:** two runs of one command in one cloud build sandbox,
    one for each arm, in an order that alternates between pairs.
- **Background:**
  - Mokly Cloud runs `mokly publish` for each build, as
    `docs/protocol/cloud/cloud-build-runner.md` says. Its runner sets five
    variables at `crates/mkc-build-sandbox/src/command.rs:37-43`: `CI=1`,
    `NO_COLOR=1`, `FORCE_COLOR=0`, `GIT_TERMINAL_PROMPT=0`, and
    `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`. It adds `MOKLY_ENDPOINT` and
    `MOKLY_TOKEN` at lines 47-53.
  - E2B is the hosted sandbox service that runs each Mokly Cloud build. Since
    2026-12-01, production builds run in E2B sandboxes of the build template
    `mokly-build-v11`. It has 4 vCPU, 8,192 MiB of memory, and a 4 GiB swap
    file, as `docs/ops/build-template.md` records.
  - The kernel of `mokly-build-v11` uses the THP mode `madvise`. On
    2026-12-02, `/sys/kernel/mm/transparent_hugepage/enabled` read
    `always [madvise] never`. So only memory that a process marks gets huge
    pages.
  - Serve is the `mokly serve` command, which hosts a catalogue for development
    and compares the working tree with a base commit. The render cache is the
    in-memory cache of rendered documents of each command, at most 256 MiB of
    charged bytes.
  - The mimalloc 3.3.2 sources in `libmimalloc-sys` 0.1.49 show how mimalloc
    uses THP:
    - The option `allow_thp` is 1 by default. mimalloc reads
      `MIMALLOC_ALLOW_THP` at its startup, before the `main` function runs. It
      matches the names of its variables in any case, at
      `c_src/mimalloc/v3/src/prim/unix/prim.c:833`.
    - With the value 1, mimalloc marks each OS allocation of whole 2 MiB pages
      with `madvise(MADV_HUGEPAGE)`, at `prim.c:412-421`. Line 412 is
      `#if !defined(MI_NO_THP)`, line 413 is the guarding `if`, and line 421
      is the `madvise` call.
    - With `MIMALLOC_ALLOW_THP=0`, mimalloc skips that call. It also sets the
      Linux flag `PR_SET_THP_DISABLE` at its startup, at `prim.c:224-231`.
      Line 224 is the `if` on `allow_thp`, line 227 checks the flag with
      `PR_GET_THP_DISABLE`, and line 230 calls
      `prctl(PR_SET_THP_DISABLE, 1, 0, 0, 0)`.
    - With that flag, the kernel gives no huge page to any memory of the
      process, also memory marked with `madvise`. Child processes inherit the
      flag across `fork` and `execve`, as prctl(2) documents.
    - `libmimalloc-sys` 0.1.49 has no named constant for `allow_thp`. Its index
      in the mimalloc 3.3.2 header is 43.
  - Linux splits a partly unmapped huge page only under memory pressure. Until
    then, the whole huge page stays allocated on a split queue, as the
    `thp_deferred_split_page` counter in the kernel's admin guide
    `Documentation/admin-guide/mm/transhuge.rst` describes.
  - mimalloc returns a freed memory range to the operating system after its
    purge delay. In `build` and `publish`, that delay keeps the mimalloc
    default of 1,000 ms, as `crates/mokly-cli/README.md` says.
    `MIMALLOC_PURGE_DELAY` sets it.
  - On Linux without `TMPDIR`, `publish` stages its private build on disk in
    `/var/tmp`, as `docs/protocol/mokly-upload.md` says. The released 0.24.0
    core stages it under the system temporary directory, which is `/tmp`, a
    tmpfs, in `mokly-build-v11`. So every `publish` run below set
    `TMPDIR=/var/tmp` to stage on disk.
  - Conductive is a large Mokly catalogue in the repository
    `Firna-AI/conductive`. Every run of 2026-12-02 used the released 0.24.0
    core on its pull request #709, with 13,736 views. The head was
    `fa86dd8b1a92c378b21198b83f4e4f8f83564815`, and the base `9d94cdcc`.
  - The method of every run of 2026-12-02:
    - It ran in an E2B sandbox of `mokly-build-v11`.
    - It set the same five variables as the runner. Each `publish` run also
      set `MOKLY_ENDPOINT=https://127.0.0.1:9/v1/projects/perf-test/publications`
      and `MOKLY_TOKEN=perf-test-dummy`. That endpoint is unreachable, so the
      upload failed after the build.
    - A sampler read `/proc/meminfo` and the RSS of every process every second.
      It read the `AnonHugePages` line of the core's
      `/proc/{pid}/smaps_rollup` every 5 s.
    - The page writes are the output stage of the build, which writes the files
      of the site. Their start is the first sample in which the private build
      directory held more than 1 MiB.
    - The installed site is the first sample in which the `site` folder of the
      private build directory existed.
  - Three single `publish` runs used
    `mokly publish --config mokly.config.json --repository github.com/Firna-AI/conductive --base 9d94cdcc`.
    Their lowest MemAvailable values were:
    - THP on: 766 MiB.
    - `MIMALLOC_ALLOW_THP=0`: 1,337 MiB.
    - `MIMALLOC_PURGE_DELAY=0`: 1,049 MiB, 283 MiB more than with THP on.
  - In these runs, the lowest point came about 110 s after the page writes
    started. The processes other than the core, mostly the four Node sidecars,
    held 3,712 to 3,996 MiB of RSS, and the core 2,545 to 2,597 MiB:
    - THP on: other processes 3,712 MiB, core 2,597 MiB.
    - THP off: other processes 3,996 MiB, core 2,557 MiB.
    - Purge delay of 0: other processes 3,858 MiB, core 2,545 MiB.
  - The other processes are every process except the core and Git. They are
    mostly the four Node sidecars, plus the `mokly` Node shim and about 100 MiB
    of system processes.
  - The unexplained memory is MemTotal minus MemAvailable, minus the RSS of
    every process, minus the `Shmem` line of `/proc/meminfo`. No process RSS
    explains it. At the lowest point, it was 878 MiB with THP on, 63 MiB with
    THP off, and 501 MiB with the purge delay of 0.
  - In the run with THP on, the core held 752 MiB of huge pages at the lowest
    point, and up to 1,658 MiB during the build.
  - The performance orchestrator, the session that coordinated the performance
    work of 2026-12-02, explains the numbers with a hypothesis that they
    support. Huge pages that mimalloc has partly freed stay allocated until the
    kernel splits them. So they lower MemAvailable, but the RSS of the core
    does not show them.
  - Near the end of the build, before the site was installed, the unexplained
    memory was 1,539 MiB with THP on and 263 MiB with THP off.
  - Four same-sandbox pairs for each command ran on 2026-12-02. Arm a had THP
    on, and arm b set `MIMALLOC_ALLOW_THP=0`.
    - Before each arm, the run got a fresh Mokly cache, a new empty
      `XDG_CACHE_HOME`. On Linux, that is the cache directory under which
      `docs/protocol/mokly-base-cache.md` places the caches.
    - Before each arm, `posix_fadvise(POSIX_FADV_DONTNEED)` evicted the page
      cache of the checkout, `node_modules`, and the npm cache.
    - The `publish` arms set `TMPDIR=/var/tmp`. Their time runs from the start
      to the installed site.
    - The `build` time is the whole run of
      `mokly build --config mokly.config.json --base 9d94cdcc`.
    - No arm used swap.

    | Pair      | First arm | Time, a | Time, b | Change | Lowest MemAvailable, a | Lowest MemAvailable, b | Gain       |
    | --------- | --------- | ------- | ------- | ------ | ---------------------- | ---------------------- | ---------- |
    | publish 1 | a         | 2,386 s | 2,422 s | +1.51% | 534 MiB                | 1,264 MiB              | +730 MiB   |
    | publish 2 | b         | 2,424 s | 2,430 s | +0.25% | 551 MiB                | 1,632 MiB              | +1,081 MiB |
    | publish 3 | a         | 2,081 s | 2,086 s | +0.26% | 442 MiB                | 1,661 MiB              | +1,219 MiB |
    | publish 4 | b         | 2,448 s | 2,510 s | +2.53% | 612 MiB                | 1,447 MiB              | +835 MiB   |
    | build 1   | a         | 2,071 s | 2,080 s | +0.44% | 547 MiB                | 1,582 MiB              | +1,035 MiB |
    | build 2   | b         | 2,430 s | 2,431 s | +0.06% | 609 MiB                | 1,355 MiB              | +746 MiB   |
    | build 3   | a         | 2,462 s | 2,382 s | −3.25% | 526 MiB                | 1,274 MiB              | +748 MiB   |
    | build 4   | b         | 1,766 s | 1,800 s | +1.90% | 492 MiB                | 1,519 MiB              | +1,027 MiB |

  - `publish`: the mean change was +1.14%, and the worst pair +2.53%. The ratio
    of the mean times was +1.17%. Over the whole run, up to the failed upload,
    the change was +1.18%. The standard deviation of the pair changes was 1.1%.
    The mean memory gain was +966 MiB.
  - `build`: the mean change was −0.21%, and the worst pair +1.90%. The
    standard deviation of the pair changes was 2.2%. The mean memory gain was
    +889 MiB.
  - The THP-on arms of the `publish` pairs had a lowest MemAvailable of 442 to
    612 MiB, below the 766 MiB of the single run with THP on. The single runs
    and the pairs ran separately, in separate sandboxes. The pairs are the
    better estimate.
  - On 2026-12-02, the performance orchestrator decided under Cal's
    delegation. THP off for the core in `build` and `publish`, with a `prctl`
    call in the allocator setup, ships only if same-sandbox pairs pass two
    bars for each command:
    - The mean time is at most 1% slower.
    - No pair is more than 3% slower.
  - `publish` failed the bar of the mean, so the branch that added this item
    shipped disk staging only and kept THP on. THP off becomes an option again
    for a later change that needs the memory, such as one that runs more
    renders at the same time. A short purge delay stayed out of that branch.
    Serve keeps its allocator setup.
  - The same decision rejected THP off in `publish` only, because THP off in
    both commands also removes the memory cost of THP from `build`.
  - The pairs timed `MIMALLOC_ALLOW_THP=0`, not the switch below. Both should
    give the same result, because both set `PR_SET_THP_DISABLE` for the core
    and its child processes. Two differences stay:
    - The variable also skips the `madvise` calls of mimalloc.
    - The variable acts before the `main` function. The switch acts at the
      start of `run`, after a small amount of startup allocation.
  - The same branch built and tested the switch that the pairs gated, and then
    did not merge it. A later branch can rebuild it from these parts:
    - In `crates/mokly-cli/src/allocator.rs`, a small trait
      `TransparentHugePages` with a Linux implementation. It returns early when
      the environment holds `MIMALLOC_ALLOW_THP` with any value. Otherwise it
      calls `libc::prctl(libc::PR_SET_THP_DISABLE, 1, 0, 0, 0)` and ignores a
      failure.
    - The switch must match the name `MIMALLOC_ALLOW_THP` in any case, as
      mimalloc does at `prim.c:833`. The test helper at
      `crates/mokly-cli/tests/allocator_tests.rs:13-14` compares names in the
      same way.
    - A call at the very start of `entry_build::run` at
      `crates/mokly-cli/src/entry_build.rs:20` and of `entry_publish::run` at
      `crates/mokly-cli/src/entry_publish.rs:41`. It comes before the render
      cache and before any child process.
    - A debug-only probe in
      `crates/mokly-cli/src/test_faults/allocator_probe.rs` under the fault
      name `allocator-huge-pages`, which `MOKLY_TEST_STATIC_FAULTS` selects.
      Each `run` function calls it right after the switch. It prints
      `allocator-huge-pages-disabled {0|1}` from `prctl(PR_GET_THP_DISABLE)`.
    - A paragraph for the new fault name in `crates/mokly-cli/tests/README.md`.
      Its lines 118-127 document the `allocator` value of
      `MOKLY_TEST_STATIC_FAULTS`.
    - Three Linux tests in `crates/mokly-cli/tests/allocator_tests.rs`. `build`
      and `publish` print 1, and `build` with `MIMALLOC_ALLOW_THP=1` prints 0.
      The `publish` test passes `--endpoint`, `--token`, and `--no-changes`, so
      that it reaches the entry.
    - Two sentences in the allocator paragraph of `crates/mokly-cli/README.md`.
      The first said that on Linux, `build` and `publish` turn off THP for the
      binary and its child processes unless `MIMALLOC_ALLOW_THP` is set. The
      second said that Serve keeps the mimalloc setting.
    - An update of the Key Code entry of `src/allocator.rs` in
      `crates/mokly-cli/README.md:366-369`, and of the module doc of
      `crates/mokly-cli/src/allocator.rs`.
    - `libc` is already a `cfg(unix)` dependency of `mokly-cli`.
- **Problem:** With THP on, the memory that no process RSS explains was 878 MiB
  at the lowest point of one Conductive `publish`, and 63 MiB with THP off. In
  four same-sandbox pairs, THP off raised the lowest MemAvailable of `publish`
  by 966 MiB on the mean. It also made `publish` 1.14% slower on the mean,
  above the bar of 1%. The kernel splits partly freed huge pages under memory
  pressure, so with THP on, MemAvailable can understate the headroom. No arm
  reached swap, so the gain under real pressure is untested.
- **Impact if no action:** A Conductive `publish` keeps 442 to 612 MiB of
  MemAvailable at its lowest point. The real headroom can be larger, because
  the kernel can split the partly freed huge pages under pressure. A larger
  catalogue, or a later change that uses more memory, can still push the cloud
  build into swap.
- **Root question:** How much `publish` time should Mokly give up for more
  memory headroom in a large cloud build, such as a Conductive `publish`?
- **Options:**
  - **A.** Keep THP on, as today. `publish` keeps its time. A Conductive
    `publish` keeps 442 to 612 MiB of MemAvailable at its lowest point.
    Effort: Small.
  - **B.** Turn off THP in `build` only, with the switch that the Background
    describes, called from `entry_build::run` only. `build` passed both bars on
    2026-12-02, with −0.21% on the mean and +1.90% in the worst pair. But the
    cloud runs `publish`, so the cloud build gains no memory. Effort: Small.
  - **C.** Set `MIMALLOC_ALLOW_THP=0` in the environment that the cloud runner
    gives `mokly publish`, at `crates/mkc-build-sandbox/src/command.rs:36-55`.
    Only cloud builds change. The pairs timed this variable on the released
    0.24.0 core, at about 1.1% of `publish` time. The runner then depends on
    the allocator of the core, which no protocol doc names. C also changes the
    environment that `docs/protocol/cloud/cloud-build-runner.md:90-92`
    requires. On 2026-12-02, Cal placed the staging fix of the same memory
    problem in the CLI. Effort: Small.
  - **D.** When a change needs the memory, turn off THP for the core in
    `build` and `publish` with the switch that the Background describes.
    Accept about 1.1% of `publish` time. First run a new same-sandbox time
    check with the switch itself, because the pairs timed the variable, and
    later changes can move the cost. The last check took about 85 minutes of
    wall time with eight sandboxes in parallel, and 36,209 s of arm time. On
    2026-12-02, THP off raised the lowest MemAvailable by 966 MiB in `publish`
    and by 889 MiB in `build`, on the mean. A `MIMALLOC_ALLOW_THP` value in
    the environment keeps priority, so `MIMALLOC_ALLOW_THP=1` keeps THP on.
    Effort: Medium.
  - **E.** At the start of `build` and `publish`, set the default of
    `allow_thp` to 0 with `mi_option_set_default`, as `MimallocPurgeDelay`
    sets the purge delay. mimalloc then stops marking new memory. It affects
    the core only, and memory that mimalloc reserved earlier keeps its marks.
    Its memory and its time are unmeasured. Effort: Medium.
  - **F.** Turn on the `no_thp` Cargo feature of `mimalloc` 0.1.52 and
    `libmimalloc-sys` 0.1.49. On Linux, it defines `MI_NO_THP`, which removes
    the `madvise` call at `prim.c:412-421` for every command, Serve included.
    Child processes keep THP. In the THP mode `always`, the kernel still gives
    huge pages to the core. F changes Serve, which the decision of 2026-12-02
    kept unchanged, and the memory and the time of Serve with it are
    unmeasured. Effort: Medium.
  - **G.** Set the mimalloc option `allow_thp` to 2 in `build` and `publish`.
    THP stays on, but mimalloc then purges in units of 2 MiB, so that a purge
    does not split a huge page. `_mi_os_minimal_purge_size` in
    `c_src/mimalloc/v3/src/os.c:55` and its caller in
    `c_src/mimalloc/v3/src/arena.c:2155` show this. Its memory and its time
    are unmeasured. Effort: Medium.
  - **H.** Set a short purge delay in `build` and `publish`, for example the
    30 ms that `MimallocPurgeDelay` in `crates/mokly-cli/src/allocator.rs`
    sets for Serve. `MIMALLOC_PURGE_DELAY=0` gave +283 MiB at the lowest point
    in one run, and its time is unmeasured. In a Serve screening of
    2026-11-22, a delay of 0 ms raised the CPU time of the core, relative to
    its sidecars, by 5.8%. H also makes three texts stale: the sentence of
    `crates/mokly-cli/README.md` that says `build` and `publish` keep the
    mimalloc default, `crates/mokly-cli/src/allocator.rs:8`, and
    `plans/follow-ups/purge-delay-unmeasured-platforms.md:42-43`. Effort:
    Medium.
  - **I.** Set the THP mode `never` in the build template under `infra/e2b/`.
    It does not depend on mimalloc, and only cloud builds change. It turns off
    THP for every process of the sandbox, the sidecars and Git included. It
    needs a template release, as `docs/ops/build-template.md` describes.
    Effort: Medium.
  - **J.** Raise `memory_mb` in `infra/e2b/build/e2b.toml`, which is 8,192
    today. Only cloud builds gain, and each build costs more. It needs a
    template release, as `docs/ops/build-template.md` describes. Effort:
    Medium.
- **Left out:**
  - THP off in `publish` only. D is better on every point, because `build`
    lost no time with THP off, −0.21% on the mean, and gained 889 MiB.
  - A release of the render cache before the upload. In the runs of
    2026-12-02, the lowest MemAvailable came during the page writes, before the
    upload, so the release could not raise it.
  - Fewer sidecars. [default-sidecar-count.md](./default-sidecar-count.md)
    holds the sidecar count as its own decision.
  - Another allocator for the core.
    [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md)
    holds it as its option E, after a comparison of RSS and speed.
- **Wider fix:** None. The item weighs memory against time, and it holds no
  class of defect.
- **Previous examples:** #482, commit `9639d0a5c`, set a mimalloc option for
  memory after paired checks of memory and time: the 30 ms purge delay that
  Serve sets after its first comparison result is ready. No earlier change set
  THP for the core.
- **Related:**
  - [core-rss-retained-free-pages.md](./core-rss-retained-free-pages.md): the
    same allocator and the same file, `crates/mokly-cli/src/allocator.rs`. It
    splits the core RSS of Serve, and it never measured THP.
  - [mimalloc-v3-7-upgrade.md](./mimalloc-v3-7-upgrade.md): the same
    allocator. The upgrade changes mimalloc under the measurements of this
    item, so a time check after it must use the upgraded core.
  - [purge-delay-unmeasured-platforms.md](./purge-delay-unmeasured-platforms.md):
    the same files, `crates/mokly-cli/src/allocator.rs` and
    `crates/mokly-cli/tests/allocator_tests.rs`. Option H here sets a purge
    delay in `build` and `publish`, which that item says keep the mimalloc
    default.
  - [publish-render-cache-lifetime.md](./publish-render-cache-lifetime.md): the
    same file, `crates/mokly-cli/src/entry_publish.rs`, and the same runs of
    2026-12-02. In those runs, its release of the cache could lower only the
    memory of the upload, not the lowest point that this item measures.
  - [default-sidecar-count.md](./default-sidecar-count.md): the same cause. The
    sidecars were the largest holder of memory at the lowest point, and fewer
    sidecars give headroom in the same build.
  - [purge-delay-switch-after-replaced-changes.md](./purge-delay-switch-after-replaced-changes.md):
    the same text. Its fix and option D here both edit the allocator paragraph
    and the Key Code entry of `crates/mokly-cli/README.md`, and the module doc
    of `crates/mokly-cli/src/allocator.rs`.
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md):
    the same Conductive cloud build and the same runner code at
    `crates/mkc-build-sandbox/src/command.rs:36`. A time cost of option D would
    show in its times.
  - [empty-tmpdir-puts-scratch-in-checkout.md](./empty-tmpdir-puts-scratch-in-checkout.md):
    the same code. Its option B moves `configure_temporary_files` out of the
    start of `entry_publish::run`, where a THP switch of this item goes. The
    two changes do not depend on each other.
  - [heap-growth-gains-missed-template.md](./heap-growth-gains-missed-template.md):
    the same cause. The sidecars held most of the memory at the lowest point
    of these builds. A larger heap growth factor for the sidecars lowered that
    point in a Conductive PR #709 build on the template. So a later change of
    that factor can need the memory that option D here frees.
- **Recommendation:** D. It keeps today's `publish` time while nothing needs
  the memory, and it frees about 900 MiB for the change that does.
- **Action:** ask the user, because A and D trade about 1.1% of `publish` time
  against about 900 MiB of memory headroom, and no option is clearly best.
