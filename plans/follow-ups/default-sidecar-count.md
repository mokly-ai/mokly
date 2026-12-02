# Sidecars per logical CPU add memory, not speed

- **Severity:** Medium. **Effort:** Medium (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from decision 6 of the closed "Hash-Based Content
  Caching" workspace, 2026-10-27, which the user did not answer.
- **Location:** `docs/protocol/mokly-sidecar.md:17`,
  `crates/mokly-cli/src/options.rs:50` (`validate`, the default pool size),
  and `crates/mokly-cli/src/entry.rs:77` (`Environment.cores`).
- **Reason:** The fix changes a documented default of the sidecar protocol,
  and the user has not chosen an option.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **Sidecar pool:** the set of sidecars of one command. Each sidecar
    loads the whole bundle: React, the renderer, and every entry module.
  - **Logical CPU:** a hardware thread that the process can use, so a core
    with 2 threads gives 2 logical CPUs.
  - **Default limit:** the most sidecars that a pool can start without
    `--sidecars` or `MOKLY_SIDECARS`, which is the number of logical CPUs
    from `std::thread::available_parallelism()` at
    `crates/mokly-cli/src/entry.rs:77`.
  - **Memory admission:** the rule that lets a default pool reserve one more
    sidecar slot only when the memory estimate covers the sums of
    `docs/protocol/mokly-sidecar-memory.md#default-admission`.
  - **Sidecar capacity:** the number of sidecars that a pool can run now, as
    `docs/protocol/mokly-sidecar-memory.md#capacity` defines it.
  - **Head capture:** the in-memory store of rendered views, at most 256 MiB,
    that `mokly build` and `mokly publish` fill once before they write output.
  - **Render cache:** the separate in-memory cache of rendered documents, at
    most 256 MiB, at `crates/mokly-cli/src/render_runtime.rs:41`
    (`RENDER_CACHE_BYTES`).
  - **Render store:** the on-disk store of rendered documents in the user's
    cache directory, under `docs/protocol/mokly-render-store.md`. On Linux,
    that directory is `XDG_CACHE_HOME` when it is set.
  - **Assembly:** the step of `mokly build` and `mokly publish` that writes
    every output file, in `crates/mokly-static/src/assembly.rs`.
- **Background:**
  - `docs/protocol/mokly-sidecar.md:17` makes the machine's core count the
    default pool size. That count is the default limit, in logical CPUs.
    `--sidecars {n}` and `MOKLY_SIDECARS` override it.
  - Since #330 on 2026-11-18, a default pool reserves each slot after the
    first only under memory admission.
  - A pool adds a sidecar only when a request finds no idle sidecar of its
    source root, as `crates/mokly-sidecar/README.md:101-102` says.
  - Each sidecar holds its own copy of the bundle, about 220 MiB when idle
    on 2026-10-27.
  - On 2026-10-27, a development build of `examples/basic` on 8 CPUs gave
    these runs:
    - Build without Changes: 1 sidecar 61 s and 1.8 GiB, 2 sidecars 56 s
      and 2.2 GiB, 4 sidecars 56 s and 2.6 GiB, 8 sidecars 57 s and 3.1
      GiB.
    - Build with Changes: 2 sidecars 181 s and 2.2 GiB, 8 sidecars 182 s
      and 4.1 GiB.
  - On 2026-10-26 the large React fixture, with 2 sidecars, kept both
    sidecars busy in its parallel passes. So a large React catalogue can
    gain from more sidecars. `npm run fixture:large -- --variant react`
    generates that fixture, as `tests/fixtures/large/README.md` says.
  - The performance work of 2026-10-27 to 2026-10-29 changed render times.
    Until 2026-11-30, nobody measured the sidecar count after it.
  - Conductive is a large Mokly catalogue in the repository
    `Firna-AI/conductive`. An E2B template is the sandbox image in which a
    Mokly Cloud build runs, under `docs/protocol/cloud/cloud-build-template.md`.
  - On 2026-11-30, Conductive at `3371d05f2` ran `mokly build --no-changes`
    with `@mokly/mokly` 0.21.0 on the E2B template `mokly-build-v9`, two
    runs each. Its 8 vCPU are 8 logical CPUs on 4 cores, as the investigation
    of the branch `calummoore/cpu-performance-issue-59gf` reported on
    2026-11-30. `docs/ops/build-template.md:551` records only the 8 vCPU.
    With the default limit, the pool started 5 sidecars under memory
    admission. The first render pass then ended at 214 and 216 s. With
    `MOKLY_SIDECARS=4`, it ended at 180 and 200 s. An explicit count also
    turns off memory admission, at
    `crates/mokly-cli/src/render_runtime.rs:134-137` (`Services::with_profile`).
  - Since #639 merged on 2026-12-01, assembly reads its views through a window
    of twice the worker count, under
    `docs/protocol/mokly-comparison-capture.md:73-79`. That
    worker count is the number of logical CPUs that the process can use, at
    `crates/mokly-cli/src/render_runtime.rs:138-140` (`Services::with_profile`). A
    lower default limit does not change it. Assembly reads a view that the
    head capture does not hold from the render cache. Then it reads the
    render store, when the `build` and `publish` of the CLI read that store,
    as stage 1 below adds. On 2026-12-02 no release did: releases from 0.20.0
    read the store only in Serve. Assembly renders the view again only when
    neither holds it. The sidecar capacity limits how many JavaScript views render at
    once. Memory admission can hold that capacity below the default limit. So
    a lower default limit can slow the assembly of a large catalogue whose head
    capture drops views that the render store does not hold.
  - Stage 1 of `plans/remote-render-cache.md` makes `build` and `publish` read
    the render store after a render cache miss, and offer each document that
    they render to the store. A later run then reads each unchanged view that
    the store holds in place of rendering it. The store holds only the offers
    that its writer accepts. `DocumentWriter::offer` drops an offer when the
    pending lock is busy or the pending set is full
    (`crates/mokly-compare/src/render_writer.rs:74-88`).
  - On 2026-12-02, a cold and then a warm `mokly build --no-changes` of
    Conductive at `9c2f1198a`, with a release build of stage 1 at
    `2252c571e`, ran on a development computer with 4 vCPU and 7.76 GiB. The
    cold run dropped 349 offers, and the warm run still made 524 sidecar
    renders.
  - A run that starts with an empty store reads back a view that its head
    capture drops when the store holds it. No release contained stage 1 on
    2026-12-02. All the other measurements of this item were taken before
    stage 1.
- **Problem:** Machines with many logical CPUs and enough free memory still
  start one sidecar per logical CPU under load. Memory admission stops growth
  only when the memory estimate runs short. On the example catalogue of
  2026-10-27, the extra sidecars added memory and no speed.
- **Impact if no action:** A laptop with 12 logical CPUs and enough free
  memory can still start 12 sidecars, about 2.6 GiB of idle bundle copies.
- **Root question:** How many sidecars should a command start by default, so
  that renders stay fast and memory stays low?
- **Options:**
  - **A.** Change nothing, and document `--sidecars` in the guides. Cost:
    under load, a machine with many logical CPUs and enough free memory still
    starts one sidecar for each logical CPU, each with an idle bundle copy of
    about 220 MiB. Effort: Small.
  - **B.** Cap the default, for example at 4. Users can still raise it with
    `--sidecars`. Choose the cap from a new benchmark at several counts:
    - Build `examples/basic` and the large React fixture.
    - Also build one catalogue whose head capture drops views. At its default
      size, the large fixture keeps every view in its head capture, under
      `docs/protocol/mokly-comparison-capture.md`. So
      it runs no second render. An example is Conductive at `3371d05f2` with
      `@mokly/mokly` 0.24.0 or later. Release 0.24.0 is the first release that
      contains #639, commit `d2155653a`.
    - For that catalogue, run `mokly build --no-changes --debug-timings` at
      the default limit and with `--sidecars {n}` at each count. Record the
      `output.stage` span and the number of `sidecar.spawn` spans without a
      `sidecar.recycle` parent. Count each span by its `start` record. Record
      the number because an explicit count
      turns off memory admission. A run at a count can then start more
      sidecars than a capped default pool would.
    - Give each run an empty render store: on Linux, set `XDG_CACHE_HOME` to a
      new empty directory, as the benchmark does for a test-owned cache
      (`emptyCacheRoot` and `moklyCacheEnvironment` in `scripts/large/benchmark.ts:63` and `:89`).
      Otherwise a run with stage 1 reads the documents that an earlier run
      stored, and renders fewer views than the runs before it. With stage 1, a
      view that the head capture drops renders again only when the store does
      not hold it, so also record the `hits`, `misses`, and `drops` of the
      last `render.store` record of each run.
    - Cost: that catalogue needs access to `Firna-AI/conductive`. Each of its
      runs takes several minutes.
    - Effort: Medium (estimate).
  - **C.** Start one sidecar, and add more only while requests wait, up to
    the default limit. Stop idle sidecars. The on-demand start and the memory
    admission of the Background already give the first part. Only the stop
    of idle sidecars is new. This changes the pool and needs new tests.
    Effort: Large (estimate).
  - **D.** Make the default limit the smaller of two counts, and keep memory
    admission:
    - The physical cores of the host, from `System::physical_core_count()` of
      the `sysinfo` crate. On Linux, `sysinfo` 0.39.6, the version in
      `Cargo.lock`, counts the distinct cores that `/proc/cpuinfo` lists. It
      ignores the affinity mask and the CPU quota of the process.
    - The logical CPUs that the process can use, from
      `available_parallelism()`. This is the current default limit.
    - When `physical_core_count()` returns `None` or 0, keep the current
      default limit.
    - The capped count never raises the limit. It lowers the limit to the core
      count when the process can use more logical CPUs than the host has
      cores. So it halves the limit for a process that can use every logical
      CPU of a host with 2 threads per core. It changes nothing when the
      process can use no more CPUs than the host has cores.
    - On `mokly-build-v9`, with the 4 cores that the investigation reported,
      it gives 4, the count of the `MOKLY_SIDECARS=4` runs above.
    - `mokly-build-v10` and `mokly-build-v11` have 4 vCPU each.
      `infra/e2b/build/e2b.toml:3` (`cpu_count`) sets the vCPU count of
      `mokly-build-v11`. On 2026-12-01, the repository records no core
      topology for either template. Production builds have used
      `mokly-build-v11` since 2026-12-01, as `docs/ops/build-template.md`
      records. If those 4 vCPU are 2 cores with 2 threads each, D halves the
      limit there from 4 to 2. Before you choose D, record the topology with
      `lscpu` in a sandbox of each template.
    - A capped count below 3 turns off eager base preparation in Serve, under
      `docs/protocol/mokly-eager-base-preparation.md#start`, at
      `crates/mokly-cli/src/serve_eager.rs:79` (`EagerAttempts::configure`).
      For example, the limit of a process that can use all 4 logical CPUs of
      a host with 2 cores falls from 4 to 2.
    - On 2026-12-01, only `mokly-sidecar` depends on `sysinfo`, for its
      memory reads. `mokly-cli` sets the limit at
      `crates/mokly-cli/src/entry.rs:77` (`Environment.cores`). It reaches
      `sysinfo` only through `mokly-sidecar`. So D adds `sysinfo` to
      `mokly-cli`, or a core count function to `mokly-sidecar`.
    - Effort: Small (estimate).
- **Left out:** A single sidecar for every catalogue. Large React
  catalogues use more than one at full load.
- **Wider fix:** C. The pool then sizes itself to each catalogue.
- **Previous examples:** PR #225 bounds Serve's background pass by the
  smaller of the worker count and the sidecar count. #330 of 2026-11-18
  bounds the growth of a default pool by available memory.
- **Related:**
  - [esbuild-memory-after-bundle.md](./esbuild-memory-after-bundle.md): the
    other large part of sidecar memory.
  - [serve-sidecar-prestart.md](./serve-sidecar-prestart.md): it changes
    when sidecars start.
  - [cold-start-base-overlap-memory.md](./cold-start-base-overlap-memory.md):
    the pool size sets the sidecar memory that any early base work must fit
    beside.
  - [serve-edit-background-pass-split.md](./serve-edit-background-pass-split.md):
    a shared cost, the warm Serve background pass, whose window the pool size
    bounds. That item left the default pool size to this item.
  - [page-write-window-head-of-line.md](./page-write-window-head-of-line.md):
    a shared cost, the renders of the page-write stream of assembly. The
    sidecar capacity, which the default limit bounds, limits how many of them
    render at once, and that item changes the window that starts them.
  - [head-capture-overflow-renders-twice.md](./head-capture-overflow-renders-twice.md):
    a shared cost, the second renders of the JavaScript views that the head
    capture drops and the render store does not hold. The sidecar capacity
    limits how many of them render at once. The default limit bounds that
    capacity, and memory admission can hold it below that limit.
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md):
    a shared cost, the build time of Conductive at `3371d05f2`. That task
    compares CLI 0.23.0 with 0.24.0 or later on the 4-vCPU template
    `mokly-build-v10`, at the default limit.
  - [sidecar-limit-named-core-count.md](./sidecar-limit-named-core-count.md): the same code, the default limit at `crates/mokly-cli/src/entry.rs:77`, which that item names in logical CPUs. The review of 2026-12-01 split that item off this item as a wider fix.
  - [eager-base-competes-with-head-usage.md](./eager-base-competes-with-head-usage.md):
    the same code. Its task measures eager base preparation in a default
    pool, whose size is the default limit. Option D here can set that limit
    below 3, and Serve then starts no eager base preparation.
  - [build-publish-transparent-huge-pages.md](./build-publish-transparent-huge-pages.md):
    the same cause, the memory headroom of a Conductive `publish`, whose
    largest holder of memory at its lowest point was the sidecars.
- **Recommendation:** B. It removes most of the idle memory with a small
  change, and C can follow when large catalogues need it.
- **Action:** ask the user, because option B changes the default pool size
  that `docs/protocol/mokly-sidecar.md` states.
