# Serve keeps idle esbuild memory after bundles

- **Severity:** Medium. **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from decision 7 of the closed "Hash-Based Content
  Caching" workspace, 2026-10-27, which the user did not answer. Measured
  again on 2026-11-22, on `main` at `1a2534d03`, by the kept-context change
  on branch `calummoore/mokly-edit-esbuild-context-3amj`. Narrowed to Serve
  on 2026-12-09 by the branch
  `calummoore/build-esbuild-memory-after-config-parts-nfgj`, which ends the
  idle service of `build` and `publish`.
- **Location:**
  - `packages/mokly/src/sidecar/session.ts:162`, the call
    `this.kept.endIdleService()`, where a `bundle` request with `endService`
    and without `vite` ends the idle service.
  - `packages/mokly/src/sidecar/kept-context.ts:134`, `endIdleService`,
    which stops the service when the process keeps no build context.
  - `crates/mokly-cli/src/render_runtime.rs:74`, `Services::with_profile`,
    which sets the mark of the one-shot profile at line 146.
  - `crates/mokly-render/src/runtime_base.rs:46`, `Runtime::for_base`, which
    keeps the mark in each base runtime at line 64.
  - The section "Idle Service End" of
    `docs/protocol/mokly-sidecar-kept-context.md`: the rule "Serve sets it on
    no request" at line 61, and the decision "Serve keeps the esbuild service
    of each process" at lines 88 to 94.
  - `docs/protocol/mokly-sidecar-memory.md:9-10`, the memory limit and its
    exclusion of native helpers.
- **Reason:** The recommended option changes a rule and a decision of the
  protocol page, which both keep each Serve service, and it needs its own
  Serve measurement of the startup peaks.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Cal:** the maintainer of Mokly, `calummoore` on GitHub, who decides
    the performance work and its open decisions.
  - **Performance orchestrator:** the agent session that runs the official
    performance checks and the merges of the performance work for Cal.
  - **esbuild path:** the compile path of Mokly's own compiler, the default
    `compiler: "mokly"` of the configuration.
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **esbuild service:** the Go process that the esbuild JavaScript API
    starts on the first call of a process. It runs until esbuild's `stop()`
    or until the Node process exits. The next call after `stop()` starts a
    new service.
  - **Kept context:** the esbuild build context that each sidecar process
    keeps for its guarded edit compiles, under
    `docs/protocol/mokly-sidecar-kept-context.md`. It lives in the esbuild
    service of its process, so the end of the service ends it.
  - **`endService`:** the optional request-only boolean of a `bundle`
    request, under the section "Idle Service End" of
    `docs/protocol/mokly-sidecar-kept-context.md`. After a request with it
    on the esbuild path, a process that keeps no kept context ends its
    esbuild service.
  - **Base process:** a sidecar process in the base root, which renders the
    base commit of Changes. It never compiles a head edit, and the return
    pass replaces it after each Changes publication.
  - **Return pass:** the pass that Serve starts after it publishes a Changes
    result. It replaces each idle base process with a new process in the
    head root, under the section "Background Return" of
    `docs/protocol/mokly-sidecar-root-scheduling.md`.
  - **Startup head process:** the sidecar process that compiles the head
    bundle when Serve starts.
  - **Edit process:** the sidecar process that compiles the bundle of a
    Serve edit. The head bundle rank sends each edit to the idle process
    that compiled last, so one process usually compiles every edit.
  - **Cold and warm sessions:** a cold session is a Serve start without the
    render store and caches of an earlier session, so it compiles and
    renders the head and the base. A warm session is a Serve restart that
    serves its head documents from the render store of an earlier session,
    so it starts with no compile.
- **Background:**
  - Since 2026-12-09, the core sets `endService` on each `bundle` request of
    `build` and `publish`, head and base. `Services::with_profile` marks the
    runtime of the one-shot profile, and `Runtime::for_base` keeps the mark
    in each base runtime. Serve sets it on no request, head or base. So in
    Serve, each esbuild service still lives as long as its sidecar.
  - The section "Idle Service End" of
    `docs/protocol/mokly-sidecar-kept-context.md` holds this rule. Its line
    61 says "Serve sets it on no request". Its decision at line 88 says
    "Serve keeps the esbuild service of each process". That decision rejects
    options B and D below, with the costs that this item measured on
    2026-11-22.
  - The performance orchestrator chose this rule for Cal on 2026-12-09, in
    these words: "end the service only in commands without Serve edits".
  - `docs/protocol/mokly-sidecar-memory.md:9-10` sets a 1 GiB limit across
    one sidecar and its Node descendants. Native helpers such as esbuild are
    left out when the root executable is known. So the recycle check then
    does not see esbuild. When the root identity is unknown, the check
    counts all descendants.
  - On 2026-10-27, a development build on `examples/basic` measured one
    bundle at about 6 s. esbuild peaked at 0.85 to 1.05 GiB.
  - On 2026-11-22, with a release core on 4 vCPU, the services at the
    whole-tree peak of Serve sessions (cgroup `anon` plus `swap`) were:

    | Session on `main`                | Peak      | When          | esbuild at the peak                        |
    | -------------------------------- | --------- | ------------- | ------------------------------------------ |
    | mokly-cloud, cold, 10 edits      | 3,179 MiB | after edit 10 | the edit process, 358 MiB (11.3%)          |
    | mokly-cloud, cold, no edits      | 2,731 MiB | startup       | head 332 and base 324 MiB, both idle (24%) |
    | mokly-cloud, warm, 3 edits       | 2,525 MiB | during edits  | the edit process, 387 MiB (15.3%)          |
    | mokly-cloud, warm, no edits      | 1,462 MiB | startup       | none, no compile                           |
    | examples/basic, cold, 2 sidecars | 1,928 MiB | startup       | head 212 and base 273 MiB (25%)            |
    | examples/basic, cold, 4 sidecars | 2,334 MiB | after edits   | the edit process, 231 MiB (9.9%)           |

  - A process's startup service ends with its process: on cold mokly-cloud,
    base work replaced the startup head process at 17.4 s, and the return
    pass replaced the base process at 19.2 s, before the first Changes.
  - A `stop()` after every bundle, in 4 pairs of cold 10-edit mokly-cloud
    sessions: peak 2,959 against 3,180 MiB (−220 MiB, −6.9%; every pair
    lower). A new service starts in a few milliseconds, but its first compile
    takes 91 to 134 ms longer (a cold Go heap and empty esbuild caches). Each
    cold edit took 60 ms longer on the mean, and the mean of 3 warm edits
    28 ms longer.
  - A `stop()` only in a process without a kept context lowered the startup
    peak of cold mokly-cloud without edits from 2,716 to 2,132 MiB. On
    examples/basic with 2 sidecars the first edit runs on the startup head
    process, which then pays the cold service.
  - On 2026-12-09, after its compile, an idle service kept its build peak of
    270 to 365 MiB for about 2 minutes, until Go's forced collection. Then it
    kept 40 to 210 MiB, although Go traces showed 3 MB live.
  - On 2026-12-09, on E2B `main` `d18f307dc`, the two idle services of the
    head and the base sidecar held 307 to 370 MiB at the lowest free memory
    of a `build` of Conductive #709. Conductive #709 is pull request #709 of
    `Firna-AI/conductive`, a large catalogue that the team uses to measure
    build time.
- **Problem:** In Serve, each sidecar that bundles keeps its esbuild service
  and its memory until the sidecar exits. At startup peaks, the idle services
  of the startup head process and of the base process hold about a quarter
  of the peak, and no edit needs the base one.
- **Impact if no action:** Serve startup peaks keep about 300 MiB for each
  idle base service: 324 of 2,731 MiB on cold mokly-cloud without edits, 273
  of 1,928 MiB on examples/basic with 2 sidecars.
- **Root question:** How does a Serve sidecar give back the bundler's memory
  that no later compile of its process needs?
- **Options:**
  - **A.** Change nothing. Serve keeps every esbuild service until its
    sidecar exits. Effort: Small.
  - **B.** Call esbuild's `stop()` after each bundle request in every
    process. Measured: −6.9% at the cold 10-edit peak, but +60 ms on each
    cold edit, and it would end the kept context of the edit process.
    Rejected on 2026-12-09 by the decision in force of the protocol page.
    Effort: Small.
  - **C.** Count native helpers in the sidecar memory check, so that a large
    esbuild service triggers a recycle. This changes the sampling rule of
    the memory page, and a recycle costs more than a service start. Effort:
    Medium (estimate).
  - **D.** Call `stop()` after each bundle in a process that holds no kept
    context. Measured: lower startup peaks, no change at the cold 10-edit
    peak, and a cold service for a first edit on the startup head process,
    91 to 134 ms. Rejected on 2026-12-09 by the decision in force of the
    protocol page. Effort: Small.
  - **E.** End the service after the bundles of a Serve base process only.
    - It frees the base service at the startup peak, and no edit pays for
      it, because a base process never compiles a head edit.
    - The sidecar already ends its service after a request with
      `endService`, so E changes only the core's choice: `Runtime::for_base`
      also marks the base runtime of a Serve head.
    - It changes the sentence "Serve sets it on no request" of the section
      "Idle Service End". It also reverses the decision "Serve keeps the
      esbuild service of each process" of the same section, for the base
      processes of Serve. Unmeasured as such.
    - It needs its own Serve measurement of the startup peaks, against
      `main`, with the method of 2026-11-22 in the Background:
      - The `mokly-ai/mokly-cloud` repository,
        `github.com/mokly-ai/mokly-cloud`, at commit `194fdb78`, cloned
        outside the Mokly checkout, with
        `npm ci` in `ts/`. A release core and the dist of each arm replace
        the installed `@mokly` packages. The runs use `mokly.config.json`,
        `--base HEAD`, `--debug-timings`, and the default pool of 4
        sidecars.
      - `examples/basic` with 2 sidecars.
      - Cold sessions without edits, and cold sessions of 10 edits, on 4
        vCPU with a release core. The peak is the whole-tree peak of cgroup
        `anon` plus `swap`.
      - Sessions in ABBA order on one fixture: the order A, B, B, A, with
        the arm installed again before each session. Runs in the order A
        then B on two fixtures showed B about 200 ms faster, so compare
        arms only in ABBA order.
      - A check that the first edit and three warm edits start no new
        esbuild service. The performance orchestrator asked the change of
        2026-12-09 for the same check.
    - Effort: Medium (estimate).
- **Left out:** Go runtime memory settings for esbuild. A 96 MiB
  `GOMEMLIMIT` cost each edit about 2.4 s, and `GOGC=50` for the kept
  context cost its first build 120 ms and removed its gain.
- **Wider fix:** None. B, D, and E differ only in which processes stop.
- **Previous examples:** The change of 2026-12-09 on the branch
  `calummoore/build-esbuild-memory-after-config-parts-nfgj` ended the idle
  service of `build` and `publish`.
- **Related:**
  - [eager-base-postcss-edit-peak-variance.md](./eager-base-postcss-edit-peak-variance.md): higher edit peaks at the same sampled process set. Both arms retain two esbuild services there, but the cause of the RSS difference is unknown.
  - [default-sidecar-count.md](./default-sidecar-count.md): the other large
    part of sidecar memory.
  - [serve-edit-bundle-split.md](./serve-edit-bundle-split.md): the record
    of the kept context. D keeps the service of a process with a kept
    context, and B would end the kept context. That record also gives the
    fixture and the method of the Serve measurements that E needs.
  - The
    [compiled recipe cache item at its last commit](https://github.com/mokly-ai/mokly/blob/c7e7d9b88efc84152eb33539ed8ed7ca2ad2bb93/plans/follow-ups/compiled-recipe-cache.md)
    records an esbuild peak of 2.91 GB in a Mokly Cloud sample. It closed
    on 2026-11-01, when the sidecar pool started to keep the last released
    compiled recipe of each set of bundle settings.
  - [cold-start-base-overlap-memory.md](./cold-start-base-overlap-memory.md):
    its option D can test whether returning bundler memory removes added
    demand of early base work.
  - [sidecar-shutdown-keeps-esbuild.md](./sidecar-shutdown-keeps-esbuild.md):
    the same esbuild service. A sidecar with Storybook's merged Vite setup
    kept two esbuild services answering pings after its `shutdown` reply, and
    did not exit. Its option C can call `stop()` at `shutdown`.
  - [one-shot-esbuild-services-outside-compile.md](./one-shot-esbuild-services-outside-compile.md):
    the same kind of idle service, in `build` and `publish`. That item holds
    the services that the rule of 2026-12-09 leaves running: those of the
    Vite adapter, of Storybook's TypeScript loader, and of the PostCSS
    children. Nobody has checked whether the service of the Storybook
    `main.*` loader ends with its worker. The two items share no code change.
  - [view-pass-end-peak-memory.md](./view-pass-end-peak-memory.md): the same
    services in `build` and `publish`, which the change of 2026-12-09 ended
    on the esbuild path. That item holds the rest of the memory at the end
    of the view pass.
  - [sidecar-idle-child-retention.md](./sidecar-idle-child-retention.md):
    the same esbuild memory in Serve. That task decides whether to release
    idle PostCSS or esbuild children, and E here ends the idle service of a
    Serve base process. A release policy of that task can cover E. Neither
    item waits for the other.
- **Recommendation:** E. It frees the largest idle service at the Serve
  startup peaks and costs no edit. B and D cost edit time or end the kept
  context, and the protocol page rejects them.
- **Action:** decide after merge, because E changes two requirements of the
  protocol page that the performance orchestrator chose for Cal on
  2026-12-09: Serve sets `endService` on no request, and Serve keeps the
  esbuild service of each process.
