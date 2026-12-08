# One close failure skips other Vite servers

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-29, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 107.
  Its finding check changed the recommendation from B to a new option C. It
  also found two callers outside the scope of that review, at
  `vite-setup.ts:96` and `vite-context.ts:166`, which the base branch already
  has. The same day the orchestrator of that branch made the item a decision,
  because C adds a new message, and option D was added.
- **Location:** Lines at commit `3d4b495db`:
  - `packages/mokly/src/sidecar/vite-contexts.ts:78-80`,
    `ViteContexts.dispose`, which closes the folder graphs one by one.
  - `packages/mokly/src/sidecar/vite-context.ts:226-231`,
    `ViteContext.dispose`, which calls `server.close()` at line 230, and
    `:166`, where a changed stylesheet dependency replaces the server inside
    one process.
  - `packages/mokly/src/sidecar/vite-setup.ts:96`, where the setup check
    closes the new server and then rethrows the setup error.
  - `packages/mokly/src/sidecar/vite-compiler.ts:101-103`, the catch of a
    failed compile, `:141-143`, the catch of a failed stylesheet transform,
    and `:148`, `ViteCompiler.dispose`.
  - `packages/mokly/src/sidecar/session.ts:259-264`, the `shutdown` request,
    and `:268-272`, `Session.dispose`.
  - `packages/mokly/src/sidecar.ts:95`, which calls `Session.dispose` when
    the input of the sidecar ends.
  - `packages/mokly/src/sidecar/kept-context.ts:103` and
    `packages/mokly/src/sidecar/postcss.ts:183`, two disposes that do not
    stop at a failure.
- **Reason:** The recommended option adds a sidecar `diagnostic` message,
  which is user-visible behaviour beyond the contract, so the user decides
  on the new text.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **Folder graph:** The Vite server and the module graph of one setup. Each
    part of the configuration, one product of the catalogue, has one setup:
    the merged setup of its Storybook folder, or else the app setup of its
    base folder. A catalogue whose parts have several setups has one folder
    graph for each setup.
  - **`closeServer` hook:** A Vite plugin hook that runs when a Vite server
    closes.
  - **Sidecar `diagnostic` event:** A transport event of the render sidecar,
    `{"event":"diagnostic","params":{"message":"…"}}`. The core passes its
    message to the diagnostic output of the command.
- **Background:**
  - The sidecar owns one Vite server for each folder graph. It closes the
    servers after a failed compile, after a failed stylesheet transform, and
    at shutdown.
  - It also closes one server when a changed stylesheet dependency replaces
    that server inside one process. It closes a new server when the setup
    check fails.
  - Every close goes through one of two calls of `server.close()`: in
    `ViteContext.dispose` at `vite-context.ts:230`, and in the setup check at
    `vite-setup.ts:96`.
  - Vite 8.3.8 runs the `closeServer` hooks of all plugins with
    `Promise.all`, at `node_modules/vite/dist/node/chunks/node.js:24817`. So
    `server.close()` rejects when one hook throws.
  - `ViteContexts.dispose` awaits each `ViteContext.dispose` in turn, with no
    catch. `ViteCompiler.dispose` calls it.
  - The catches of a failed compile and of a failed stylesheet transform
    await `ViteCompiler.dispose` before they throw the compile error.
  - The `shutdown` request awaits `this.vite.dispose()` first. Then it
    disposes the kept esbuild context and the PostCSS workers.
  - `Session.dispose` at `session.ts:268` also awaits `this.vite.dispose()`
    first, at line 269, and then disposes the same two resources.
    `packages/mokly/src/sidecar.ts:98` calls it when the input of the
    sidecar ends.
  - `KeptContext.dispose` at `kept-context.ts:103` ignores its own failed
    dispose. `PostcssWorkers.dispose` at `postcss.ts:183` starts every stop
    before it awaits them.
  - No protocol page defines a close failure. The section "Module Graph" of
    `docs/protocol/mokly-vite-adapter.md` says that no Vite diagnostic or
    `diagnostic` event shows an absolute path or a virtual module.
  - The always-on rules say: when input is recoverable, warn and continue. A
    rejected close is recoverable, because the next request opens a new
    server. So that rule favours a message over a failed request. No
    requirement states the text of such a message, so the user decides on
    the new text.
  - The sidecar pool kills each worker that it replaces, at
    `crates/mokly-sidecar/src/pool_recycle.rs:87`. No `closeServer` hook runs on
    that path.
- **Problem:**
  - The dispose loop stops at the first rejected close, so the later servers
    stay open.
  - In a failed compile or a failed stylesheet transform, the close error
    replaces the compile error.
  - In the setup check, the close error replaces the setup error. In a
    server replacement, the close error fails the request.
  - At shutdown and when the input ends, a rejected close also skips the
    dispose of the kept esbuild context and of the PostCSS workers.
- **Impact if no action:** Serve can keep plugin state after a failed
  compile. The developer can see the cleanup failure in place of the import
  or the transform that caused the failure.
- **Root question:** How does a rejected Vite server close leave the other
  closes and the request's own error unchanged?
- **Options:**
  - **A.** Try every server close, and report the first error after all
    attempts. The compile catch must still keep its primary error. Cost: the
    dispose still rejects, so each caller must catch the close error to keep
    its own error, and the two session disposes still skip their later steps.
    Effort: Small.
  - **B.** Make the owner of the server set finish all close attempts and
    return their failures. Use the result to keep a primary compile error,
    and test a rejected close followed by a successful one. Cost: each
    caller must read the returned failures, and a new caller can drop them
    or rethrow them. Effort: Medium.
  - **C.** Close each Vite server through one helper that never rejects:
    - The helper reports a rejected close as a sidecar `diagnostic` event
      with logical paths.
    - Use the helper in `ViteContext.dispose` and in the setup check of
      `viteSetup`.
    - Then `ViteContexts.dispose` closes every server, each catch throws its
      own error, and both session disposes still dispose the kept context
      and the PostCSS workers.
    - Test two folder graphs whose first `closeServer` hook throws. Check
      that the second hook runs and that the compile error stays.
    - Cost: new text that no requirement states. The close failure shows as
      a diagnostic line, not in the message of the failed request.
    - Effort: Small.
  - **D.** The helper of C, but it ignores a rejected close with no message,
    as `KeptContext.dispose` ignores its own failed dispose. Cost: a cleanup
    failure of a plugin leaves no trace. Effort: Small.
- **Left out:** Kill the process in place of a graceful close. It skips the
  `closeServer` hooks of every server. A fresh-worker reply also makes the
  pool retry the compile, which meets the same close failure. The pool then
  reports a crash in place of the compile error.
- **Wider fix:** C. Every Vite server close then goes through the one helper,
  so a new caller cannot meet a rejected close. D gives the same protection
  with no message.
- **Previous examples:**
  `plans/follow-ups/browser-cleanup-misses-running-setup.md` records another
  case where an early cleanup failure hid the primary failure.
- **Related:**
  - `plans/follow-ups/sidecar-shutdown-keeps-esbuild.md`: the same code, the
    `shutdown` request of `packages/mokly/src/sidecar/session.ts`. A sidecar
    with Storybook's merged Vite setup replied `null` to `shutdown` and did
    not exit. Its option B ends the process after the request loop, also
    after a skipped dispose here. The fixes do not conflict.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: a weak link. The
    message of C here follows the rule of
    `docs/protocol/mokly-vite-adapter.md:139-140`
    ([Module Graph](../../docs/protocol/mokly-vite-adapter.md#module-graph): "No
    Vite diagnostic or `diagnostic` event shows ...") that no Vite diagnostic
    shows a virtual module, and option C of that item changes that rule.
- **Recommendation:** C. One close that cannot reject fixes every caller at
  once, at Small effort. It follows the rule to warn and continue, and it
  keeps a trace of the failure, which D drops.
- **Action:** ask the user, because C adds a sidecar `diagnostic` message
  that no requirement states, which is user-visible behaviour beyond the
  contract. The rule to warn and continue favours the message, and the user
  decides on the new text.
