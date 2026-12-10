# A sidecar stays alive after its shutdown reply

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  Storybook support plan, while it built the `next/font` server form of
  answer E of track H decision 1 in commit `aa2307144`. No remote branch
  holds that commit. Pull request #626 holds it.
- **Location:**
  - `packages/mokly/src/sidecar.ts:73`, where the request loop stops after
    the `shutdown` reply, and `:89-100`, which destroys the input, disposes
    the session, and closes the input. The file calls no `process.exit()`.
  - `packages/mokly/src/sidecar/session.ts:276-281`, the `shutdown` request
    in the `case "shutdown"` of `Session.dispatch`, which disposes the Vite
    servers, the kept esbuild context, and the PostCSS workers.
  - `tests/sidecar_vite_storybook_fonts.test.ts:91-96`, `stopSidecar`, which
    sends `shutdown`, checks the `null` reply, and then sends `SIGKILL`.
    Lines 178 and 191 call it.
  - `crates/mokly-sidecar/src/pool_shutdown.rs:75-86`, the graceful stop of
    the pool, `crates/mokly-sidecar/src/pool_recycle.rs:33`, `recycle`,
    which sends `shutdown` through `drain_worker` at line 75, and
    `crates/mokly-sidecar/src/process_control.rs:68-80`, `finish`, which
    kills a survivor at the deadline with no message.
  - `docs/protocol/mokly-sidecar.md:34`, the lifecycle rule of `shutdown`.
  - Storybook 10.6.2: `importModule` at
    `node_modules/storybook/dist/_node-chunks/chunk-6KVIAW36.js:732-736`,
    which registers Storybook's TypeScript loader, and
    `node_modules/storybook/dist/bin/loader.js:29`, where the loader imports
    `transform` from esbuild.
  - esbuild 0.28.2: `node_modules/esbuild/lib/main.js:2272-2317`, the start
    of the esbuild service and its reference count.
- **Reason:** The pool already kills such a sidecar two seconds after
  `shutdown`, so no command fails while the item waits.

- **Source:** Implementation: track H, the answers of 2026-11-30.
- **Category:** Product bug.
- **Terms:**
  - **Sidecar:** the Node process `packages/mokly/dist/sidecar.js` that
    bundles, evaluates, and renders the JavaScript entries for the Rust core.
  - **Pool:** the Rust owner of the sidecar processes in
    `crates/mokly-sidecar`, which starts, recycles, and stops them.
  - **esbuild service:** the Go process that the esbuild JavaScript API
    starts on its first call, which sends `ping` frames to its host while it
    runs.
  - **Storybook's merged Vite setup:** the Vite setup that Mokly loads for a
    Storybook folder under the Vite adapter, with the presets of the
    folder's framework.
  - **Vite adapter:** the compile path of `compiler: "vite"`, which compiles
    with the project's own Vite setup.
  - **esbuild path:** the compile path of Mokly's own compiler, the default
    `compiler: "mokly"` of the configuration.
  - **`endService`:** the optional request-only boolean of a `bundle`
    request, under the section "Idle Service End" of
    `docs/protocol/mokly-sidecar-kept-context.md`. After a request with it on
    the esbuild path, a sidecar that keeps no esbuild build context ends its
    esbuild service.
  - **Storybook's TypeScript loader:** the Node module hook that Storybook
    registers with `module.register()` to import TypeScript presets, which
    Node runs on its own thread.
- **Background:**
  - The pool sends a `shutdown` request on two paths: when it stops at the
    end of a command or of Serve, and when it recycles a process.
  - The pool then waits for the exit until a shared deadline of 2,000 ms. At
    the deadline, `finish` kills the process tree and reports nothing.
  - `docs/protocol/mokly-sidecar.md:34` allows this: "`shutdown` drains
    in-flight work; the binary kills survivors after two seconds."
  - A replacement after a failure and a root switch send no `shutdown`. They
    kill the process at once, at
    `crates/mokly-sidecar/src/pool_recycle.rs:104-115`, `Pool::replace`,
    `crates/mokly-sidecar/src/pool_releases.rs:136-142`, and
    `crates/mokly-sidecar/src/pool_return.rs:130-140`.
  - On `shutdown`, the sidecar disposes its resources and replies `null`. It
    then leaves its request loop, disposes the session again, and closes its
    input. Node ends the process only when no referenced handle is left.
  - esbuild 0.28.2 unreferences its service process while no request and no
    build context is open, and its pipes stay unreferenced. So a live
    service keeps Node alive only through an open context or a pending
    request.
  - Storybook 10.6.2 registers its TypeScript loader on its first preset
    import, and the loader calls esbuild's `transform`. Since commit
    `aed444f46` of 2026-11-28, on track H, the sidecar loads the presets of
    each Storybook folder in its main thread under the Vite adapter. No
    remote branch holds that commit. Pull request #618 holds it.
  - The shutdown path of the sidecar dates from commit `d935e6a66` of
    2026-10-25, which is on `origin/main`. Storybook's merged Vite setup
    reached `origin/main` with #664, commit `e7631becf`, on 2026-12-03.
  - Commit `aa2307144` adds no esbuild call. Its server form of a font module
    parses the module with `@babel/parser`.
  - Its font test is the first test that waits for a sidecar with a Vite
    generation to exit after `shutdown`. Before it, only the test "missing
    hello fails closed" in `tests/sidecar_failures.test.ts` waits for an
    exit after a `shutdown` call. That sidecar loads no generation and exits
    with the code 1.
  - The other tests leave the process to the `SIGKILL` of `startSidecar` at
    `tests/helpers/sidecar.ts:32-34`.
  - So the problem predates commit `aa2307144`, and no earlier test could
    show it. A run on `origin/main` with a Vite setup and no Storybook folder
    would show whether it also predates track H.
- **Problem:**
  - On Node 24, a sidecar that rendered the `next/font` fixture under
    Storybook's merged Vite setup of `@storybook/nextjs-vite` replied `null`
    to `shutdown` and did not exit. The log of that run does not record the
    patch release of Node.
  - The first version of the font test expected the exit `[0, null]`. It got
    `[null, 'SIGTERM']` after about 80 seconds.
  - A system call trace of the idle process showed two event loops that kept
    answering the `ping` frames of two esbuild services. The trace does not
    show which handle keeps the process alive.
  - No run checked Node 22 before the test got its `SIGKILL`. With it, the
    test passed 10 of 10 runs on Node 24.22.1 and on Node 22.15.0.
  - The run is normal use of the adapter: a `@storybook/nextjs-vite` folder
    with `next/font` fonts, on Node 24, the release line that the `.nvmrc`
    of the repository pins. So the likelihood is Common.
- **Impact if no action:** Each stop of such a sidecar waits the full two
  seconds: at the end of each command and of Serve, and at each recycle,
  which blocks its slot. A test or a tool that waits for the exit hangs, so
  the font test does not check a clean exit.
- **Root question:** How does a sidecar process end after it acknowledges
  `shutdown`, whatever handles its libraries leave open?
- **Options:**
  - **A.** Change nothing. The pool keeps killing such a sidecar at the
    two-second deadline, and the font test keeps its `SIGKILL`. Cost: each
    stop of such a sidecar waits two seconds. Effort: Small.
  - **B.** When its request loop ends, after a `shutdown` reply or at the end
    of its input, the sidecar ends its own process with `process.exit()` and
    its exit code:
    - It does this after the session dispose and the input close, when its
      two output streams have drained. The frame writer is the saved
      `process.stdout.write` at `packages/mokly/src/sidecar.ts:24`, and line
      28 sends every other stdout write to stderr.
    - The drain step is necessary, because a pipe write can be asynchronous,
      as on macOS.
    - No handle that a library leaves open can then keep the process alive.
    - The font test waits for the exit `[0, null]` again, as the regression
      test.
    - Cost: cleanup that a library starts after the dispose does not finish.
      The sidecar writes no files, so such cleanup has no output to keep.
    - Effort: Small.
  - **C.** Find the handle that keeps the process alive, and close it at
    `shutdown`:
    - A run on Node 24 and on Node 22 with `process.getActiveResourcesInfo()`
      or a trace names the holder.
    - An open esbuild context or service in a thread of the sidecar ends with
      its `dispose()` or with esbuild's `stop()`.
    - A holder on Node's hook thread, such as Storybook's TypeScript loader,
      is out of the sidecar's reach, so it needs a change in Storybook.
    - The font test then waits for the exit `[0, null]` again.
    - Cost: the cause is not known, and a later release of a library can add
      a new holder.
    - Effort: Medium.
- **Left out:**
  - A shorter deadline in the pool: it also cuts short a sidecar whose
    dispose still runs, such as a PostCSS child stop, and it changes the
    two-second rule of `docs/protocol/mokly-sidecar.md:34`.
  - A message when the pool kills a survivor: it shows the case but ends no
    process sooner, and B removes the case.
  - The load of Storybook's presets in a worker thread that ends after the
    load, as the `main.*` read does: the plugins of the merged setup must run
    in the thread where Vite runs, so this fails the goal.
- **Wider fix:** B. One exit at the end of the request loop ends the process
  whatever a library leaves open, also a holder that a later release adds.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/vite-server-close-failures.md`: the same code, the
    `shutdown` request of `packages/mokly/src/sidecar/session.ts`. A
    rejected Vite server close there skips the later disposes, which can
    leave a handle open. In the run of this item the reply was `null`, so
    every dispose finished. B ends the process in both cases, and the fixes
    do not conflict.
  - `plans/follow-ups/esbuild-memory-after-bundle.md`: the same esbuild
    service. Since 2026-12-09, after a `bundle` request with `endService` on
    the esbuild path, a sidecar that keeps no esbuild build context ends its
    service, and the core sets `endService` only in `build` and `publish`.
    That item weighs the same end after the bundles of a Serve base process.
    Option C here can call `stop()` at `shutdown` for a service of the
    sidecar thread.
  - `plans/follow-ups/one-shot-esbuild-services-outside-compile.md`: the same
    services of the Vite adapter and of Storybook's TypeScript loader, which
    the rule of 2026-12-09 leaves running in `build` and `publish`. Its option
    B proposes to end the service of the Vite adapter after its last call,
    while the command runs. Option C here can end that service at
    `shutdown`. Neither option can end the service of the TypeScript loader
    on Node's hook thread. The fixes do not conflict.
  - `plans/follow-ups/forced-kill-reap-wait.md` and
    `plans/follow-ups/root-switch-reap-wait.md`: the same kill path of the
    pool. While a sidecar stays alive after its reply, each graceful stop and
    each recycle of it reaches the forced kill in `finish`, which those items
    change. B makes that path rare again.
  - `plans/follow-ups/serve-pause-warm-head.md`: a weak link, the same
    request loop at `packages/mokly/src/sidecar.ts:58-69`. Its option B
    cancels a busy worker with a kill through `cancel_busy`, not with
    `shutdown`, so the exit of option B here does not change that path.
  - `plans/follow-ups/storybook-main-exit-loses-inputs.md`: a weak link,
    Storybook's TypeScript loader, which the `main.*` worker keeps local to
    one read. That item changes what the worker returns when it exits. The
    two fixes share no code.
  - `plans/follow-ups/idle-release-loses-stop-control.md`: the same drain. The
    idle release of a build with Changes waits up to two seconds for each idle
    sidecar in turn, so a sidecar that stays alive after its reply delays the
    remaining writes of the build. B makes that wait rare again.
  - `plans/follow-ups/flaky-windows-strict-build-hang.md`: a weaker link, a possible same cause. A Windows test of three builds timed out at 300 s with an unknown source. Each of its builds drains its sidecar at the idle release and at the stop, so a sidecar that stays alive after its reply reaches the kill and the wait after it.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the same file at other lines. Its option A moves the test-only items of `crates/mokly-sidecar/src/pool_releases.rs` out of the product code. Neither item waits for the other.
- **Recommendation:** B. One exit ends the process whatever a library leaves
  open, at Small effort, and the two-second kill stays as the backstop.
- **Action:** fix after merge, apply B, because the pool already kills such a
  sidecar after two seconds, so no command fails, and the fix serves every
  sidecar, not the purpose of this branch.
