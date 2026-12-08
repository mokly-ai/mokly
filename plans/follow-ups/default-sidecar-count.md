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
  - **Sidecar:** one Node process of the sidecar pool of a command, under
    `packages/mokly/src/sidecar`, which bundles, evaluates, and renders the
    JavaScript entries.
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
- **Background:**
  - `docs/protocol/mokly-sidecar.md:17` makes the machine's core count the
    default pool size. That count is the default limit, in logical CPUs.
    `--sidecars {n}` and `MOKLY_SIDECARS` override it.
  - Since #330 on 2026-11-18, a default pool reserves each slot after the
    first only under memory admission.
  - A pool adds a sidecar only when a request finds no idle sidecar of its
    source root, as `crates/mokly-sidecar/README.md:101-102` says.
  - Each sidecar loads the whole bundle: React, the renderer, and every entry
    module. Each sidecar holds its own copy of the bundle, about 220 MiB when
    idle on 2026-10-27.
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
    2026-11-30. `docs/ops/build-template.md:562-564` records only the 8 vCPU.
    With the default limit, the pool started 5 sidecars under memory
    admission. The first render pass then ended at 214 and 216 s. With
    `MOKLY_SIDECARS=4`, it ended at 180 and 200 s. An explicit count also
    turns off memory admission, at
    `crates/mokly-cli/src/render_runtime.rs:132-135` (`Services::with_profile`).
  - A build without Changes first renders its head views into the head
    capture, an in-memory store of at most 256 MiB. Its assembly, in
    `crates/mokly-static/src/assembly.rs`, then writes the output files to
    the private stage.
  - Since #639 merged on 2026-12-01, that assembly reads its views through a
    window of twice the worker count, under
    the section "Window" of `docs/protocol/mokly-build-pass.md`. That
    worker count is the number of logical CPUs that the process can use, at
    `crates/mokly-cli/src/render_runtime.rs:136-138` (`Services::with_profile`). A
    lower default limit does not change it.
  - In that assembly, a view that neither the head capture nor the render
    cache holds renders again. The render cache is the separate in-memory
    cache of rendered documents, at most 256 MiB, at
    `crates/mokly-cli/src/render_runtime.rs:39` (`RENDER_CACHE_BYTES`). The
    sidecar capacity limits how many JavaScript views render at once. Memory
    admission can hold that capacity below the default limit. So a lower
    default limit can slow the assembly of a large catalogue whose head
    capture drops views.
  - Since 2026-12-03, `build` and `publish` with Changes use the view pass of
    `docs/protocol/mokly-build-pass.md` with no captures. The pass runs on
    twice the worker count of threads, where the worker count is the number
    of logical CPUs that the process can use, with no upper limit, and it
    holds at most four views per pass thread: 32 views on 4 CPUs. Each slot reads the head view, then the base
    view, since commit `6b6dfa06d`. The document key is the hash of the
    view's render inputs. A view with the same key on both sides renders for
    the head. The base takes that composition from the render cache, or from
    its slot when the render cache no longer holds it. Other JavaScript reads
    can need their own sidecar render.
  - On Conductive pull request #709, an E2B build with Mokly at commit
    `3dea0cd2c` counted 9,596 sidecar renders: 6,868 base views and 2,728
    head views whose keys moved. That build read the base first.
  - Since 2026-12-04, each read of a slot of the view pass and each lead
    read holds a permit of its side, under
    `docs/protocol/mokly-build-pass.md#slot-read-limits`. The read capacity
    is the smaller of the capture worker count and the
    sidecar capacity when the pass starts
    (`crates/mokly-cli/src/capture_workers.rs:53-58`,
    `crates/mokly-compare/src/pass_slot_reads.rs:54-60`). At a read capacity
    of one, one side owns the one read at a time, so the slot reads and the
    lead reads change the root of a sidecar only when the read passes to the
    other side (`crates/mokly-compare/src/pass_read_state.rs:137-152`). The
    comparison resource reads take no permit, so they can still change a
    root, as `plans/follow-ups/comparison-reads-bypass-side-permits.md`
    records. The head also
    reads ahead into a lead buffer, under
    `docs/protocol/mokly-build-pass.md#lead-reads`. New lead reads stop at a
    charge of 256 MiB, and the lead reads that already run can take the
    charge beyond it. The one-sidecar build of Conductive #709 on 2026-12-04,
    with the runtime of `376abfc4a`, reported a `leadPeakBytes` of
    268,621,616 bytes, 186,160 bytes above the bound. At two or more,
    the base gets half, rounded down, and the head gets the rest
    (`pass_read_state.rs:47-55`). When one side has no reads left to start,
    the other side gets one more read for each whole 220 reads that it still
    has to start, up to the read capacity (`pass_read_state.rs:154-162`). A
    read capacity of four gives each side two reads at the start. A read
    capacity of three gives the head two reads and the base one. A lower
    default limit can slow a build with Changes of a large JavaScript
    catalogue on a host whose CPUs have room.
  - On the E2B build template, with 4 vCPU, the CPUs bound the view pass at a
    capacity of four. In a timed build of commit `2b0010e33` on 2026-12-04,
    machine samples showed the four CPUs 92 to 98 % busy for most of the
    pass, with the core using about 1.3 CPUs and the sidecars about 2.4. So
    more sidecars do not shorten the view pass on such a host.
- **Problem:** Machines with many logical CPUs and enough free memory still
  start one sidecar per logical CPU under load. Memory admission stops growth
  only when the memory estimate runs short. On the example catalogue of
  2026-10-27, the extra sidecars added memory and no speed.
- **Impact if no action:** A laptop with 12 logical CPUs and enough free
  memory can still start 12 sidecars, about 2.6 GiB of idle bundle copies.
- **Root question:** How many sidecars should a command start by default, so
  that renders stay fast and memory stays low?
- **Options:**
  - **A.** Change nothing, and document `--sidecars` in the guides. The guides
    already list the flag, for example at `docs/guides/cli/build.md:27`, but
    they do not say when a lower count saves memory. Cost: a default pool
    still starts one sidecar per logical CPU under load, until a user sets
    the flag. Effort: Small.
  - **B.** Cap the default, for example at 4. Users can still raise it with
    `--sidecars`. Choose the cap from a new benchmark at several counts:
    - Build `examples/basic` and the large React fixture.
    - Also build one catalogue whose head capture drops views. At its default
      size, the large fixture keeps every view in its head capture, under
      `docs/protocol/mokly-comparison-capture.md:68-70`. So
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
    - Also run a build with Changes at the default limit and at each count,
      with a `@mokly/mokly` release that contains the view pass. An example
      is Conductive pull request #709 at `fa86dd8b1` with
      `mokly build --base 9d94cdcc --debug-timings`. Record the
      `review.compare-views` span, which holds the view pass, and the same
      count of `sidecar.spawn` spans.
    - Cost: that catalogue needs access to `Firna-AI/conductive`. Each of its
      runs takes several minutes.
    - Effort: Medium (estimate).
  - **C.** Start one sidecar, and add more only while requests wait, up to
    the default limit. Stop idle sidecars. The on-demand start and the memory
    admission of the Background already give the first part. Only the stop
    of idle sidecars is new. This changes the pool and needs new tests.
    C changes or meets two rules of `docs/protocol/mokly-sidecar-memory.md`:
    - Lines 100-104 end a reservation only when its slot goes out of use for
      the life of the pool, or when the pool stops.
    - Lines 112-113 rejected a pool that ends idle sidecars while memory is
      low, because the pool would lose warm bundles and compile them again.
    - Effort: Large (estimate).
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
    - A lower limit also lowers the slot read limits of the view pass,
      under `docs/protocol/mokly-build-pass.md#slot-read-limits`. They split
      the smaller of the logical CPU count and N, the sidecar capacity when the view
      pass starts, between the head and the base: half for the base, rounded
      down, and the rest for the head. An N of 4 gives each side 2 reads at
      the start. An N of 2 gives each side 1 read.
    - Under D, a host with 2 logical CPUs on 1 core gets a capacity of one.
      Then one side of the view pass owns the one read at a time, and the
      one sidecar changes root only when the read passes to the other side,
      under the same section.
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
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md):
    a shared cost, the build time of Conductive at `3371d05f2`. That task
    compares CLI 0.23.0 with 0.24.0 or later on the 4-vCPU template
    `mokly-build-v10`, at the default limit.
  - [sidecar-limit-named-core-count.md](./sidecar-limit-named-core-count.md): the same code, the default limit at `crates/mokly-cli/src/entry.rs:77`, which that item names in logical CPUs. The review of 2026-12-01 split that item off this item as a wider fix.
  - [eager-base-competes-with-head-usage.md](./eager-base-competes-with-head-usage.md):
    the same code. Its calm rounds measure eager base preparation in a
    default pool, whose size is the default limit. Option D here can set that limit
    below 3, and Serve then starts no eager base preparation.
  - [heap-growth-gains-missed-template.md](./heap-growth-gains-missed-template.md):
    the same cause. Its heap growth factor sets how large each sidecar heap
    grows, and a larger factor lowered the lowest MemAvailable of a build on
    the template.
  - [page-write-window-head-of-line.md](./page-write-window-head-of-line.md):
    a shared cost, the renders in the ordered assembly window of twice the
    worker count for head-only builds. One slow view there stops new
    renders, and the sidecar capacity bounds how many render at once.
  - [storybook-merge-small-costs.md](./storybook-merge-small-costs.md): a weak
    link, the same code. Its sidecar count gives the default limit that the
    decision here changes. Neither item waits for the other.
  - `plans/follow-ups/view-pass-end-peak-memory.md`: the same low point. The view pass of a build with Changes reaches its lowest MemAvailable with four sidecars still running, and fewer sidecars hold less memory there.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same span. Option B here records the `review.compare-views` span, which holds the view pass today, and that work moves the pass to `output.views`, under the timing records that Cal chose on 2026-12-04.
  - `plans/follow-ups/comparison-reads-bypass-side-permits.md`: a weak link. A lower default limit gives a build a lower read capacity, and at a read capacity of one the comparison resource reads of that item can change the root of the only sidecar.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same builds. It moves the `--no-changes` builds that option B here measures into the view pass, so a benchmark after that work measures the pass, not the head capture. Cal chose that work on 2026-12-05. Until it lands, the two items share a cost, the second renders of the JavaScript views that neither the head capture nor the render cache holds. Since #639, the sidecar capacity limits how many of them render at once. The default limit bounds that capacity. Memory admission can hold it below that limit.
  - `plans/follow-ups/compare-readme-copies-lead-read-rules.md`: a weak link, the same class. This item and that README copy rules of the Lead Reads section of `docs/protocol/mokly-build-pass.md`. Neither item waits for the other.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: a weak link, the same code. The read capacity of the Background here reaches `CaptureWorkers::capture_parallelism`, at `crates/mokly-cli/src/capture_workers.rs:53-58`, through the `capture_parallelism` forwards of `Session`, `CancellableWorkers`, and `CountedWorkers`. A dropped forward falls back to a default that returns the worker count. Then neither the sidecar capacity nor a lower default limit would bound the slot read limits. Option B of that item makes those forwards required. Its option E moves the worker chain at `crates/mokly-cli/src/render_runtime.rs:136-145`, where the Background here reads the worker count. Neither item waits for the other.
- **Recommendation:** B. It removes most of the idle memory with a small
  change, and C can follow when large catalogues need it.
- **Action:** ask the user, because option B changes the default pool size
  that `docs/protocol/mokly-sidecar.md` states.
