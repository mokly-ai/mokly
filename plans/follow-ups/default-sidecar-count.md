# One sidecar per core adds memory, not speed

- **Severity:** Medium. **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from decision 6 of the closed "Hash-Based Content
  Caching" workspace, 2026-10-27, which the user did not answer.
- **Location:** `docs/protocol/mokly-sidecar.md:17` and
  `crates/mokly-cli/src/options.rs:43`.
- **Reason:** The fix changes a documented default of the sidecar protocol,
  and the user has not chosen an option.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **Sidecar pool:** the set of sidecars of one command. Each sidecar
    loads the whole bundle: React, the renderer, and every entry module.
  - **Memory admission:** the rule that lets a default pool reserve one more
    sidecar slot only when the memory estimate covers the sums of
    `docs/protocol/mokly-sidecar-memory.md#default-admission`.
  - **Head capture:** the in-memory store of rendered views, at most 256 MiB,
    that `mokly build` fills once before it writes output.
  - **Assembly:** the step of `mokly build` that writes every output file, in
    `crates/mokly-static/src/assembly.rs`.
- **Background:**
  - `docs/protocol/mokly-sidecar.md:17` makes the machine's core count the
    default pool size. `--sidecars {n}` and `MOKLY_SIDECARS` override it.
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
    with `@mokly/mokly` 0.21.0 on the 8 vCPU E2B template `mokly-build-v9`,
    two runs each. Its 8 vCPU are 4 cores with 2 threads each. With the
    default count, the pool started 5 sidecars under memory admission. The
    first render pass then ended at 214 and 216 s. With `MOKLY_SIDECARS=4`,
    it ended at 180 and 200 s. An explicit count also turns off memory
    admission, at `crates/mokly-cli/src/render_runtime.rs:117-120`.
  - Since #639 merged on 2026-12-01, assembly in `mokly build` renders the
    views that the head capture lacks on every sidecar. So the sidecar count
    now also sets the speed of that step. A lower default can then slow large
    builds.
- **Problem:** Machines with many cores and enough free memory still start
  one sidecar per core under load. Memory admission stops growth only when
  the memory estimate runs short. On the example catalogue of 2026-10-27,
  the extra sidecars added memory and no speed.
- **Impact if no action:** A 12-core laptop with enough free memory can still
  start 12 sidecars, about 2.6 GiB of idle bundle copies.
- **Root question:** How many sidecars should a command start by default, so
  that renders stay fast and memory stays low?
- **Options:**
  - **A.** Change nothing, and document `--sidecars` in the guides. Effort:
    Small.
  - **B.** Cap the default, for example at 4. Choose the cap from a new
    benchmark of `examples/basic` and the large React fixture. Users can
    still raise it with `--sidecars`. Effort: Small (estimate).
  - **C.** Start one sidecar, and add more only while requests wait, up to
    the core count. Stop idle sidecars. The on-demand start and the memory
    admission of the Background already give the first part. Only the stop
    of idle sidecars is new. This changes the pool and needs new tests.
    Effort: Large (estimate).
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
    split scope, because that pass split left the default pool size to this
    item.
  - [head-capture-overflow-renders-twice.md](./head-capture-overflow-renders-twice.md):
    same cause, because assembly renders the views that the head capture drops
    on every sidecar, so the pool size sets their cost.
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md):
    same measurement, because it times the Conductive build at `3371d05f2`, as
    the runs of 2026-11-30 above do.
- **Recommendation:** B. It removes most of the idle memory with a small
  change, and C can follow when large catalogues need it.
- **Action:** ask the user, because option B changes the default pool size
  that `docs/protocol/mokly-sidecar.md` states.
