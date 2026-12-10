# One-shot commands keep other idle esbuild services

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from the branch
  `calummoore/build-esbuild-memory-after-config-parts-nfgj`, which ends the
  idle esbuild service of the esbuild path in `build` and `publish`, and
  leaves the services of this item running.
- **Location:**
  - The section "Idle Service End" of
    `docs/protocol/mokly-sidecar-kept-context.md`, which states the rule and
    its scope at lines 63 to 69, and its Vite decision at lines 84 to 86.
  - The Vite adapter in the sidecar thread:
    `packages/mokly/src/sidecar/vite-config-bundle.ts:64`, the esbuild
    `build` of the Vite configuration,
    `packages/mokly/src/sidecar/vite-config-source.ts:23`, an esbuild
    `transform` of a configuration source,
    `packages/mokly/src/sidecar/vite-peers.ts:15-80`, `withVitePeers`, which
    runs the peer lookup in one esbuild `build`, and `:82-90`, `loadVite` with
    its comment, which imports the consumer's Vite. `vite-compiler.ts:77`
    and `:140` pass the compile function of the session to `withVitePeers`,
    and `vite-toolchain.ts:27`, in `currentViteToolchain`, passes esbuild's
    `build`.
  - Storybook presets under the Vite adapter:
    `packages/mokly/src/sidecar/storybook-vite.ts:98`, which calls
    Storybook's `importModule`, and
    `packages/mokly/src/sidecar/storybook-vite-presets.ts:54` and `:81`,
    which call `loadAllPresets` in the sidecar thread.
  - The PostCSS children: `packages/mokly/src/sidecar/postcss.ts:34`,
    `PostcssWorkers`, which forks one child for each PostCSS module of a
    context at line 133 and sends the start message at line 164.
    `packages/mokly/src/sidecar/postcss-worker.ts` is the child. It reads
    the start message at line 76.
    `packages/mokly/src/sidecar/postcss-module.ts:29-34`,
    `importPostcssModule`, calls esbuild's `build`.
    `packages/mokly/src/sidecar/postcss-resolution.ts:34-39`,
    `resolvePlugin`, calls `build`, and `:102-113`, `requireLocal`, calls
    `transformSync`.
  - The Storybook `main.*` loader:
    `packages/mokly/src/sidecar/load-storybook-main.ts:94-119`, `runMain`,
    which starts one worker thread for each read and terminates it after the
    read. `packages/mokly/src/sidecar/storybook-main-worker.ts:95-111` calls
    Storybook's `serverRequire` in that worker.
  - The section "Used Contexts" of `docs/protocol/mokly-sidecar-postcss.md`,
    which sets the lifetime of a PostCSS context.
- **Reason:** The recommended option changes two requirements in force on
  the kept-context page, and each end needs its own output proof and memory
  run.

- **Terms:**
  - **Cal:** the maintainer of Mokly, `calummoore` on GitHub, who decides
    the performance work and its open decisions.
  - **Performance orchestrator:** the agent session that runs the official
    performance checks and the merges of the performance work for Cal.
  - **esbuild path:** the compile path of Mokly's own compiler, the default
    `compiler: "mokly"` of the configuration.
  - **Vite adapter:** the compile path of `compiler: "vite"`, which compiles
    with the project's own Vite setup.
  - **esbuild service:** the Go process that the esbuild JavaScript API
    starts at the first esbuild call of a module instance. It runs until
    esbuild's `stop()` or until the process exits. The next call after
    `stop()` starts a new service.
  - **`endService`:** the optional request-only boolean of a `bundle`
    request, under the section "Idle Service End" of
    `docs/protocol/mokly-sidecar-kept-context.md`. The core sets it on each
    `bundle` request of `build` and `publish`, and Serve sets it on no
    request.
  - **PostCSS context:** a set of PostCSS child processes with isolated
    plugin state, which the core names in each `processCss` request, under
    `docs/protocol/mokly-sidecar-postcss.md`.
  - **Used context:** a PostCSS context that a `processCss` request used.
  - **PostCSS child:** a child Node process of a sidecar that runs one
    PostCSS module of one PostCSS context.
  - **Storybook's TypeScript loader:** the Node module hook that Storybook
    10.6.2 registers with `module.register()` in its `importModule`, to
    import TypeScript files. The loader imports `transform` from esbuild, at
    `node_modules/storybook/dist/bin/loader.js:29`.
- **Background:**
  - Since 2026-12-09, after a `bundle` request with `endService` on the
    esbuild path, a sidecar that keeps no esbuild build context ends its
    esbuild service. On that day the performance orchestrator, for Cal,
    chose "end the service only in commands without Serve edits". The
    sidecar ends the service only when the request says so and the process
    keeps no build context. The core says so for the bundles of one-shot
    commands, and Serve for none.
  - The rule ends only the service of the esbuild module instance of the
    sidecar thread. The kept-context page states two limits of the rule as
    requirements. "A request on the Vite adapter path ends no service." "The
    rule ends no service that a child process or a worker thread of the
    sidecar starts." A worker thread and a child process load their own
    esbuild module, so the sidecar's end does not reach their services.
  - The decision for the Vite limit, on the same page, says: "Rejected: the
    same end on that path, because Vite can share the esbuild service of the
    sidecar, and no measurement shows the memory of that service yet."
  - Measured on 2026-12-09 on the esbuild path: after its compile, an idle
    service kept its build peak of 270 to 365 MiB for about 2 minutes. Then
    it kept 40 to 210 MiB, although Go traces showed 3 MB live. Nobody has
    measured the services of this item.
  - The Vite adapter calls the sidecar's own esbuild module for the
    configuration bundle, the configuration source transform, and the peer
    lookup. That is the same module instance as the esbuild path, so its
    service lives until the sidecar exits. The Vite servers of the adapter
    outlive the request for later `transformViteCss` requests.
  - `withVitePeers` runs the whole Vite compile inside the `onLoad` hook of
    its one esbuild build. So the service is busy during each Vite compile.
  - Vite 8.3.8 declares esbuild an optional peer, `^0.27.0 || ^0.28.0`, and
    imports it for its esbuild transform plugin and its esbuild CSS minify.
    When that import resolves to the same package file as Mokly's esbuild
    0.28.2, Vite and the adapter share one module instance and one service.
    Then an end of the service also ends the service of Vite's calls.
  - Under the Vite adapter, the sidecar loads the presets of each Storybook
    folder in its own thread. That registers Storybook's TypeScript loader,
    which Node runs on its own hook thread. The loader loads its own esbuild
    module there, out of reach of the sidecar's esbuild module. No code of
    Mokly runs on that thread.
  - A PostCSS child calls esbuild's `build` when it loads its PostCSS
    module, and when a plugin imports or requires a module of the
    repository. It calls `transformSync` when a plugin requires a local
    CommonJS module. esbuild 0.28.2 runs each sync call in a service of its
    own worker thread, at `node_modules/esbuild/lib/main.js:2194-2197`, and
    its `stop()` at `:2250-2253` ends both services. So a child can keep two
    services until it exits.
  - The section "Used Contexts" of `docs/protocol/mokly-sidecar-postcss.md`
    sets when a used context ends. In Serve, each head graph preparation
    uses its own context. That context ends when its graph preparation
    succeeds, if the graph kept every stylesheet bundle that it compiled or
    reused under the 64 MiB stylesheet cache bound. Every other used
    context, also in `build` and `publish`, keeps the lifetime of its graph.
    So its children and their services can live through the whole view pass.
  - The Storybook `main.*` loader runs in a new worker thread for each read,
    and `runMain` terminates the worker after the read. In that worker,
    Storybook's `serverRequire` registers Storybook's TypeScript loader.
    Nobody has checked whether the service of that loader ends with the
    worker.
- **Problem:** In `build` and `publish`, the esbuild services of the Vite
  adapter, of Storybook's TypeScript loader under the Vite adapter, of the
  PostCSS children, and possibly of the Storybook `main.*` loader stay alive
  after their last call. A read of the code shows that each starts a service
  that no rule ends. Nobody measured their memory.
- **Impact if no action:** A one-shot build of a catalogue with the Vite
  adapter or with PostCSS can keep idle esbuild memory at its lowest free
  memory. On the esbuild path one such service kept 40 to 365 MiB.
- **Root question:** How do `build` and `publish` give back the memory of
  the esbuild services that no later call of the command needs, outside the
  esbuild compile path?
- **Options:**
  - **A.** Change nothing. Each service lives until its owner ends: the
    Vite adapter's with its sidecar, a PostCSS child's with its context, and
    the Storybook loaders' with their worker or their sidecar. Effort: Small.
  - **B.** Measure each owner, then end each service that holds memory, with
    its own proof:
    - Catalogues: `examples/basic`, which configures PostCSS through
      `postcss.config.mjs`. The Vite fixture under `tests/fixtures/vite/`,
      with its own `mokly.config.json`, `package.json`, and
      `vite.config.ts`. A Storybook folder under the Vite adapter, such as
      the folder that `tests/fixtures/storybook_vite.ts` writes for the
      tests.
    - First sample the resident size of each esbuild service at the lowest
      free memory of a one-shot build of each catalogue. Use a sandbox of
      the E2B build template `mokly-build-v11`, with 4 vCPU and 8 GiB.
    - No harness for these runs is in the repository. A script starts the
      sandbox with the `e2b` SDK and the E2B API key, which
      `docs/ops/secrets.md:24` names `e2b-api-key`.
      `docs/ops/build-template.md:106-121` shows the SDK version and how a
      script reads that key.
    - Each second, the script samples `MemAvailable` of `/proc/meminfo` and
      the resident size of the core, of each sidecar, of each PostCSS child,
      and of each esbuild process with its parent process.
    - Vite adapter: end the sidecar's service after a Vite request with
      `endService`. First prove that Vite resolves its own esbuild module,
      or that the Vite servers kept for `transformViteCss` need no service
      between requests. This changes the requirement "A request on the Vite
      adapter path ends no service" and its decision.
    - PostCSS child: end the services of the child after its module load
      in a one-shot command. A later import of a plugin then starts a new
      service. The child needs to know the command, for example from its
      start message. This changes the requirement "The rule ends no service
      that a child process or a worker thread of the sidecar starts".
    - Storybook `main.*` loader: check whether its service ends with the
      worker. When it does not, find a holder that the sidecar can end.
    - Storybook's TypeScript loader under the Vite adapter: sample its
      service with the others. Mokly cannot end it, because it runs on
      Node's hook thread. When it holds memory, record the measurement for a
      change in Storybook.
    - Each end gives byte-identical output against `main` on the three
      catalogues.
    - Effort: Medium.
  - **C.** End the owners sooner in place of their services. In `build` and
    `publish`, end each used PostCSS context with its graph preparation, as
    Serve does for a head context when the graph keeps its bundles. This
    also frees the Node memory of each child. It changes the rule of the
    section "Used Contexts" that every used context outside a Serve head
    keeps the lifetime of its graph. It does not cover the Vite adapter.
    Effort: Medium.
- **Left out:**
  - One end in the sidecar thread for every service: each worker thread,
    child process, and hook thread loads its own esbuild module, so the
    sidecar's end cannot reach them.
  - An end of the service of Storybook's TypeScript loader on Node's hook
    thread by Mokly: no code of Mokly runs on that thread, so only a change
    in Storybook can end it.
  - A count of esbuild calls in flight in the sidecar: the worker threads,
    the child processes, and the hook thread load their own module, so the
    count would see only some callers. The Vite adapter uses the module of
    the sidecar thread, as the Background says, but no Vite work continues
    after its request.
  - Go collector settings for esbuild: the section "Kept Build Context" of
    `docs/protocol/mokly-sidecar-kept-context.md` rejects a lower collector
    target, because the first build of a process took about 120 ms longer.
- **Wider fix:** None. The owners run in the sidecar thread, on Node's hook
  thread, in worker threads, and in child processes. Each thread and each
  process loads its own esbuild module instance, so no single change ends
  every service.
- **Previous examples:**
  - The change of 2026-12-09 on the branch
    `calummoore/build-esbuild-memory-after-config-parts-nfgj` ended the idle
    service of the esbuild path.
  - `plans/follow-ups/sidecar-shutdown-keeps-esbuild.md`: a sidecar with
    Storybook's merged Vite setup kept two esbuild services answering pings
    after its `shutdown` reply.
- **Related:**
  - `plans/follow-ups/sidecar-shutdown-keeps-esbuild.md`: the same services
    of the Vite adapter and of Storybook's TypeScript loader, at
    `shutdown`. Its option C can end the service of the Vite adapter at
    `shutdown`. It says that a holder on Node's hook thread, such as the
    TypeScript loader, is out of the sidecar's reach. Option B here ends the
    service of the Vite adapter after its last call, while the command still
    runs. The fixes do not conflict.
  - `plans/follow-ups/esbuild-memory-after-bundle.md`: the same kind of idle
    service, in Serve. The two items share no code change.
  - `plans/follow-ups/view-pass-end-peak-memory.md`: the same low point.
    The sidecars of the view pass keep these services through the whole
    pass. Neither item waits for the other.
  - `plans/follow-ups/sidecar-idle-child-retention.md`: the same PostCSS
    children. That task measures what idle children keep and chooses a
    release policy, mainly for Serve. Option C here ends the children of
    one-shot commands sooner, so design the two together.
  - `plans/follow-ups/vite-peer-resolution-context.md`: the same esbuild
    builds of the Vite adapter, in `withVitePeers` and
    `currentViteToolchain`. Its option B removes them, so the Vite adapter
    then calls esbuild only for its configuration. That item also records
    that the whole Vite compile runs inside the esbuild build of
    `withVitePeers`. Neither item waits for the other.
  - `plans/follow-ups/storybook-main-exit-loses-inputs.md`: a weak link,
    the same `runMain` worker and the same TypeScript loader. That item
    changes what the worker returns when it exits. Option B here checks
    whether the service of the loader ends with the worker. The two fixes
    share no code.
- **Recommendation:** B. Nobody has measured these services, and each owner
  has its own risk, such as a shared module instance with Vite.
- **Action:** decide after merge, because option B changes two requirements
  in force on the kept-context page, and no user decision records that
  change.
